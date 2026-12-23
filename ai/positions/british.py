#!/usr/bin/env python3
"""英文统一成英式拼写、弯双引号。british.py [--apply]"""
import glob, json, os, re, sys
W = dict(color='colour', colorful='colourful', favor='favour', favors='favours', favorite='favourite', flavor='flavour', honors='honours', humor='humour',
 labor='labour', neighbor='neighbour', neighbors='neighbours', savor='savour', vigor='vigour', criticized='criticised', organize='organise', realize='realise',
 realized='realised', recognize='recognise', recognized='recognised', socializing='socialising', afterward='afterwards', toward='towards', judgment='judgement',
 offense='offence', pajamas='pyjamas', practiced='practised', traveling='travelling')
rx = re.compile(r'\b(' + '|'.join(W) + r')\b', re.I)
def sub(m):
    b = W[m[0].lower()]; return b.capitalize() if m[0][0].isupper() else b
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../data/positions/*.json'); n = q = 0
for p in sorted(glob.glob(D)):
    raw = open(p, encoding='utf-8').read(); d = json.loads(raw); ch = False
    for s in ('up', 'rev'):
        for t in d[s].values():
            e = rx.sub(sub, t['en']); n += len(rx.findall(t['en']))
            if '"' in e:
                k = [0]
                def cur(m): k[0] ^= 1; q_ = '“' if k[0] else '”'; return q_
                assert e.count('"') % 2 == 0, (p, e); q += e.count('"'); e = re.sub('"', cur, e)
            e = e.replace('’', "'").replace('‘', "'")
            if e != t['en']: t['en'] = e; ch = True
    if ch and '--apply' in sys.argv:
        m = re.search(r'\n( +)"', raw); open(p, 'w', encoding='utf-8').write(json.dumps(d, ensure_ascii=False, indent=len(m[1]) if m else 1) + '\n')
print('拼写', n, '处，直双引号', q, '个', '已写回' if '--apply' in sys.argv else '（只看）')
