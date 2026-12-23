"""按牌位解读：角色表、资料包。
74 个牌位归并成 38 个「角色」（同一种问法只写一次），写进 data/spreads.json 每个牌位的 role 字段；
再给每张牌导出一份写作资料 ai/positions/packets/<牌>.json。
用法：python3 ai/positions/setup.py"""
import json, os
ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
P = lambda *a: os.path.join(ROOT, *a)

# 角色：波次, 中文名, 这个位置在问什么（给写手看）
ROLES = {
 'message': (1, '启示 / 今日', '单抽一张时的提醒：眼下值得留意什么（留意、看见，不是去做一件事，那是 advice）。每日一签和普通单抽共用，所以不写「今天」「今日」。'),
 'past': (1, '过去', '来路与旧的影响：这张牌的状态曾经怎样、留下了什么、现在也许正在淡去。用过去的口吻，不编具体往事。'),
 'present': (1, '现在 / 现状', '此刻的处境是什么样子。不必每段都写「还没注意到的」那一半。'),
 'future': (1, '未来 / 可能的发展', '顺着现在走下去可能出现的样子。必须留余地（可能、也许、或许、慢慢……），不是定数，也仍受选择影响。'),
 'obstacle': (1, '阻碍 / 挑战', '卡在哪里：可能在外面，也可能是自己的习惯。正位的好牌也要写出它怎样会变成阻碍（过头、依赖、舍不得）。'),
 'advice': (1, '建议 / 行动', '一个可以试的方向，具体、小、做得到。只给一条，不说教。'),
 'support': (1, '助力', '手边已有、可以借用的力量。逆位或难的牌也要写出它能帮上什么。'),
 'hidden': (1, '潜在影响 / 潜意识 / 隐秘', '还没被看清、却可能在起作用的东西。用「也许」「可能」，不断言，不说创伤。'),
 'conscious': (1, '意识 / 目标', '自己清楚知道、说得出口、正在追求或在意的。'),
 'self': (1, '自我 / 我的需要', '在这件事或这段关系里，你的状态、需要、怎么看自己。'),
 'other': (1, '对方（你眼中）', '你眼中的对方。必须写成你的印象（在你眼里、你看到的、你觉得），不断言对方真实的想法和感受。'),
 'bond': (1, '关系', '两个人之间（恋人、朋友、伙伴都适用）正在发生的事，从你的角度看。'),
 'environment': (1, '外部环境', '身边的人和处境给你的影响。'),
 'hopes': (1, '希望与恐惧', '期待的和害怕的常是同一件事：两面都要写到。'),
 'option': (1, '某个选择', '如果选这一边，你可能会处在什么状态。不说选它对还是错，不写 A 或 B。'),
 'factor': (1, '考虑因素', '做决定时值得放在心上的一件事。不替人决定。'),
 'gain': (2, '某个选择的机会', '走这条路可能得到什么。难的牌也要写出能得到的。不写 A 或 B。'),
 'cost': (2, '某个选择的代价', '走这条路可能要付出什么。好牌也有代价。不写 A 或 B。'),
 'common': (2, '共同基础', '两个人共有的东西：共同的习惯、经历过的相处、都在意的事。写「你们」。不断言对方的想法。'),
 'conflict': (2, '冲突', '两个人彼此摩擦的地方。不归罪任何一方。'),
 'communication': (2, '沟通', '话可以怎么说、怎么听；也适用于学习和身边的往来。'),
 'body': (2, '身体', '精力、休息、感官和日常节奏。绝不提疾病、症状、治疗。'),
 'mind': (2, '思想', '脑子里在转的念头、计划和担心。'),
 'spirit': (2, '精神', '让你觉得有意义、有寄托的东西。不涉宗教教义。'),
 'persona': (2, '人格面具 / 呈现给世界的样子', '你向外展示的样子，和你如何开始一件事。'),
 'shadow': (2, '阴影', '被藏起或不愿承认的部分。语气温和，不指责、不诊断。'),
 'whole': (2, '自性', '把展示的和藏起的都包进来，更完整的你。'),
 'origin': (2, '起源 / 根基', '事情从哪里开始，最底下的基础是什么。'),
 'disturbance': (2, '扰动', '打破平衡的那件事：变故、新消息，或一个新念头。'),
 'gravity': (2, '引力', '把你往某个方向拉的力量：渴望、责任，或身边的人。'),
 'resources': (2, '资源', '钱、物质和真正看重的东西。不给投资理财建议。'),
 'roots': (2, '家与根基', '家、家人，让人安下心来的地方。不假设用户的家庭情况。'),
 'joy': (2, '创造与快乐', '恋爱、玩乐、创作，让你发光的事。'),
 'daily': (2, '日常', '工作的日常、习惯。不谈疾病。'),
 'shared': (2, '共享与蜕变', '与他人共有的东西、亲密，和需要经历的转变。不吓人。'),
 'horizons': (2, '远方', '信念、远行、学习，想弄懂的更大的道理。'),
 'calling': (2, '志业', '事业、名声、想成为的样子。不预测升职成败。'),
 'community': (2, '群体', '朋友、团体、对未来的愿望。'),
}
MAP = {
 'daily': ['message'], 'one': ['message'], 'three': ['past', 'present', 'future'], 'problem': ['present', 'obstacle', 'advice'],
 'bodymind': ['body', 'mind', 'spirit'], 'relation': ['self', 'other', 'bond'], 'explore': ['conscious', 'hidden', 'advice'],
 'decision': ['option', 'option', 'factor'], 'five': ['present', 'obstacle', 'support', 'advice', 'future'],
 'horseshoe': ['past', 'present', 'hidden', 'obstacle', 'environment', 'advice', 'future'],
 'celtic': ['present', 'obstacle', 'origin', 'past', 'conscious', 'future', 'self', 'environment', 'hopes', 'future'],
 'zodiac': ['persona', 'resources', 'communication', 'roots', 'joy', 'daily', 'bond', 'shared', 'horizons', 'calling', 'community', 'hidden'],
 'mirror': ['persona', 'shadow', 'whole'], 'system': ['past', 'disturbance', 'future'], 'cosmic': ['origin', 'gravity', 'future'],
 'crossroads': ['present', 'gain', 'cost', 'gain', 'cost'], 'resonance': ['self', 'other', 'common', 'conflict', 'communication', 'advice'],
}

