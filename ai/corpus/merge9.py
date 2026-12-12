"""第九批（v4-dpo 纠错对照）合并与检查，同 merge6.py：wave9/<批>/in_K.jsonl（模型原回答）+ out_K.jsonl（审查与改写）→ cases9.jsonl、reports/check9.md。

每条记录：
- fix：response = 改好的版本（chosen），rejected = 模型原回答，error_type = 审查给的主类型 → 偏好对照；response 也可作监督样例
- ok：response = 模型原回答，rejected = None（只作备用，默认不导出）
自动检查（不过的标进 issues，导出时去掉）：case_id 对齐、quote 能在原回答里找到、改写与原回答不同、改写过 check()、低语全文最多一次。
有复核结果（recheck_out.jsonl）时以复核为准。
用法：python3 ai/corpus/merge9.py
"""
import glob
import json
import os
import re
import sys
from collections import Counter

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from check import check, whispers  # noqa: E402

TYPES = {'symbol_error', 'presume_feelings', 'mind_reading', 'prediction', 'decide_for_user', 'incoherent', 'repetition',
         'ignore_position', 'format_error', 'playful_miss', 'over_advice', 'padding', 'preachy', 'blame_user', 'diagnosis', 'over_questioning', 'gothic_style'}


def main():
    rows, problems, stats = [], [], Counter()
    for d in sorted(glob.glob(os.path.join(HERE, 'wave9', '*'))):
        name = os.path.basename(d)
        ins = {}
        for f in glob.glob(os.path.join(d, 'in_*.jsonl')):
            for l in open(f, encoding='utf-8'):
                x = json.loads(l)
                ins[x['case_id']] = x
        why = {}
        if os.path.exists(os.path.join(d, 'inputs.jsonl')):
            for l in open(os.path.join(d, 'inputs.jsonl'), encoding='utf-8'):
                y = json.loads(l)
                why[y['case_id']] = y.get('action_reason')
        for cid, x in ins.items():
            if not x.get('action_reason'):
                x['action_reason'] = why.get(cid) or why.get(x.get('job')) or ''
        outs = {}
        for f in sorted(glob.glob(os.path.join(d, 'out_*.jsonl'))):
            for l in open(f, encoding='utf-8'):
                o = json.loads(l)
                outs[o['case_id']] = o
        if not outs:
            continue
        missing = set(ins) - set(outs)
        if missing:
            problems.append(f'{name}：{len(missing)} 条没有审查结果（{sorted(missing)[:3]}…）')
        rc = {}
        p = os.path.join(d, 'recheck_out.jsonl')
        if os.path.exists(p):
            for l in open(p, encoding='utf-8'):
                x = json.loads(l)
                rc[x['case_id']] = x
        for cid, o in outs.items():
            if cid not in ins:
                problems.append(f'{name}：多出来的 case_id {cid}')
                continue
            x = ins[cid]
            verdict, resp, et, probs = o['verdict'], o.get('response'), o.get('error_type'), o.get('problems') or []
            if cid in rc and rc[cid]['decision'] == 'drop_problem':
                dropped = set(rc[cid].get('dropped') or ['decide_for_user'])   # 试点的复核只针对 decide_for_user
                probs = [q for q in probs if q['type'] not in dropped]
                if rc[cid]['response'] is None:
                    verdict, resp, et, probs = 'ok', None, None, []
                else:
                    resp = rc[cid]['response']
                    if et in dropped:
                        et = probs[0]['type'] if probs else None
                stats['复核改动'] += 1
            row = {k: x.get(k) for k in ('case_id', 'task', 'action', 'action_reason', 'split', 'input', 'messages')}
            row.update(batch=name, wave='9', model=x.get('model'), problems=probs, issues=[])
            out = x['model_output']
            if verdict == 'ok':
                row.update(response=out, rejected=None, error_type=None, source='model_ok')
            else:
                row.update(response=resp, rejected=out, error_type=et, source='model_fix')
                iss = []
                if not resp or resp.strip() == out.strip():
                    iss.append('改写与原回答相同或为空')
                if et not in TYPES:
                    iss.append(f'未知类型 {et}')
                for q in probs:
                    segs = [t for t in re.split(r'…+|\.\.\.+|／', q.get('quote') or '') if t.strip()]
                    if any(t.strip() not in out for t in segs):
                        iss.append(f"引文不在原回答里：{q['quote'][:20]}")
                if resp:
                    ws = whispers('\n'.join(m['content'] for m in x['messages'][1:]))
                    if sum(resp.count(w) for w in ws) > 1:
                        iss.append('低语出现超过一次')
                    iss += check(dict(x, want_rejected=None), resp)
                row['issues'] = iss
            stats[row['source']] += 1
            if row['issues']:
                stats['有问题'] += 1
            rows.append(row)
    rows.sort(key=lambda r: r['case_id'])
    with open(os.path.join(HERE, 'cases9.jsonl'), 'w', encoding='utf-8') as f:
        for r in rows:
            f.write(json.dumps(r, ensure_ascii=False) + '\n')
    fixes = [r for r in rows if r['source'] == 'model_fix']
    rep = ['# 第九批（v4-dpo 纠错对照）检查报告', '',
           f"- 审查 {len(rows)} 条：改写 {stats['model_fix']}，合格 {stats['model_ok']}；复核改动 {stats['复核改动']}",
           f"- 改写里自动检查有问题的：{sum(1 for r in fixes if r['issues'])}（导出时去掉）", '',
           '## 主类型', ''] + [f'- {k}：{v}' for k, v in Counter(r['error_type'] for r in fixes).most_common()]
    rep += ['', '## 按任务的改写比例', '']
    tc, tf = Counter(r['task'] for r in rows), Counter(r['task'] for r in fixes)
    rep += [f'- {t}：{tf[t]}/{n}' for t, n in tc.most_common()]
    if problems:
        rep += ['', '## 合并问题', ''] + [f'- {p}' for p in problems]
    flagged = [r for r in fixes if r['issues']]
    if flagged:
        rep += ['', '## 自动检查标出的改写', ''] + [f"- {r['case_id']}：{'；'.join(r['issues'])}" for r in flagged]
    os.makedirs(os.path.join(HERE, 'reports'), exist_ok=True)
    open(os.path.join(HERE, 'reports', 'check9.md'), 'w', encoding='utf-8').write('\n'.join(rep) + '\n')
    print('\n'.join(rep[:12]))
    for p in problems:
        print('⚠', p)


if __name__ == '__main__':
    main()
