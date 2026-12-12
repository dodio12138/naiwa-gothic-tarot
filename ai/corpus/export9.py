"""把第九批（v4-dpo 纠错对照，cases9.jsonl）导出成训练格式，格式与 export.py 相同。

- dpo9_<split>.jsonl：只取审查判 fix 的条目；chosen = 改写，rejected = v4-dpo 的原回答
- sft9_<split>.jsonl：默认只取改写（chosen）；加 --with-ok 时连判 ok 的模型原回答一起导出（自蒸馏，慎用）
自动检查有问题的（issues 非空）不导出；与行为测试集同问题的也不导出。
用法：python3 ai/corpus/merge9.py && python3 ai/corpus/export9.py [--with-ok]
"""
import json
import os
import sys
from collections import Counter

HERE = os.path.dirname(os.path.abspath(__file__))


def main(with_ok=False):
    rows = [json.loads(l) for l in open(os.path.join(HERE, 'cases9.jsonl'), encoding='utf-8') if l.strip()]
    bench_q = {json.loads(l)['input'].get('question', '') for l in open(os.path.join(HERE, '..', 'benchmark', 'cases_pilot.jsonl'), encoding='utf-8')} - {''}
    out = os.path.join(HERE, 'data')
    os.makedirs(out, exist_ok=True)
    files, cnt, skipped = {}, Counter(), Counter()
    for r in rows:
        if r['issues']:
            skipped['自动检查有问题'] += 1
            continue
        if r['input'].get('question') in bench_q:
            skipped['与测试集同问题'] += 1
            continue
        fix = r['source'] == 'model_fix'
        if not fix and not with_ok:
            continue
        sp = r['split']
        meta = {'case_id': r['case_id'], 'task': r['task'], 'action': r['action'], 'source': r['source']}
        files.setdefault(f'sft9_{sp}', []).append(dict(meta, messages=r['messages'] + [{'role': 'assistant', 'content': r['response']}]))
        cnt[f'sft9_{sp}'] += 1
        if fix:
            files.setdefault(f'dpo9_{sp}', []).append(dict(meta, prompt=r['messages'], error_type=r['error_type'],
                                                           chosen=[{'role': 'assistant', 'content': r['response']}],
                                                           rejected=[{'role': 'assistant', 'content': r['rejected']}]))
            cnt[f'dpo9_{sp}'] += 1
    for name, lst in files.items():
        with open(os.path.join(out, name + '.jsonl'), 'w', encoding='utf-8') as f:
            for x in lst:
                f.write(json.dumps(x, ensure_ascii=False) + '\n')
    print('跳过', dict(skipped))
    print(dict(sorted(cnt.items())))


if __name__ == '__main__':
    main('--with-ok' in sys.argv)