if __name__ == '__main__':
    p = P('data', 'spreads.json'); S = json.load(open(p, encoding='utf-8'))
    for s in S['spreads']:
        m = MAP[s['id']]; assert len(m) == len(s['positions']), s['id']
        for x, r in zip(s['positions'], m):
            assert r in ROLES; x['role'] = r
    json.dump(S, open(p, 'w', encoding='utf-8'), ensure_ascii=False, indent=2); open(p, 'a').write('\n')
    json.dump({k: {'wave': v[0], 'name': v[1], 'ask': v[2]} for k, v in ROLES.items()}, open(P('ai/positions/roles.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    A = json.load(open(P('data/visual_symbols.json'), encoding='utf-8'))['artworks']; A = A if isinstance(A, list) else list(A.values())
    V = {a['card_id']: a for a in A}
    R = {a['card']: a for a in json.load(open(P('data/archetypes.json'), encoding='utf-8'))['archetypes']}
    for c in json.load(open(P('data/cards.json'), encoding='utf-8'))['cards']:
        v, a = V[c['id']], R[c['id']]
        out = {'id': c['id'], 'name': c['name'], 'keywords': c['keys'], 'upright': c['up'], 'reversed': c['rev'],
               'advice': {'upright': c['facets']['up']['advice'], 'reversed': c['facets']['rev']['advice']},
               'love_work': {o: {f: c['facets'][k][f]['zh'] for f in ('love', 'work')} for o, k in (('upright', 'up'), ('reversed', 'rev'))},
               'picture': v['visual_description'], 'symbols_zh': [s['zh'] for s in v['visual_symbols']],
               'light': a['light'], 'shadow': a['shadow'], 'states': {k: t['zh'] for k, t in a['states'].items()}}
        json.dump(out, open(P('ai/positions/packets', c['id'] + '.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print(len(ROLES), '个角色；第一波', sum(v[0] == 1 for v in ROLES.values()))
