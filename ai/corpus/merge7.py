"""第七批（小牌）：写手输出 + 审查改动 → 合并语料，并逐条跑 check()。

- 普通批：wave7_<名>/out/cases_NNN.jsonl + wave7_<名>/review/cases_NNN.jsonl
- 大牌阵：jobs7_<名>.jsonl + wave7_<名>/out/jobs_NNN.jsonl + 审查改动 → 拆成逐张 / 整体 / 提问样例
          （整体一句的提示词用改动后的逐张解读重建，与运行时一致）
输出：cases7_<名>_all.jsonl（输入，含拆出的大牌阵样例）、teacher7/out7_<名>.jsonl（回答）、
      corpus7_<名>.jsonl（合并 + issues）、reports/check7_<名>.md
暂不并入主语料 corpus.jsonl（试写定稿、全量批次写完后再一起并入）。
用法：python3 ai/corpus/merge7.py pilot
"""
import json
import os
import re
import sys
from collections import Counter

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'runtime'))
sys.path.insert(0, HERE)
from check import check  # noqa: E402
from merge5 import apply_case_reviews, dump, load, msgs  # noqa: E402
from engine import build_state, summary_prompt  # noqa: E402


def main(name):
    wave = os.path.join(HERE, f'wave7_{name}')
    cases = {c['case_id']: c for c in load(os.path.join(HERE, f'cases7_{name}.jsonl'))}
    jobs = {j['job_id']: j for j in load(os.path.join(HERE, f'jobs7_{name}.jsonl'))}
    rows, changed = [], Counter()
    for f in sorted(os.listdir(os.path.join(wave, 'out'))):
        outs = load(os.path.join(wave, 'out', f))
        revs = load(os.path.join(wave, 'review', f))
        if f.startswith('cases_'):
            changed['普通'] += apply_case_reviews(outs, revs)
            rows += outs
            continue
        byid = {o['job_id']: o for o in outs}
        for r in revs:
            o = byid.get(r.get('job_id'))
            if not o or not r.get('new_text'):
                continue
            fld = r['field']
            if fld.startswith('lines.'):
                o['lines'][int(fld.split('.')[1])] = r['new_text']
            elif fld in ('summary', 'question'):
                o[fld] = r['new_text']
            elif fld in ('rejected_line', 'rejected_summary') and o.get(fld):
                o[fld]['text'] = r['new_text']
            changed['大牌阵'] += 1
        for jid, o in byid.items():
            j = jobs[jid]
            assert len(o['lines']) == len(j['heads']), jid
            base = {'action': j['action'], 'action_reason': j['action_reason'], 'split': j['split'], 'job_id': jid, 'user_turns': []}
            rl, want_l = o.get('rejected_line') or {}, j.get('want_rejected_line') or {}
            for i, (cid, p, line) in enumerate(zip(j['case_ids']['lines'], j['card_prompts'], o['lines'])):
                cases[cid] = dict(base, case_id=cid, task='spread_card', input=dict(j['input'], focus_index=i), messages=msgs(p),
                                  want_rejected=want_l.get('error_type') if want_l.get('index') == i else None)
                hit = rl and rl.get('index') == i
                rows.append({'case_id': cid, 'response': line, 'rejected': rl.get('text') if hit else None, 'error_type': rl.get('error_type') if hit else None})
            rs = o.get('rejected_summary') or {}
            sid = j['case_ids']['summary']
            cases[sid] = dict(base, case_id=sid, task='spread_summary', input=j['input'],
                              messages=msgs(summary_prompt(build_state(j['input']), o['lines'])), want_rejected=j.get('want_rejected_summary'))
            rows.append({'case_id': sid, 'response': o['summary'], 'rejected': rs.get('text'), 'error_type': rs.get('error_type')})
            if j.get('ask_prompt'):
                qid = j['case_ids']['question']
                cases[qid] = dict(base, case_id=qid, task='ask_question', input=j['input'], messages=msgs(j['ask_prompt']), want_rejected=None)
                rows.append({'case_id': qid, 'response': o.get('question'), 'rejected': None, 'error_type': None})
    os.makedirs(os.path.join(HERE, 'teacher7'), exist_ok=True)
    dump(os.path.join(HERE, 'teacher7', f'out7_{name}.jsonl'), rows)
    dump(os.path.join(HERE, f'cases7_{name}_all.jsonl'), sorted(cases.values(), key=lambda c: c['case_id']))
    merged, flagged = [], []
    for o in rows:
        c = cases[o['case_id']]
        iss = check(c, o['response'], o.get('rejected'), o.get('error_type'))
        merged.append(dict(c, response=o['response'], rejected=o.get('rejected'), error_type=o.get('error_type'), issues=iss))
        if iss:
            flagged.append((c['case_id'], c['task'], iss))
    missing = sorted(set(cases) - {o['case_id'] for o in rows})
    dump(os.path.join(HERE, f'corpus7_{name}.jsonl'), merged)
    opens = Counter(re.sub(r'^[^·：，]*·[^：，]*[：，]', '', c['response'])[:6] for c in merged)
    lines = [f'# 第七批（小牌 · {name}）自动检查', '', f'样例 {len(cases)}，回答 {len(merged)}，缺回答 {len(missing)}，有问题 {len(flagged)}；审查改动 {dict(changed)}',
             '', '## 任务', ''] + [f'- {k}：{v}' for k, v in Counter(c['task'] for c in merged).most_common()] + \
            ['', '## 最常见的开头（去掉「位置·牌名」后前 6 字）', ''] + [f'- {k}：{v}' for k, v in opens.most_common(10)] + \
            ['', '## 明细', ''] + [f'- {cid}（{t}）：' + '；'.join(iss) for cid, t, iss in flagged]
    os.makedirs(os.path.join(HERE, 'reports'), exist_ok=True)
    open(os.path.join(HERE, 'reports', f'check7_{name}.md'), 'w', encoding='utf-8').write('\n'.join(lines) + '\n')
    print(f'样例 {len(cases)}，回答 {len(merged)}，缺 {len(missing)}，有问题 {len(flagged)}，审查改动 {dict(changed)}')
    for cid, t, iss in flagged:
        print(' ', cid, t, iss)


if __name__ == '__main__':
    main(sys.argv[1])
