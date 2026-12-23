"""检查 data/positions/*.json。用法：python3 ai/positions/check.py [牌 ...] [--wave 1|2|all] [--cross]
--cross 另查跨牌的雷同（整句相同、长片段相同、开头扎堆）"""
import json, os, re, sys
from collections import Counter, defaultdict
ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
D = os.path.join(ROOT, 'data', 'positions')
ROLES = json.load(open(os.path.join(ROOT, 'ai/positions/roles.json'), encoding='utf-8'))
ZH_BAD = ['一定会', '注定', '必然会', '很快会', '即将', '你会遇到', '照见', '映照', '能量', '宇宙', '疗愈', '治愈', '内在小孩', '相信自己', '好起来', '最好的安排',
          '哥特', '暗夜', '奶蛙', '创伤', '抑郁', '焦虑症', '治疗', '症状', '疾病', '怀孕', '小时候', '前任', '你父母', '投资', '辞职', '分手', '离婚']
EN_BAD = ['journey', 'energy', 'energies', 'universe', 'embrace', 'heal', 'healing', 'trauma', 'depression', 'gothic', 'naiwa', 'destined', 'inner child', 'trust the process', 'will soon', 'illness', 'symptom', 'therapy', 'invest', 'divorce']
SOFT = re.compile('可能|也许|或许|兴许|慢慢|渐渐|不妨|未必|多半|似乎|像是|如果|若|会不会|有机会|说不定|往往|容易')
SOFT_EN = re.compile(r"\b(may|might|could|perhaps|maybe|possibly|likely|if|tend|tends|can|seems?|chance)\b", re.I)
OTHER = re.compile('你眼里|你眼中|你看到|你看见|你觉得|你感到|你感觉|你印象|你心里|在你看|你读到|你注意到|你留意到|你以为|你把|你认为|你听')
OTHER_EN = re.compile(r"\b(you see|you sense|you notice|you feel|your eyes|to you|you read|you picture|you perceive|you think|strikes you|your impression|you hear|seem to you|your view|you've|as you)\b", re.I)

def check(cid, waves):
    E, W = [], []
    p = os.path.join(D, cid + '.json')
    if not os.path.exists(p): return ['没有文件'], []
    d = json.load(open(p, encoding='utf-8'))
    if d.get('card') != cid: E.append('card 不对')
    need = {k for k, v in ROLES.items() if v['wave'] in waves}
    for o in ('up', 'rev'):
        got = d.get(o, {})
        for r in sorted(need - set(got)): E.append(f'{o}.{r} 缺')
        for r in set(got) - set(ROLES): E.append(f'{o}.{r} 多余')
        op, img = Counter(), 0
        for r, t in got.items():
            if r not in need: continue
            w, zh, en = f'{o}.{r}', t.get('zh', ''), t.get('en', '')
            n, m = len(re.sub(r'[\s，。、；：！？「」（）…—]', '', zh)), len(en.split())
            if not 28 <= n <= 78: E.append(f'{w} 中文 {n} 字')
            if not 14 <= m <= 52: E.append(f'{w} 英文 {m} 词')
            if re.search('[A-Za-z]', zh): E.append(f'{w} 中文里有英文')
            if re.search('[\u4e00-\u9fff，。]', en): E.append(f'{w} 英文里有中文标点或汉字')
            if re.search('[？?]', zh + en): E.append(f'{w} 有问句')
            if not re.search('[。！」]$', zh) or not re.search(r'[.!"”]$', en): E.append(f'{w} 结尾没有句号')
            for b in ZH_BAD:
                if b in zh: E.append(f'{w} 用了「{b}」')
            for b in EN_BAD:
                if re.search(r'\b' + b + r'\b', en, re.I): E.append(f'{w} used "{b}"')
            if '我' in re.sub('自我|我们', '', zh): W.append(f'{w} 出现「我」')
            if r in ('future', 'option', 'gain'):
                if not SOFT.search(zh): E.append(f'{w} 没留余地')
                if not SOFT_EN.search(en): E.append(f'{w} en 没留余地')
                if re.search(r"\b(will|you'll|it'll)\b", en, re.I): W.append(f'{w} en 用了 will')
            if r in ('shadow', 'hidden') and not SOFT.search(zh): W.append(f'{w} 像在断言，考虑留余地')
            if r == 'message' and (re.search('今天|今日|今晚', zh) or re.search(r'\btoday|tonight\b', en, re.I)): E.append(f'{w} 写了「今天」')
            if r == 'other':
                if not OTHER.search(zh): E.append(f'{w} 没写成你的印象')
                if not OTHER_EN.search(en): E.append(f'{w} en 没写成你的印象')
            if re.match('过去|现在|未来|阻碍|建议|助力|对方|身体上', zh): W.append(f'{w} 以位置名开头')
            if '而是' in zh: img += 1
            op[zh[:2]] += 1
        if img > 3: W.append(f'{o} 有 {img} 段用「不是……而是」')
        h = got.get('hopes', {}).get('zh', '')
        if re.match('你?(盼|希望|想要|期待|向往)', h) and re.search('又怕|也怕|又担心|却怕', h): W.append(f'{o}.hopes 是「你盼着……又怕……」的老骨架')
        for k, v in op.items():
            if v > 3: W.append(f'{o} 有 {v} 段以「{k}」开头')
    for r in need & set(d.get('up', {})) & set(d.get('rev', {})):
        a, b = d['up'][r]['zh'], d['rev'][r]['zh']
        g = lambda s: {s[i:i + 3] for i in range(len(s) - 2)}
        if len(g(a) & g(b)) / max(1, min(len(g(a)), len(g(b)))) > .35: W.append(f'{r} 正逆位太像')
    return E, W

def cross(waves):
    seg, first = defaultdict(set), defaultdict(Counter); N = Counter()
    for f in sorted(os.listdir(D)):
        d = json.load(open(os.path.join(D, f), encoding='utf-8'))
        for o in ('up', 'rev'):
            for r, t in d.get(o, {}).items():
                z = re.sub(r'[\s，。、；：！？「」（）…—]', '', t['zh']); k = f"{d['card']}.{o}.{r}"; N[r] += 1
                for i in range(len(z) - 10): seg[z[i:i + 11]].add(k)
                first[r][t['zh'][:4]] += 1
    dup = Counter()
    for g, s in seg.items():
        if len(s) > 1: dup[tuple(sorted(s)[:4])] += 1
    print('有 11 字以上相同片段的组合', len(dup)); [print('  ', n + 10, k) for k, n in dup.most_common(40)]
    print('同一角色里开头四字扎堆（≥6）', {r: [(a, b) for a, b in c.most_common(4) if b >= 6] for r, c in first.items() if c.most_common(1)[0][1] >= 6})

if __name__ == '__main__':
    a = sys.argv[1:]; w = 'all'
    if '--wave' in a: i = a.index('--wave'); w = a[i + 1]; del a[i:i + 2]
    waves = {1, 2} if w == 'all' else {int(w)}
    ids = [x for x in a if not x.startswith('--')] or sorted(f[:-5] for f in os.listdir(os.path.join(ROOT, 'ai/positions/packets')))
    ne = nw = 0
    for c in ids:
        E, W = check(c, waves); ne += len(E); nw += len(W)
        if E or W: print(c, *[f'\n  错误 {e}' for e in E[:30]], *[f'\n  提醒 {x}' for x in W])
    print(f'{len(ids)} 张牌，错误 {ne}，提醒 {nw}')
    if '--cross' in a: cross(waves)
