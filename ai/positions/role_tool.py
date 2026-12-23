#!/usr/bin/env python3
"""按牌位（角色）横向读、改全部 78 张牌。多个 Agent 同时改同一张牌的不同角色时，用文件锁排队。

  role_tool.py show <角色> [--zh|--en]     列出这个角色的 156 段
  role_tool.py stats <角色>                开头、结尾、反复出现的短语
  role_tool.py apply <补丁.json>           [{"card","side":"up|rev","role","zh","en"}]，写回并记旧文
"""
import collections, fcntl, glob, json, os, re, sys
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
DATA = os.path.join(ROOT, 'data/positions')
LOG = os.path.join(ROOT, 'ai/positions/audit/rolepass')
ROLES = json.load(open(os.path.join(ROOT, 'ai/positions/roles.json'), encoding='utf-8'))

def rows(role):
    for p in sorted(glob.glob(DATA + '/*.json')):
        d = json.load(open(p, encoding='utf-8'))
        for s in ('up', 'rev'):
            yield d['card'], s, d[s][role]

def show(role, lang):
    print(role, ROLES[role]['name'], ROLES[role]['ask'])
    for c, s, t in rows(role):
        print(f'\n[{c}.{s}]')
        if lang != 'en': print(t['zh'])
        if lang != 'zh': print(t['en'])

def stats(role):
    R = list(rows(role)); n = len(R)
    sents = lambda t: [x for x in re.split(r'[。！？]', t) if x]
    for name, f in (('开头 4 字', lambda t: t[:4]), ('第二句开头 4 字', lambda t: (sents(t) + ['', ''])[1][:4]), ('末句开头 4 字', lambda t: sents(t)[-1][:4])):
        c = collections.Counter(f(t['zh']) for _, _, t in R)
        print(name, [(k, v) for k, v in c.most_common(14) if v >= 4 and k])
    c = collections.Counter(' '.join(t['en'].split()[:3]) for _, _, t in R)
    print('英文开头 3 词', [(k, v) for k, v in c.most_common(12) if v >= 4])
    g = collections.Counter()
    for _, _, t in R:
        z = re.sub(r'[^\u4e00-\u9fff]', ' ', t['zh'])
        g.update({z[i:i + 5] for i in range(len(z) - 4) if ' ' not in z[i:i + 5]})
    print(f'出现在 5 段以上的 5 字片段（共 {n} 段）', [(k, v) for k, v in g.most_common(40) if v >= 5])

def apply(path):
    P = json.load(open(path, encoding='utf-8')); os.makedirs(LOG, exist_ok=True)
    for x in P:   # 先全部校验，再动文件
        assert x['role'] in ROLES and x['side'] in ('up', 'rev') and x['zh'].strip() and x['en'].strip(), x
        assert os.path.exists(f"{DATA}/{x['card']}.json"), x['card']
    with open(os.path.join(LOG, '.lock'), 'w') as lk:
        fcntl.flock(lk, fcntl.LOCK_EX)
        for x in P:
            p = f"{DATA}/{x['card']}.json"; raw = open(p, encoding='utf-8').read(); d = json.loads(raw)
            old = d[x['side']][x['role']]
            new = {'zh': x['zh'].strip(), 'en': x['en'].strip()}
            if old == new: continue
            d[x['side']][x['role']] = new
            m = re.search(r'\n( +)"', raw); ind = len(m.group(1)) if m else 1
            tmp = p + '.tmp'
            with open(tmp, 'w', encoding='utf-8') as f: f.write(json.dumps(d, ensure_ascii=False, indent=ind) + '\n')
            os.replace(tmp, p)
            with open(f"{LOG}/{x['role']}.jsonl", 'a', encoding='utf-8') as f:
                f.write(json.dumps({'at': f"{x['card']}.{x['side']}", 'old': old, 'new': new}, ensure_ascii=False) + '\n')
    print('写回', len(P), '段')

if __name__ == '__main__':
    a = sys.argv[1:]
    if len(a) >= 2 and a[0] == 'show': show(a[1], 'zh' if '--zh' in a else 'en' if '--en' in a else 'both')
    elif len(a) == 2 and a[0] == 'stats': stats(a[1])
    elif len(a) == 2 and a[0] == 'apply': apply(a[1])
    else: print(__doc__)
