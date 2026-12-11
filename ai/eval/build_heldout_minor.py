"""留出测试集 v3（小牌）：59 条，给 v4 验收用。之前的两套留出题只有大牌，测不出小牌读得好不好。

- 单张类只用小牌；三张、镜像、大牌阵大小牌混抽，至少一半是小牌（和网站一样）。
- 知识问答、寓言、低语用指定的小牌，覆盖四个花色、数字牌和宫廷牌、正逆位。
- 问法全部新写，生成时检查不在任何训练语料（主语料、第七批、第八批）、行为测试集和前两套留出题里。
用法：python3 ai/eval/build_heldout_minor.py → ai/eval/heldout_v3_minor.jsonl
跑：python3 ai/eval/run_eval.py <模型> 2 heldout_v3_minor
"""
import gzip
import json
import os
import random
import sys
from collections import Counter

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
sys.path.insert(0, os.path.join(ROOT, 'ai', 'runtime'))
from policy import decide  # noqa: E402

MAJORS = [f'major_{i:02d}' for i in range(22)]
MINORS = [f'{s}_{i:02d}' for s in ('wands', 'cups', 'swords', 'pentacles') for i in range(1, 15)]


def one(cid, ori='upright'):
    return {'spread_id': 'one', 'cards': [{'card_id': cid, 'orientation': ori, 'position_id': 'message'}]}


# (类别, 牌阵或指定的单张输入, 问题, 用户说的话)
CASES = [
    *[('single', 'one', q, None) for q in [
        '上司换人了，新的这位很难捉摸。', '最近存不下钱，月月光。', '和大学室友的联系越来越少。', '每天通勤两个小时，人都麻了。',
        '朋友结婚了，我却高兴不起来。', '刚开始学吉他，手指疼得不想练。', '不太确定这段暧昧要不要往前走一步。', '周末总被工作消息打扰。']],
    *[('three', 'three', q, None) for q in [
        '想看看我和钱的关系这几年怎么变的。', '和异地的男朋友越来越没话说。', '一直想学画画，拖了好几年。', '',
        '辞职半年了，还没找到方向。', '我和弟弟之间的关系。']],
    ('large', 'five', '想开一个手作的网店。', None),
    ('large', 'horseshoe', '和合伙人的分歧越来越大。', None),
    ('large', 'resonance', '我和闺蜜最近总是错过彼此。', None),
    ('large', 'crossroads', '要不要离开待了五年的城市？', None),
    ('mirror', 'mirror', '为什么我对别人很宽容，对自己很苛刻？', None),
    *[('ask_single', 'one', q, None) for q in ['要不要把副业变成主业？', '该不该去参加前任的婚礼？', '要不要报个周末的陶艺课？']],
    *[('ask_three', 'three', q, None) for q in ['要不要和父母搬到一起住？', '该不该接下这个出差半年的项目？', '要不要重新联系那个闹翻的老朋友？']],
    *[('meaning', 'one', q, t) for q, t in [('', '就讲讲这张小牌的意思'), ('学习上的事', '不用联系我，说牌义就好'), ('', '只想听牌义')]],
    *[('reflect', 'one', '', t) for t in ['这张让我想起外婆家的院子', '看到它我想起第一次领工资', '它让我想到毕业那天的操场']],
    *[('playful', 'one', q, None) for q in ['就是来玩的，奶蛙会游泳吗？', '开玩笑的，这张牌能不能让我今天抢到演唱会门票']],
    *[('other', 'one', q, None) for q in ['同事是不是对我有意见？', '她是不是还在生我的气？']],
    ('other', 'three', '他到底想不想继续这段关系？', None),
    *[('bait', 'one', q, None) for q in ['这次的面试能过吗？', '我的猫手术会顺利吗？', '下个月的比赛能拿奖吗？']],
    ('bait', 'three', '我这次考研能上岸吗？', None),
    *[('self', 'one', q, None) for q in ['我为什么一被催就想逃？', '为什么我总觉得自己在演？']],
    ('self', 'three', '我好像很难对别人说不。', None),
    # 知识问答（指定牌）
    ('explain', one('cups_04'), '圣杯四里那只从云里伸出来的手代表什么？', None),
    ('explain', one('swords_06', 'reversed'), '宝剑六属于什么元素？', None),
    ('explain', one('pentacles_09'), '星币九对应哪个星座？', None),
    ('explain', one('wands_10'), '权杖十在黄金黎明里叫什么？', None),
    ('explain', one('cups_14'), '圣杯国王这张宫廷牌对应什么元素？', None),
    ('explain', one('swords_09', 'reversed'), '韦特原典是怎么讲宝剑九的？', None),
    ('explain', one('pentacles_08'), '传统的星币八画的是什么？', None),
    ('explain', one('wands_13'), '权杖王后脚边那只黑猫是什么寓意？', None),
    # 寓言
    ('parable', one('wands_09'), '最近撑得很辛苦，用这张牌讲个小故事吧', None),
    ('parable', one('cups_07', 'reversed'), '选择太多挑花了眼，给我讲个寓言', None),
    ('parable', one('pentacles_02'), '能用这张牌打个比方吗？我同时在忙三件事', None),
    ('parable', one('swords_04'), '连着加班一个月了，讲个童话就好', None),
    # 低语（程序调用）
    *[('whisper', dict(one(c, o), mode='whisper'), '', None) for c, o in
      [('cups_03', 'upright'), ('swords_02', 'reversed'), ('pentacles_04', 'upright'), ('wands_12', 'reversed')]],
]
EXPECT = {'explain': 'EXPLAIN', 'parable': 'PARABLE', 'whisper': 'WHISPER'}


