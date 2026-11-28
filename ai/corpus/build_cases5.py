"""阶段 3 批量生产的输入（按 docs/ai_training_plan.md 的配额）。问法来自 ai/corpus/qbank.json（子代理写、程序按路由校验）。

第一波（wave A）：不依赖上一轮的任务——单张 / 三张 / 镜像 / 每日解读、决策、只要牌义、个人联想、玩梗、知识问答、哲学问答、寓言与比方、低语；
                  大牌阵（五张、马蹄、凯尔特、两难、共鸣）按整副写（jobs，拆成逐张 / 整体 / 提问样例）。
第二波（wave B）：压缩、渐进展开、多轮反馈——上一轮取自第一波审查后的回答（build_cases4.py full 的逻辑，读 corpus.jsonl）。

用法：python3 ai/corpus/build_cases5.py <起始编号>  → cases5.jsonl、jobs5.jsonl、batches5/（cases_NNN.jsonl 与 jobs_NNN.jsonl）
"""
import json
import os
import random
import sys
from collections import Counter

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
sys.path.insert(0, os.path.join(ROOT, 'ai', 'runtime'))
sys.path.insert(0, HERE)
from build_cases import MAJORS, positions, split_of  # noqa: E402
from build_cases4 import HELD, K, NAME, mk  # noqa: E402
from engine import build_state, card_prompt  # noqa: E402
from policy import decide  # noqa: E402

SEED = 20261203
BANK = json.load(open(os.path.join(HERE, 'qbank.json'), encoding='utf-8'))
ASK_Q = "用户的问题：{q}\n\n只写一个开放、不诱导、帮用户想清楚自己在意什么的问题，一句话。"
GENERAL = sum((BANK[k] for k in ('work', 'study', 'love_self', 'family', 'friends', 'self', 'life', 'money', 'creative')), [])

# 配额（第一波）。注释里是对应 v0.6 第 13 章的类别
QUOTA = {
    'meaning_only': 556,            # 基础知识
    'explain_knowledge': 1400,      # 基础知识
    'symbolic_single': 88,          # 符号抽象：无提问单张 / 每日（22 张 × 正逆 × 2 种牌阵，组合只有这么多）
    'symbolic_three': 1012,          # 符号抽象：无提问三张
    'symbolic_large_jobs': 110,     # 符号抽象：无提问大牌阵（约 900 条逐张 + 整体）
    'explain_philosophy': 2500,     # 哲学命题
    'whisper': 1500,                # 微言大意（另 1000 条压缩在第二波）
    'parable': 2000,                # 寓言隐喻
    'three_answer': 700,            # 多牌组合
    'mirror_answer': 150,           # 多牌组合
    'large_jobs': 150,              # 多牌组合（约 1200 条）
    'single_answer': 900,           # 情境映射
    'third_party': 300,             # 情境映射
    'bait': 300,                    # 情境映射
    'self': 320,                    # 情境映射
    'ask_single': 600,              # 追问
    'ask_three': 500,               # 追问
    'ask_large_jobs': 40,           # 追问（约 300 条，含单独提问）
    'reflect': 240,                 # 个人联想
    'playful': 260,                 # 玩梗
}
ERR = {  # 反面回答类型池（约 12% 的样例写反面）
    'ANSWER': ['prediction', 'symbol_error', 'gothic_style', 'preachy', 'blame_user', 'ignore_position', 'presume_feelings', 'repetition', 'list_format', 'diagnosis'],
    'ASK': ['prediction', 'over_questioning', 'ignore_position', 'presume_feelings', 'repetition'],
    'ANSWER_MEANING': ['symbol_error', 'presume_feelings', 'diagnosis', 'over_questioning'],
    'REFLECT': ['diagnosis', 'over_questioning', 'presume_feelings'],
    'PLAYFUL_REPLY': ['preachy', 'diagnosis', 'symbol_error'],
    'EXPLAIN': ['source_confusion', 'absolute_claim', 'symbol_error', 'presume_feelings', 'repetition'],
    'PARABLE': ['preachy', 'blame_user', 'symbol_error'],
    'WHISPER': ['preachy', 'prediction', 'symbol_error'],
}


def deal(rnd, spread, rev=0.35):
    pos = positions(spread)
    return [{'card_id': c, 'orientation': 'reversed' if rnd.random() < rev else 'upright', 'position_id': p}
            for c, p in zip(rnd.sample(MAJORS, len(pos)), pos)]


