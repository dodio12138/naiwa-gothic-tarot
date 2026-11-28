"""阶段 3：把工作流写出的语料并入语料库。

- 普通批：wave5/out/cases_NNN.jsonl + wave5/review/cases_NNN.jsonl（审查改动）→ teacher/out5_cases_NNN.jsonl
- 大牌阵：jobs5.jsonl + wave5/out/jobs_NNN.jsonl + 审查改动 → 拆成逐张 / 整体 / 提问样例（cases5_jobs.jsonl + teacher/out5_jobs_NNN.jsonl），
          整体一句的提示词用改动后的逐张解读重建（与运行时一致）
- 第二轮试写的 80 条（cases4_pilot 里写过的）：套用审查改动 → cases4_used.jsonl + teacher/out4_pilot.jsonl
用法：python3 ai/corpus/merge5.py [--pilot <试写输出目录>]
"""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'runtime'))
from engine import SYSTEM, build_state, summary_prompt  # noqa: E402


def load(p):
    return [json.loads(l) for l in open(p, encoding='utf-8') if l.strip()] if os.path.exists(p) else []


def dump(p, rows):
    with open(p, 'w', encoding='utf-8') as f:
        for r in rows:
            f.write(json.dumps(r, ensure_ascii=False) + '\n')


def msgs(user):
    return [{'role': 'system', 'content': SYSTEM}, {'role': 'user', 'content': user + '\n/no_think'}]


def apply_case_reviews(outs, reviews):
    byid = {o['case_id']: o for o in outs}
    n = 0
    for r in reviews:
        o = byid.get(r['case_id'])
        if o is not None and r.get('field') in ('response', 'rejected') and r.get('new_text'):
            o[r['field']] = r['new_text']
            n += 1
    return n


def merge_cases(wave):
    done, changed = 0, 0
    for f in sorted(os.listdir(os.path.join(wave, 'out'))):
        if not f.startswith('cases_'):
            continue
        outs = load(os.path.join(wave, 'out', f))
        changed += apply_case_reviews(outs, load(os.path.join(wave, 'review', f)))
        dump(os.path.join(HERE, 'teacher', 'out5_' + f), outs)
        done += len(outs)
    return done, changed


def merge_jobs(wave):
    jobs = {j['job_id']: j for j in load(os.path.join(HERE, 'jobs5.jsonl'))}
    cases, done, changed = [], 0, 0
    for f in sorted(os.listdir(os.path.join(wave, 'out'))):
        if not f.startswith('jobs_'):
            continue
        outs = {o['job_id']: o for o in load(os.path.join(wave, 'out', f))}
        for r in load(os.path.join(wave, 'review', f)):   # field：lines.N / summary / question / rejected_line / rejected_summary
            o = outs.get(r.get('job_id'))
            if not o or not r.get('new_text'):
                continue
            fld = r['field']
            if fld.startswith('lines.'):
                o['lines'][int(fld.split('.')[1])] = r['new_text']
            elif fld in ('summary', 'question'):
                o[fld] = r['new_text']
            elif fld in ('rejected_line', 'rejected_summary') and o.get(fld):
                o[fld]['text'] = r['new_text']
            changed += 1
        rows = []
        for jid, o in outs.items():
            j = jobs[jid]
            if len(o['lines']) != len(j['heads']):
                print('⚠ 行数不符，跳过', jid)
                continue
            base = {'action': j['action'], 'action_reason': j['action_reason'], 'split': j['split'], 'job_id': jid}
            rl = o.get('rejected_line') or {}
            want_l = j.get('want_rejected_line') or {}
            for i, (cid, p, line) in enumerate(zip(j['case_ids']['lines'], j['card_prompts'], o['lines'])):
                cases.append(dict(base, case_id=cid, task='spread_card', input=dict(j['input'], focus_index=i), messages=msgs(p),
                                  want_rejected=want_l.get('error_type') if want_l.get('index') == i else None))
                hit = rl and rl.get('index') == i
                rows.append({'case_id': cid, 'response': line, 'rejected': rl.get('text') if hit else None, 'error_type': rl.get('error_type') if hit else None})
            rs = o.get('rejected_summary') or {}
            cases.append(dict(base, case_id=j['case_ids']['summary'], task='spread_summary', input=j['input'],
                              messages=msgs(summary_prompt(build_state(j['input']), o['lines'])), want_rejected=j.get('want_rejected_summary')))
            rows.append({'case_id': j['case_ids']['summary'], 'response': o['summary'], 'rejected': rs.get('text'), 'error_type': rs.get('error_type')})
            if j.get('ask_prompt'):
                cases.append(dict(base, case_id=j['case_ids']['question'], task='ask_question', input=j['input'], messages=msgs(j['ask_prompt']), want_rejected=None))
                rows.append({'case_id': j['case_ids']['question'], 'response': o.get('question'), 'rejected': None, 'error_type': None})
        dump(os.path.join(HERE, 'teacher', 'out5_' + f), rows)
        done += len(rows)
    dump(os.path.join(HERE, 'cases5_jobs.jsonl'), sorted(cases, key=lambda c: c['case_id']))
    return done, changed


def merge_pilot(src):
    cases = {c['case_id']: c for c in load(os.path.join(HERE, 'cases4_pilot.jsonl'))}
    outs = load(os.path.join(src, 'out_001.jsonl')) + load(os.path.join(src, 'out_002.jsonl'))
    changed = apply_case_reviews(outs, load(os.path.join(src, 'review_out.jsonl')))
    dump(os.path.join(HERE, 'teacher', 'out4_pilot.jsonl'), outs)
    dump(os.path.join(HERE, 'cases4_used.jsonl'), [cases[o['case_id']] for o in outs])
    return len(outs), changed


if __name__ == '__main__':
    wave = os.path.join(HERE, 'wave5')
    if '--pilot' in sys.argv:
        print('试写', merge_pilot(sys.argv[sys.argv.index('--pilot') + 1]))
    print('普通批（条数，审查改动）', merge_cases(wave))
    print('大牌阵（拆出条数，审查改动）', merge_jobs(wave))