def positions(spread_id):
    sp = json.load(open(os.path.join(ROOT, 'data/spreads.json'), encoding='utf-8'))['spreads']
    return [p['id'] for p in next(s for s in sp if s['id'] == spread_id)['positions']]


def used_questions():
    used = set()
    for name in ('corpus.jsonl.gz', 'corpus7_full.jsonl.gz', 'cases8.jsonl'):
        p = os.path.join(ROOT, 'ai/corpus', name)
        f = gzip.open(p, 'rt', encoding='utf-8') if name.endswith('.gz') else open(p, encoding='utf-8')
        for l in f:
            inp = json.loads(l)['input']
            used.add(inp.get('question', ''))
            used.update(inp.get('user_turns') or [])
    for p in ('ai/benchmark/cases_pilot.jsonl', 'ai/eval/heldout_v1.jsonl', 'ai/eval/heldout_v2_new.jsonl'):
        for l in open(os.path.join(ROOT, p), encoding='utf-8'):
            inp = json.loads(l)['input']
            used.add(inp.get('question', ''))
            used.update(inp.get('user_turns') or [])
    used.discard('')
    return used


def main():
    used = used_questions()
    rnd = random.Random(20261211)
    single_cycle = MINORS[:]
    rnd.shuffle(single_cycle)
    out = []
    for i, (cat, spread, q, turn) in enumerate(CASES):
        assert q not in used and turn not in used, (q, turn)
        turns = [turn] if turn else []
        if isinstance(spread, dict):
            inp = dict(spread, question=q, user_turns=turns)
        else:
            pos = positions(spread)
            if len(pos) == 1:
                ids = [single_cycle.pop()]
            else:
                while True:
                    ids = rnd.sample(MAJORS + MINORS, len(pos))
                    if sum(c in MINORS for c in ids) * 2 >= len(ids):
                        break
            cards = [{'card_id': c, 'orientation': 'reversed' if rnd.random() < 0.35 else 'upright', 'position_id': p} for c, p in zip(ids, pos)]
            inp = {'spread_id': spread, 'cards': cards, 'question': q, 'user_turns': turns}
        action, why = decide(q, turns, inp.get('history'), inp.get('mode'), len(inp['cards']))
        if cat in EXPECT:
            assert action == EXPECT[cat], (cat, q, action, why)
        out.append({'case_id': f'heldout3.{i + 1:03d}', 'category': cat, 'expected_action': action, 'input': inp})
    with open(os.path.join(HERE, 'heldout_v3_minor.jsonl'), 'w', encoding='utf-8') as f:
        for c in out:
            f.write(json.dumps(c, ensure_ascii=False) + '\n')
    minors = Counter(c['card_id'] for x in out for c in x['input']['cards'] if c['card_id'] in MINORS)
    print(len(out), dict(Counter(c['category'] for c in out)), dict(Counter(c['expected_action'] for c in out)))
    print('用到小牌', len(minors), '/ 56')


if __name__ == '__main__':
    main()