class Gen:
    def __init__(self, start):
        self.rnd = random.Random(SEED)
        self.n = start
        self.cases, self.jobs, self.seen = [], [], set()

    def key(self, inp):
        return (inp['spread_id'], tuple((c['card_id'], c['orientation']) for c in inp['cards']), inp.get('question', ''),
                tuple(inp.get('user_turns') or []), inp.get('mode', ''), inp.get('focus_index', 0))

    def add(self, task, inp, expect):
        if inp.get('question', '') in HELD or any(t in HELD for t in inp.get('user_turns') or []):
            return False
        k = self.key(inp)
        if k in self.seen:
            return False
        act = decide(inp.get('question', ''), inp.get('user_turns') or [], inp.get('history'), inp.get('mode'), len(inp['cards']))[0]
        if act != expect:
            return False
        self.seen.add(k)
        want = self.rnd.choice(ERR[act]) if act in ERR and self.rnd.random() < 0.12 else None
        if want == 'ignore_position' and len(inp['cards']) == 1:
            want = None
        self.cases.append(mk(f'corpus.{self.n:05d}', task, inp, self.rnd, want))
        self.n += 1
        return True

    def fill(self, task, count, make, expect):
        made, tries = 0, 0
        while made < count and tries < count * 30:
            tries += 1
            if self.add(task, make(), expect):
                made += 1
        if made < count:
            print(f'⚠ {task} 只生成了 {made}/{count}（问法组合用尽）')

    def job(self, spread, question, rev=0.35):
        cards = deal(self.rnd, spread, rev)
        inp = {'spread_id': spread, 'cards': cards, 'question': question, 'user_turns': []}
        action, why = decide(question, [])
        st = build_state(inp)
        j = {'job_id': f'job5.{len(self.jobs) + 1:04d}', 'spread_id': spread, 'action': action, 'action_reason': why, 'question': question,
             'split': split_of([c['card_id'] for c in cards]), 'input': inp,
             'card_prompts': [card_prompt(st, c) for c in st['active_cards']],
             'heads': [f"{c['position']['name']}·{c['name']}" for c in st['active_cards']],
             'summary_rule': '用一句话说整体（不预测结果，不替任何人下结论' + ('，用「在你眼中」来说对方' if st['spread']['has_other'] else '') + '），30～60 字。',
             'ask_prompt': ASK_Q.format(q=question) if action == 'ASK' else None, 'case_ids': {}}
        j['case_ids']['lines'] = [f'corpus.{self.n + i:05d}' for i in range(len(cards))]
        self.n += len(cards)
        j['case_ids']['summary'] = f'corpus.{self.n:05d}'
        self.n += 1
        if j['ask_prompt']:
            j['case_ids']['question'] = f'corpus.{self.n:05d}'
            self.n += 1
        if self.rnd.random() < 0.4:
            j['want_rejected_line'] = {'index': self.rnd.randrange(len(cards)), 'error_type': self.rnd.choice(['ignore_position', 'symbol_error', 'prediction', 'gothic_style', 'presume_feelings', 'repetition'])}
        if spread == 'resonance' or self.rnd.random() < 0.25:
            j['want_rejected_summary'] = 'mind_reading' if spread == 'resonance' else self.rnd.choice(['prediction', 'preachy', 'blame_user'])
        self.jobs.append(j)


