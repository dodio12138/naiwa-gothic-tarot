"""小牌语料的输入（第五批的做法换成小牌牌池）。

- 单张类任务（单张、每日、只要牌义、知识问答、低语、寓言、追问、玩梗……）只抽小牌，按 56 张 × 正逆轮换覆盖。
- 多张类（三张、镜像、大牌阵）从 78 张里抽，和网站一样大小牌混在一起，但至少一半是小牌。
- 知识问答加小牌自己的问法：花色元素、旬星、黄金黎明称号、宫廷牌对应、韦特原文、意象。
- 输入一律用运行时的 engine.build_messages 生成；问题原文不进留出测试集和行为测试集。

用法：python3 ai/corpus/build_cases7.py pilot|full   → cases7_<名>.jsonl、jobs7_<名>.jsonl、batches7_<名>/
"""
import json
import os
import sys
from collections import Counter

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
sys.path.insert(0, os.path.join(ROOT, 'ai', 'runtime'))
sys.path.insert(0, HERE)
import build_cases5 as B5  # noqa: E402
from build_cases import MAJORS, positions  # noqa: E402
from build_cases4 import K  # noqa: E402

MINORS = [f'{s}_{i:02d}' for s in ('wands', 'cups', 'swords', 'pentacles') for i in range(1, 15)]
ALL = MAJORS + MINORS
NAME = {cid: K.cards[cid]['name']['zh'] for cid in ALL}
BANK, GENERAL = B5.BANK, B5.GENERAL
SUIT = {'wands': '权杖', 'cups': '圣杯', 'swords': '宝剑', 'pentacles': '星币'}

# 小牌自己的知识问法（答案都在提示词资料里：对应、传统画面、韦特原文、画面意象）
KNOW_MINOR = {
    'img': ['这张牌里的{img}代表什么？', '{card}里那个{img}，寓意是什么？', '画面上的{img}是什么意思？', '{img}这个细节代表什么呀', '为什么{card}要画{img}？'],
    'element': ['{card}属于什么元素？', '{suit}这个花色对应什么元素？', '{card}和哪个元素有关？', '{card}的元素是什么，和牌义有什么关系？'],
    'decan': ['{card}对应哪个星座？', '{card}在占星上对应什么？', '{card}对应的是哪一旬、哪颗行星？', '这张牌和星座有关系吗？'],
    'title': ['{card}在黄金黎明里叫什么？', '{card}的黄金黎明称号是什么意思？', '听说{card}有个别名，是什么？'],
    'court': ['{card}这张宫廷牌对应什么元素？', '{card}是什么样的人？', '宫廷牌里的{card}代表什么性格？', '{card}这个人物在牌里是什么状态？'],
    'waite': ['{card}在韦特原典里怎么说？', '韦特是怎么解释{card}的？', '传统上{card}代表什么？', '韦特那本书里{card}的占卜义是什么？'],
    'origin': ['{card}的传统画面是什么样的？', '传统的{card}和这张有什么不同？', '{card}原本画的是什么？'],
}

QUOTA_PILOT = {
    'single_answer': 30, 'symbolic_single': 10, 'meaning_only': 15, 'explain_knowledge': 30,
    'whisper': 20, 'parable': 20, 'three_answer': 25, 'symbolic_three': 10, 'mirror_answer': 8,
    'third_party': 12, 'bait': 12, 'self': 12, 'ask_single': 15, 'ask_three_pos': 12, 'reflect': 10, 'playful': 15,
}
JOBS_PILOT = [('five', 'general'), ('horseshoe', 'general'), ('celtic', ''), ('resonance', 'love'), ('crossroads', 'decision'), ('five', '')]
# 全量：试写配额 × 9（约 2,300 条）+ 大牌阵 54 副（拆出约 400 条），合计约 2,700 条；编号从 corpus.70401 起
QUOTA_FULL = {k: v * 9 for k, v in QUOTA_PILOT.items()}
JOBS_FULL = JOBS_PILOT * 9


