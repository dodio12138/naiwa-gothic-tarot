#!/usr/bin/env python3
"""原型神殿文字（data/archetypes.json）的读与改。

  arch_tool.py show <牌...>        列出这些牌的原型文字，每段前面是它的位置（如 states.lack、domains.psyche.text、shadow）
  arch_tool.py apply <补丁.json>   [{"card","at","zh","en"}]，写回并把新旧原文记到 audit/arch/changes.jsonl
                                   light / shadow 的 zh、en 是两个等长的词表，其余是字符串
"""
import json, os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
P = os.path.join(ROOT, 'data/archetypes.json'); LOG = os.path.join(ROOT, 'ai/positions/audit/arch/changes.jsonl')

def at(card, path):
    o = card
    for k in path.split('.'): o = o[k]
    assert set(o) == {'zh', 'en'}, path
    return o

def show(a):
    print(f"\n=== {a['card']}")
    for s in ['name', 'drive', 'light', 'shadow'] + [f'states.{k}' for k in a['states']]:
        t = at(a, s); j = lambda v: ' / '.join(v) if isinstance(v, list) else v
        print(f"[{s}] {j(t['zh'])}\n    {j(t['en'])}")
    for k, d in a['domains'].items():
        print(f"[domains.{k}.title]（{d['kind']}）{d['title']['zh']} | {d['title']['en']}\n[domains.{k}.text] {d['text']['zh']}\n    {d['text']['en']}")

if __name__ == '__main__':
    a = sys.argv[1:]
    if len(a) < 2: sys.exit(__doc__)
    d = json.load(open(P, encoding='utf-8')); A = {x['card']: x for x in d['archetypes']}
    if a[0] == 'show':
        for i in a[1:]: show(A[i])
    elif a[0] == 'apply':
        log = []
        for x in json.load(open(a[1], encoding='utf-8')):
            t = at(A[x['card']], x['at']); new = {'zh': x['zh'], 'en': x['en']}
            assert type(new['zh']) is type(t['zh']) and type(new['en']) is type(t['en']) and new['zh'] and new['en'], x
            if isinstance(new['zh'], list): assert len(new['zh']) == len(new['en']), x
            if t != new: log.append({'card': x['card'], 'at': x['at'], 'old': dict(t), 'new': new}); t.update(new)
        open(P, 'w', encoding='utf-8').write(json.dumps(d, ensure_ascii=False, indent=1) + '\n')
        open(LOG, 'a', encoding='utf-8').writelines(json.dumps(l, ensure_ascii=False) + '\n' for l in log)
        print('改了', len(log), '段')
