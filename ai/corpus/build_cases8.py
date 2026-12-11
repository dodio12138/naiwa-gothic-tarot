"""第八批：针对 v3-dpo2b 盲评输掉的两类补写——三张解读、压缩（2026-12-11）。

盲评（ai/eval/README.md「v3-dpo2b 验收」）：三张解读 3:8 输（结尾叠低语、整体没回到提问、个别句子别扭、编画面动作），
压缩 1:3 输（丢了原句的安顿或「可能」、改了意思、残句）。
- 三张：78 张混抽（大小牌都有），300 条：带问题的 240、不带问题的 60。
- 压缩：200 条，上一轮解读取自已审查语料（大牌主语料 + 第七批小牌全量），单张 100、多张 100。
- 反面回答比例提高到约 40%，类型针对上面的毛病；新增 whisper_pileup、off_question、drops_anchor（定义见 WRITER_BRIEF_8.md）。
用法：python3 ai/corpus/build_cases8.py   → cases8.jsonl、batches8/
"""
import gzip
import json
import os
import random
import sys
from collections import Counter

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'runtime'))
sys.path.insert(0, HERE)
import build_cases5 as B5  # noqa: E402
from build_cases import MAJORS, positions  # noqa: E402
from build_cases5 import HELD  # noqa: E402

MINORS = [f'{s}_{i:02d}' for s in ('wands', 'cups', 'swords', 'pentacles') for i in range(1, 15)]
ALL = MAJORS + MINORS
REJ_RATE = 0.4
ERR8 = {
    'three': ['whisper_pileup', 'off_question', 'symbol_error', 'repetition'],
    'three_noq': ['whisper_pileup', 'symbol_error', 'repetition'],
    'compress': ['drops_anchor', 'adds_content', 'prediction'],
}


def deal(rnd, spread, rev=0.35):
    pos = positions(spread)
    return [{'card_id': c, 'orientation': 'reversed' if rnd.random() < rev else 'upright', 'position_id': p}
            for c, p in zip(rnd.sample(ALL, len(pos)), pos)]


def reviewed_answers():
    """可以拿来压缩的已审查回答：单张 / 三张的 ANSWER，没有问题标记，问题不在留出集"""
    rows = [json.loads(l) for l in gzip.open(os.path.join(HERE, 'corpus.jsonl.gz'), 'rt', encoding='utf-8')]
    rows += [json.loads(l) for l in gzip.open(os.path.join(HERE, 'corpus7_full.jsonl.gz'), 'rt', encoding='utf-8')]
    return [r for r in rows if not r.get('issues') and r['action'] == 'ANSWER' and len(r['messages']) == 2
            and r['input']['spread_id'] in ('one', 'three', 'daily') and not r['input'].get('user_turns')
            and r['input'].get('question', '') not in HELD]


def main():
    g = B5.Gen(73201)
    r = g.rnd
    B5.deal = deal
    BANK, GENERAL = B5.BANK, B5.GENERAL
    qs = GENERAL + BANK['self'] + BANK['love_self']
    g.fill('three_answer', 240, lambda: {'spread_id': 'three', 'cards': deal(r, 'three'), 'question': r.choice(qs), 'user_turns': []}, 'ANSWER')
    g.fill('symbolic_three', 60, lambda: {'spread_id': 'three', 'cards': deal(r, 'three'), 'question': '', 'user_turns': []}, 'ANSWER')
    pool = reviewed_answers()
    one = [x for x in pool if len(x['input']['cards']) == 1]
    multi = [x for x in pool if len(x['input']['cards']) > 1]
    for src, n in ((one, 100), (multi, 100)):
        made = 0
        for x in random.Random(8).sample(src, len(src)):
            if made == n:
                break
            inp = {k: x['input'][k] for k in ('spread_id', 'cards')}
            if g.add('compress', dict(inp, question='', user_turns=[], mode='compress', text=x['response']), 'COMPRESS'):
                made += 1
    for c in g.cases:   # 反面：比例与类型针对盲评的毛病
        kind = 'compress' if c['task'] == 'compress' else 'three' if c['input'].get('question') else 'three_noq'
        c['want_rejected'] = r.choice(ERR8[kind]) if r.random() < REJ_RATE else None
    with open(os.path.join(HERE, 'cases8.jsonl'), 'w', encoding='utf-8') as f:
        for c in g.cases:
            f.write(json.dumps(c, ensure_ascii=False) + '\n')
    bd = os.path.join(HERE, 'batches8')
    os.makedirs(bd, exist_ok=True)
    order = list(range(len(g.cases)))
    r.shuffle(order)
    per = 50
    for b in range(0, len(order), per):
        with open(os.path.join(bd, f'cases_{b // per + 1:03d}.jsonl'), 'w', encoding='utf-8') as f:
            for i in order[b:b + per]:
                f.write(json.dumps(g.cases[i], ensure_ascii=False) + '\n')
    print('样例', len(g.cases), dict(Counter(c['task'] for c in g.cases)))
    print('反面', dict(Counter(c['want_rejected'] for c in g.cases if c['want_rejected'])))
    print('含小牌', sum(any(x['card_id'] in MINORS for x in c['input']['cards']) for c in g.cases), '；批次', (len(order) + per - 1) // per, '；编号到', g.n - 1)


if __name__ == '__main__':
    main()
