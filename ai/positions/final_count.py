#!/usr/bin/env python3
"""全查清单汇总：每张牌高/中/低、已处理数。"""
import collections, glob, json, os
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'audit/final'); T = collections.Counter()
for p in sorted(glob.glob(D + '/*.json')):
    I = json.load(open(p, encoding='utf-8'))['issues']
    c = collections.Counter(i.get('severity') for i in I if i.get('by') != 'fixer')
    r = collections.Counter(i.get('resolution') for i in I)
    T.update({k: v for k, v in c.items()}); T.update({f'→{k}': v for k, v in r.items()}); T['张'] += 1
    print(os.path.basename(p)[:-5], dict(c), dict(r))
print('合计', dict(T))