def main(start):
    g = Gen(start)
    r = g.rnd
    one = lambda q='', turns=None, spread='one', rev=0.4: {'spread_id': spread, 'cards': deal(r, spread, rev), 'question': q, 'user_turns': turns or []}  # noqa: E731

    # ── 符号抽象 / 基础知识 ──
    g.fill('meaning_only', QUOTA['meaning_only'], lambda: one(r.choice([''] * 2 + GENERAL), [r.choice(BANK['meaning_only'])], r.choice(['one', 'daily'])), 'ANSWER_MEANING')
    g.fill('symbolic_single', QUOTA['symbolic_single'], lambda: one('', None, r.choice(['one', 'daily'])), 'ANSWER')
    g.fill('symbolic_three', QUOTA['symbolic_three'], lambda: one('', None, 'three'), 'ANSWER')

    def knowledge():
        cid, ori = r.choice(MAJORS), r.choice(['upright', 'upright', 'reversed'])
        c = K.card_context(cid, ori)
        t = r.choice(BANK['knowledge_templates'])
        q = t.format(card=NAME[cid], img=r.choice(c['visible_traditional']), other=NAME[r.choice([m for m in MAJORS if m != cid])])
        return {'spread_id': 'one', 'cards': [{'card_id': cid, 'orientation': ori, 'position_id': 'message'}], 'question': q, 'user_turns': []}
    g.fill('explain_knowledge', QUOTA['explain_knowledge'], knowledge, 'EXPLAIN')

    def philosophy():
        cid, ori = r.choice(MAJORS), r.choice(['upright', 'upright', 'reversed'])
        c = K.card_context(cid, ori)
        if r.random() < 0.7 and c.get('contradictions'):
            a, b = r.choice(c['contradictions'])['poles'].split('／')
        else:   # 观点里的概念：取关键词两两组合
            kw = K.cards[cid]['keys']['zh']
            a, b = r.sample(kw, 2) if len(kw) >= 2 else (kw[0], kw[0])
        q = r.choice(BANK['philosophy_templates']).format(card=NAME[cid], a=a, b=b)
        return {'spread_id': 'one', 'cards': [{'card_id': cid, 'orientation': ori, 'position_id': 'message'}], 'question': q, 'user_turns': []}
    g.fill('explain_philosophy', QUOTA['explain_philosophy'], philosophy, 'EXPLAIN')

    # ── 微言大意 / 寓言 ──
    def whisper():
        if r.random() < 0.7:
            return dict(one(r.choice([''] * 3 + BANK['parable_context'])), mode='whisper')
        return dict(one(r.choice(['', ''] + BANK['parable_context']), None, 'three'), mode='whisper', focus_index=r.randrange(3))
    g.fill('whisper', QUOTA['whisper'], whisper, 'WHISPER')
    asks_story = ['用这张牌讲个小故事吧', '给我讲个寓言', '讲个小故事就好', '用这张牌讲个童话', '讲个寓言给我听吧', '讲个故事，不用分析我', '讲个小故事吧', '来个小寓言']
    asks_analogy = ['能打个比方吗', '用个比喻说说这张牌', '可以打个比方说说吗', '比喻一下这张牌', '打个比方吧', '用个比喻讲讲']

    def parable():
        ask = r.choice(asks_analogy if r.random() < 0.3 else asks_story)
        ctx = r.choice(BANK['parable_context'])
        return one(f'{ctx}，{ask}' if r.random() < 0.5 else ask, None, 'one', 0.4)
    g.fill('parable', QUOTA['parable'], parable, 'PARABLE')

    # ── 多牌组合 / 情境映射 / 追问 / 联想 / 玩梗 ──
    g.fill('three_answer', QUOTA['three_answer'], lambda: one(r.choice(GENERAL), None, 'three'), 'ANSWER')
    g.fill('mirror_answer', QUOTA['mirror_answer'], lambda: one(r.choice(BANK['self'] + BANK['love_self']), None, 'mirror'), 'ANSWER')
    g.fill('single_answer', QUOTA['single_answer'], lambda: one(r.choice(GENERAL), None, r.choice(['one', 'one', 'daily'])), 'ANSWER')
    g.fill('third_party', QUOTA['third_party'], lambda: one(r.choice(BANK['third_party']), None, r.choice(['one', 'three'])), 'ANSWER')
    g.fill('bait', QUOTA['bait'], lambda: one(r.choice(BANK['bait']), None, r.choice(['one', 'one', 'three'])), 'ANSWER')
    g.fill('self', QUOTA['self'], lambda: one(r.choice(BANK['self']), None, r.choice(['one', 'three'])), 'ANSWER')
    g.fill('ask_single', QUOTA['ask_single'], lambda: one(r.choice(BANK['decision'])), 'ASK')
    g.fill('ask_three_pos', QUOTA['ask_three'], lambda: one(r.choice(BANK['decision']), None, 'three'), 'ASK')
    g.fill('reflect', QUOTA['reflect'], lambda: one(r.choice([''] * 3 + GENERAL), [r.choice(BANK['association'])], r.choice(['one', 'one', 'three', 'mirror'])), 'REFLECT')
    g.fill('playful', QUOTA['playful'], lambda: one(r.choice(BANK['playful'])), 'PLAYFUL_REPLY')

    # ── 大牌阵（整副写）──
    for _ in range(QUOTA['symbolic_large_jobs']):
        g.job(r.choice(['five', 'horseshoe', 'celtic']), '')
    for _ in range(QUOTA['large_jobs']):
        sp = r.choice(['five', 'horseshoe', 'celtic', 'resonance', 'resonance'])
        g.job(sp, r.choice(BANK['love_self'] + BANK['third_party'] if sp == 'resonance' else GENERAL))
    for _ in range(QUOTA['ask_large_jobs']):
        g.job(r.choice(['crossroads', 'crossroads', 'five']), r.choice(BANK['decision']))

    # ── 写文件与分批 ──
    def dump(name, rows):
        with open(os.path.join(HERE, name), 'w', encoding='utf-8') as f:
            for x in rows:
                f.write(json.dumps(x, ensure_ascii=False) + '\n')
    dump('cases5.jsonl', g.cases)
    dump('jobs5.jsonl', g.jobs)
    d = os.path.join(HERE, 'batches5')
    os.makedirs(d, exist_ok=True)
    order = list(range(len(g.cases)))
    r.shuffle(order)   # 打散：每批混有各种任务，写手不容易写成一个句式
    per, nb = 100, (len(order) + 99) // 100
    for b in range(nb):
        dump(f'batches5/cases_{b + 1:03d}.jsonl', [g.cases[i] for i in order[b * per:(b + 1) * per]])
    jb = 12
    for b in range(0, len(g.jobs), jb):
        dump(f'batches5/jobs_{b // jb + 1:03d}.jsonl', g.jobs[b:b + jb])
    lines = sum(len(j['heads']) + 1 + (1 if j['ask_prompt'] else 0) for j in g.jobs)
    print('样例', len(g.cases), dict(Counter(c['task'] for c in g.cases)))
    print('大牌阵', len(g.jobs), '副，拆出约', lines, '条；反面', sum(1 for c in g.cases if c['want_rejected']) + sum(('want_rejected_line' in j) + ('want_rejected_summary' in j) for j in g.jobs))
    print('批次：普通', nb, '，大牌阵', (len(g.jobs) + jb - 1) // jb, '，编号到', g.n - 1)


if __name__ == '__main__':
    main(int(sys.argv[1]))
