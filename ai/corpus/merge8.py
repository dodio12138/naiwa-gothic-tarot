"""第八批（三张解读 + 压缩补写）：写手输出 + 审查改动 → 合并语料，并逐条跑 check()。

输入：cases8.jsonl（build_cases8.py）、wave8/out/cases_NNN.jsonl、wave8/review/cases_NNN.jsonl、wave8/fix/out_N.jsonl（定点改写）
输出：teacher8/out8.jsonl（回答）、corpus8.jsonl（合并 + issues）、reports/check8.md
用法：python3 ai/corpus/merge8.py
"""
import os
import re
import sys
from collections import Counter

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'runtime'))
sys.path.insert(0, HERE)
from check import check  # noqa: E402
from merge5 import apply_case_reviews, dump, load  # noqa: E402


def main():
    wave = os.path.join(HERE, 'wave8')
    cases = {c['case_id']: c for c in load(os.path.join(HERE, 'cases8.jsonl'))}
    rows, changed = [], 0
    for f in sorted(os.listdir(os.path.join(wave, 'out'))):
        outs = load(os.path.join(wave, 'out', f))
        rp = os.path.join(wave, 'review', f)
        if not os.path.exists(rp):
            print('缺审查：', f)
            continue
        changed += apply_case_reviews(outs, load(rp))
        rows += outs
    # 定点改写：三张解读里「照见的是」「这三张没有」用得太多（写作说明的措辞带偏了），换掉大部分的说法
    fixdir = os.path.join(wave, 'fix')
    if os.path.isdir(fixdir):
        for f in sorted(x for x in os.listdir(fixdir) if x.startswith('out_')):
            changed += apply_case_reviews(rows, load(os.path.join(fixdir, f)))
    os.makedirs(os.path.join(HERE, 'teacher8'), exist_ok=True)
    dump(os.path.join(HERE, 'teacher8', 'out8.jsonl'), rows)
    merged, flagged, seen = [], [], set()
    for o in rows:
        if o['case_id'] in seen or o['case_id'] not in cases:
            flagged.append((o['case_id'], '?', ['重复或多出的回答']))
            continue
        seen.add(o['case_id'])
        c = cases[o['case_id']]
        iss = check(c, o['response'], o.get('rejected'), o.get('error_type'))
        merged.append(dict(c, response=o['response'], rejected=o.get('rejected'), error_type=o.get('error_type'), issues=iss))
        if iss:
            flagged.append((c['case_id'], c['task'], iss))
    missing = sorted(set(cases) - seen)
    merged.sort(key=lambda c: c['case_id'])
    dump(os.path.join(HERE, 'corpus8.jsonl'), merged)
    opens = Counter(re.sub(r'^[^·：，]*·[^：，]*[：，]', '', c['response'])[:6] for c in merged if c['task'] != 'compress')
    lines = ['# 第八批（三张解读 + 压缩补写）自动检查', '', f'样例 {len(cases)}，回答 {len(merged)}，缺回答 {len(missing)}，有问题 {len(flagged)}；审查改动 {changed}',
             '', '## 任务', ''] + [f'- {k}：{v}' for k, v in Counter(c['task'] for c in merged).most_common()] + \
            ['', '## 反例类型', ''] + [f'- {k}：{v}' for k, v in Counter(c['error_type'] for c in merged if c.get('rejected')).most_common()] + \
            ['', '## 三张解读最常见的开头（去掉「位置·牌名」后前 6 字）', ''] + [f'- {k}：{v}' for k, v in opens.most_common(10)] + \
            ['', '## 明细', ''] + [f'- {cid}（{t}）：' + '；'.join(iss) for cid, t, iss in flagged] + \
            ([''] + [f'- 缺回答：{m}' for m in missing] if missing else [])
    os.makedirs(os.path.join(HERE, 'reports'), exist_ok=True)
    open(os.path.join(HERE, 'reports', 'check8.md'), 'w', encoding='utf-8').write('\n'.join(lines) + '\n')
    print(f'样例 {len(cases)}，回答 {len(merged)}，缺 {len(missing)}，有问题 {len(flagged)}，审查改动 {changed}')
    for cid, t, iss in flagged:
        print(' ', cid, t, iss)


if __name__ == '__main__':
    main()
