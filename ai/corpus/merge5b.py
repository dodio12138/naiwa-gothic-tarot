"""阶段 3 第二波：把工作流写出的语料（压缩、展开、多轮反馈）并入语料库。

wave5b/out/batch_NNN.jsonl + wave5b/review/batch_NNN.jsonl（审查改动）→ teacher/out5b_batch_NNN.jsonl
输入样例在 cases4_full.jsonl（build_cases4.py full 16740 生成；check.py 已经读它）。
用法：python3 ai/corpus/merge5b.py，然后 check.py teacher、export.py
"""
import json
import os

from merge5 import apply_case_reviews, dump, load

HERE = os.path.dirname(os.path.abspath(__file__))
WAVE = os.path.join(HERE, 'wave5b')

# 多张牌时用户问「我该怎么理解这一张」被路由成知识问答：指的是哪张不明确，写手各挑各的，训练信号不一致，不并入
SKIP = {c['case_id'] for c in map(json.loads, open(os.path.join(HERE, 'cases4_full.jsonl'), encoding='utf-8'))
        if c['action'] == 'EXPLAIN' and len(c['input']['cards']) > 1}

if __name__ == '__main__':
    done, changed, files = 0, 0, 0
    for f in sorted(os.listdir(os.path.join(WAVE, 'out'))):
        if not f.startswith('batch_'):
            continue
        outs = load(os.path.join(WAVE, 'out', f))
        changed += apply_case_reviews(outs, load(os.path.join(WAVE, 'review', f)))
        outs = [o for o in outs if o['case_id'] not in SKIP]
        dump(os.path.join(HERE, 'teacher', 'out5b_' + f), outs)
        done += len(outs)
        files += 1
    print(f'第二波：{files} 批，并入 {done} 条（去掉多张牌「这一张」知识问答 {len(SKIP)} 条），审查改动 {changed} 处')