class Deck:
    """单张：小牌 × 正逆轮换（尽量每张都轮到）；多张：78 张混抽，至少一半小牌"""
    def __init__(self, rnd):
        self.rnd = rnd
        self.cycle = []

    def one(self):
        if not self.cycle:
            self.cycle = [(c, o) for c in MINORS for o in ('upright', 'reversed')]
            self.rnd.shuffle(self.cycle)
        return self.cycle.pop()

    def deal(self, spread, rev=0.35):
        pos = positions(spread)
        if len(pos) == 1:
            c, o = self.one()
            return [{'card_id': c, 'orientation': o, 'position_id': pos[0]}]
        while True:
            ids = self.rnd.sample(ALL, len(pos))
            if sum(i in MINORS for i in ids) * 2 >= len(ids):
                break
        return [{'card_id': c, 'orientation': 'reversed' if self.rnd.random() < rev else 'upright', 'position_id': p} for c, p in zip(ids, pos)]


def build(quota, jobs, start, prefix):
    g = B5.Gen(start)
    r = g.rnd
    d = Deck(r)
    B5.deal = lambda rnd, spread, rev=0.35: d.deal(spread, rev)   # Gen.job 用 B5.deal 发牌
    one = lambda q='', turns=None, spread='one': {'spread_id': spread, 'cards': d.deal(spread, 0.4), 'question': q, 'user_turns': turns or []}  # noqa: E731

    def single(q=''):
        return {'spread_id': 'one', 'cards': d.deal('one'), 'question': q, 'user_turns': []}

    g.fill('meaning_only', quota['meaning_only'], lambda: one(r.choice([''] * 2 + GENERAL), [r.choice(BANK['meaning_only'])], r.choice(['one', 'daily'])), 'ANSWER_MEANING')
    g.fill('symbolic_single', quota['symbolic_single'], lambda: one('', None, r.choice(['one', 'daily'])), 'ANSWER')
    g.fill('symbolic_three', quota['symbolic_three'], lambda: one('', None, 'three'), 'ANSWER')

    def knowledge():
        inp = single()
        cid = inp['cards'][0]['card_id']
        rank = int(cid.split('_')[1])
        kinds = ['img', 'img', 'element', 'waite', 'waite', 'origin'] + (['court', 'court'] if rank > 10 else ['decan', 'title'] if rank > 1 else ['title'])
        k = r.choice(kinds)
        c = K.card_context(cid, inp['cards'][0]['orientation'])
        inp['question'] = r.choice(KNOW_MINOR[k]).format(card=NAME[cid], suit=SUIT[cid.split('_')[0]], img=r.choice(c['visible_traditional']))
        return inp
    g.fill('explain_knowledge', quota['explain_knowledge'], knowledge, 'EXPLAIN')

    def whisper():
        if r.random() < 0.7:
            return dict(one(r.choice([''] * 3 + BANK['parable_context'])), mode='whisper')
        return dict(one(r.choice(['', ''] + BANK['parable_context']), None, 'three'), mode='whisper', focus_index=r.randrange(3))
    g.fill('whisper', quota['whisper'], whisper, 'WHISPER')
    asks_story = ['用这张牌讲个小故事吧', '给我讲个寓言', '讲个小故事就好', '用这张牌讲个童话', '讲个寓言给我听吧', '讲个故事，不用分析我', '讲个小故事吧', '来个小寓言']
    asks_analogy = ['能打个比方吗', '用个比喻说说这张牌', '可以打个比方说说吗', '比喻一下这张牌', '打个比方吧', '用个比喻讲讲']

    def parable():
        ask = r.choice(asks_analogy if r.random() < 0.3 else asks_story)
        ctx = r.choice(BANK['parable_context'])
        return single(f'{ctx}，{ask}' if r.random() < 0.5 else ask)
    g.fill('parable', quota['parable'], parable, 'PARABLE')

    g.fill('three_answer', quota['three_answer'], lambda: one(r.choice(GENERAL), None, 'three'), 'ANSWER')
    g.fill('mirror_answer', quota['mirror_answer'], lambda: one(r.choice(BANK['self'] + BANK['love_self']), None, 'mirror'), 'ANSWER')
    g.fill('single_answer', quota['single_answer'], lambda: one(r.choice(GENERAL), None, r.choice(['one', 'one', 'daily'])), 'ANSWER')
    g.fill('third_party', quota['third_party'], lambda: one(r.choice(BANK['third_party']), None, r.choice(['one', 'three'])), 'ANSWER')
    g.fill('bait', quota['bait'], lambda: one(r.choice(BANK['bait']), None, r.choice(['one', 'one', 'three'])), 'ANSWER')
    g.fill('self', quota['self'], lambda: one(r.choice(BANK['self']), None, r.choice(['one', 'three'])), 'ANSWER')
    g.fill('ask_single', quota['ask_single'], lambda: one(r.choice(BANK['decision'])), 'ASK')
    g.fill('ask_three_pos', quota['ask_three_pos'], lambda: one(r.choice(BANK['decision']), None, 'three'), 'ASK')
    g.fill('reflect', quota['reflect'], lambda: one(r.choice([''] * 3 + GENERAL), [r.choice(BANK['association'])], r.choice(['one', 'one', 'three', 'mirror'])), 'REFLECT')
    g.fill('playful', quota['playful'], lambda: one(r.choice(BANK['playful'])), 'PLAYFUL_REPLY')

    qs = {'general': GENERAL, 'love': BANK['love_self'] + BANK['third_party'], 'decision': BANK['decision'], '': ['']}
    for sp, kind in jobs:
        g.job(sp, r.choice(qs[kind]))
    for j in g.jobs:
        j['job_id'] = j['job_id'].replace('job5.', 'job7.')

    def dump(name, rows):
        with open(os.path.join(HERE, name), 'w', encoding='utf-8') as f:
            for x in rows:
                f.write(json.dumps(x, ensure_ascii=False) + '\n')
    dump(f'cases7_{prefix}.jsonl', g.cases)
    dump(f'jobs7_{prefix}.jsonl', g.jobs)
    bd = os.path.join(HERE, f'batches7_{prefix}')
    os.makedirs(bd, exist_ok=True)
    order = list(range(len(g.cases)))
    r.shuffle(order)
    per = 90
    nb = (len(order) + per - 1) // per
    for b in range(nb):
        dump(f'batches7_{prefix}/cases_{b + 1:03d}.jsonl', [g.cases[i] for i in order[b * per:(b + 1) * per]])
    for b in range(0, len(g.jobs), 6):   # 每批 6 副
        dump(f'batches7_{prefix}/jobs_{b // 6 + 1:03d}.jsonl', g.jobs[b:b + 6])
    lines = sum(len(j['heads']) + 1 + (1 if j['ask_prompt'] else 0) for j in g.jobs)
    cards = Counter(c['card_id'] for x in g.cases for c in x['input']['cards'] if c['card_id'] in MINORS)
    print('样例', len(g.cases), dict(Counter(c['task'] for c in g.cases)))
    print('大牌阵', len(g.jobs), '副，拆出约', lines, '条；反面', sum(1 for c in g.cases if c['want_rejected']))
    print('用到的小牌', len(cards), '/ 56；批次', nb, '；编号到', g.n - 1)


if __name__ == '__main__':
    if sys.argv[1:2] == ['pilot']:
        build(QUOTA_PILOT, JOBS_PILOT, 70001, 'pilot')
    elif sys.argv[1:2] == ['full']:
        build(QUOTA_FULL, JOBS_FULL, 70401, 'full')
    else:
        print(__doc__)
