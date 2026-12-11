"""v4 全量重训的训练数据：大牌主语料 + 第七批小牌（试写、全量）+ 第八批（三张、压缩）+ 第四批纠错对照。

- sft：{"case_id","task","action","source","messages":[system,user,assistant]}
- dpo：{"case_id","task","action","source","error_type","prompt":[system,user],"chosen":[...],"rejected":[...]}
- 切分沿用各条的 split（按牌的组合，同一组合永远在同一集合里）。
- 去掉：自动检查有问题的、第一批牌义占位的 cross_summary、问题原文出现在行为测试集或三套留出题里的。
- 第七批试写的输入是在黄金黎明称号统一译名之前生成的：非大牌阵的样例按现在的运行时重新生成提示词；
  大牌阵逐张按 card_prompt 重新生成；整体一句不涉及称号，原样保留。其余各批先核对提示词与现在的运行时一致。
用法：python3 ai/corpus/export_v4.py   → data/v4_sft_<split>.jsonl、data/v4_dpo_<split>.jsonl
"""
import gzip
import json
import os
import sys
from collections import Counter

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
sys.path.insert(0, os.path.join(ROOT, 'ai', 'runtime'))
sys.path.insert(0, HERE)
from build_cases4 import mk  # noqa: E402
from engine import build_state, card_prompt  # noqa: E402
from merge5 import msgs  # noqa: E402


def load(name):
    p = os.path.join(HERE, name)
    f = gzip.open(p, 'rt', encoding='utf-8') if name.endswith('.gz') else open(p, encoding='utf-8')
    return [json.loads(l) for l in f if l.strip()]


def current_messages(c):
    """按现在的运行时重新生成这条样例的提示词（大牌阵整体一句返回 None：不重新生成）"""
    if c['task'] == 'spread_card':
        st = build_state(c['input'])
        return msgs(card_prompt(st, st['active_cards'][c['input']['focus_index']]))
    if c['task'] in ('spread_summary', 'ask_question'):
        return None
    return mk(c['case_id'], c['task'], c['input'], None)['messages']


def held_questions():
    q = set()
    for p in ('ai/benchmark/cases_pilot.jsonl', 'ai/eval/heldout_v1.jsonl', 'ai/eval/heldout_v2_new.jsonl', 'ai/eval/heldout_v3_minor.jsonl'):
        for l in open(os.path.join(ROOT, p), encoding='utf-8'):
            q.add(json.loads(l)['input'].get('question', ''))
    return q - {''}


def main():
    held = held_questions()
    sources = [('major', load('corpus.jsonl.gz'), False), ('minor_pilot', load('corpus7_pilot.jsonl.gz'), True),
               ('minor_full', load('corpus7_full.jsonl.gz'), False), ('three_compress', load('corpus8.jsonl'), False)]
    files, cnt, dropped, regen, mismatch = {}, Counter(), Counter(), 0, Counter()
    for src, rows, rebuild in sources:
        for r in rows:
            if r.get('issues'):
                dropped['自动检查有问题'] += 1
                continue
            if r['task'] == 'cross_summary':
                dropped['cross_summary'] += 1
                continue
            if r['input'].get('question') in held:
                dropped['问题与测试集相同'] += 1
                continue
            m = r['messages']
            if src != 'major':   # 大牌主语料是旧运行时生成的、已验证逐字一致，不再逐条重算
                now = current_messages(r)
                if now is not None and now != m:
                    if rebuild:
                        m, regen = now, regen + 1
                    else:
                        mismatch[src] += 1
            sp = r['split']
            meta = {'case_id': r['case_id'], 'task': r['task'], 'action': r['action'], 'source': src}
            files.setdefault(f'v4_sft_{sp}', []).append(dict(meta, messages=m + [{'role': 'assistant', 'content': r['response']}]))
            cnt[f'sft_{sp}'] += 1
            cnt[f'sft:{src}'] += 1
            if r.get('rejected'):
                files.setdefault(f'v4_dpo_{sp}', []).append(dict(meta, prompt=m, error_type=r['error_type'],
                                                                 chosen=[{'role': 'assistant', 'content': r['response']}],
                                                                 rejected=[{'role': 'assistant', 'content': r['rejected']}]))
                cnt[f'dpo_{sp}'] += 1
                cnt[f'dpo:{src}'] += 1
    for sp in ('train', 'val', 'test'):   # 第四批纠错对照（v3-dpo 自己的回答 vs 审查改写）
        for x in load(f'data/dpo6_{sp}.jsonl'):
            files.setdefault(f'v4_dpo_{sp}', []).append(dict(x, source='correction'))
            cnt[f'dpo_{sp}'] += 1
            cnt['dpo:correction'] += 1
    os.makedirs(os.path.join(HERE, 'data'), exist_ok=True)
    for name, lst in files.items():
        with open(os.path.join(HERE, 'data', name + '.jsonl'), 'w', encoding='utf-8') as f:
            for x in lst:
                f.write(json.dumps(x, ensure_ascii=False) + '\n')
    print('去掉', dict(dropped), '；试写重新生成提示词', regen, '；提示词与现在运行时不一致', dict(mismatch))
    print({k: v for k, v in sorted(cnt.items())})


if __name__ == '__main__':
    main()
