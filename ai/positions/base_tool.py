#!/usr/bin/env python3
"""基础牌义（data/cards.json）的读与改。

  base_tool.py show <牌...>        列出这些牌的全部文字，每段前面是它的位置（如 rev、facets.up.advice、whispers.2）
  base_tool.py apply <补丁.json>   [{"card","at","zh","en"}]，写回并把新旧原文记到 audit/base/changes.jsonl
"""
import json, os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
P = os.path.join(ROOT, 'data/cards.json'); LOG = os.path.join(ROOT, 'ai/positions/audit/base/changes.jsonl')
SPOTS = ['up', 'rev'] + [f'facets.{o}.{k}' for o in ('up', 'rev') for k in ('love', 'work', 'advice')] + ['scene', 'origin']

def at(card, path):
    o = card
    for k in path.split('.'): o = o[int(k)] if isinstance(o, list) else o[k]
    assert set(o) == {'zh', 'en'}, path
    return o

def show(ids, cards):
    for i in ids:
        c = cards[i]; print(f"\n=== {i} {c['name']['zh']} {c['name']['en']}｜{'、'.join(c['keys']['zh'])}｜{', '.join(c['keys']['en'])}")
        for s in SPOTS + [f'whispers.{n}' for n in range(len(c['whispers']))]:
            t = at(c, s); print(f"[{s}] {t['zh']}\n    {t['en']}")

if __name__ == '__main__':
    a = sys.argv[1:]
    if len(a) < 2: sys.exit(__doc__)
    d = json.load(open(P, encoding='utf-8')); cards = {c['id']: c for c in d['cards']}
    if a[0] == 'show': show(a[1:], cards)
    elif a[0] == 'apply':
        patch = json.load(open(a[1], encoding='utf-8')); log = []
        for x in patch:
            t = at(cards[x['card']], x['at']); new = {'zh': x['zh'].strip(), 'en': x['en'].strip()}
            assert new['zh'] and new['en'], x
            if t != new: log.append({'card': x['card'], 'at': x['at'], 'old': dict(t), 'new': new}); t.update(new)
        open(P, 'w', encoding='utf-8').write(json.dumps(d, ensure_ascii=False, indent=2) + '\n')
        os.makedirs(os.path.dirname(LOG), exist_ok=True)
        open(LOG, 'a', encoding='utf-8').writelines(json.dumps(l, ensure_ascii=False) + '\n' for l in log)
        print('改了', len(log), '段')
