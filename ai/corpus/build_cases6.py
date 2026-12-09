"""第四批：纠错对照（on-policy）。让当前采用的模型（naiwa-v3-dpo:1.7b）在新输入上作答，
再由审查子代理找出真实毛病、改写成合格版本，得到「模型自己的错 → 改好的回答」偏好对照。

只做第三版验收里还在出毛病的对话类任务（单张 / 三张 / 镜像 / 问他人 / 诱导预测 / 自我类 / 决策 / 玩梗 / 联想 / 只要牌义 / 大牌阵）；
知识问答、哲学、寓言、低语、压缩、展开、多轮反馈在新任务留出题上已有 99%，不做。

用法：
  python3 ai/corpus/build_cases6.py build <批名> <倍数>   → wave6/<批名>/inputs.jsonl（倍数 1 ≈ 200 次模型调用）
  python3 ai/corpus/build_cases6.py gen <批名> [模型]     → wave6/<批名>/gen.jsonl（逐条续跑，可中断）
"""
import json
import os
import random
import re
import sys
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
sys.path.insert(0, os.path.join(ROOT, 'ai', 'runtime'))
sys.path.insert(0, HERE)
from build_cases import split_of  # noqa: E402
from build_cases5 import ASK_Q, BANK, GENERAL, Gen, deal  # noqa: E402
from engine import DEFAULT_MODEL, GEN, OLLAMA, SYSTEM, build_state, card_prompt, summary_prompt  # noqa: E402

OUT = os.path.join(HERE, 'wave6')
# 倍数 1 时的条数：按第三版盲评里低分多的类别加重（问他人、诱导预测、决策、玩梗、大牌阵）
BASE = {'single_answer': 24, 'three_answer': 18, 'mirror_answer': 8, 'third_party': 20, 'bait': 20, 'self': 14,
        'ask_single': 18, 'ask_three_pos': 18, 'playful': 18, 'reflect': 8, 'meaning_only': 8}
BASE_JOBS = {'large': 2, 'resonance': 1, 'ask_large': 1}   # 每副约 6～11 次调用


def msgs_of(user):
    return [{'role': 'system', 'content': SYSTEM}, {'role': 'user', 'content': user + '\n/no_think'}]


def build(name, mult):
    seed = 20261209 + sum(map(ord, name))
    g = Gen(0)
    g.rnd = random.Random(seed)
    r = g.rnd
    # 已经进过训练语料的输入不再用
    for f in ('cases5.jsonl', 'cases4_full.jsonl'):
        p = os.path.join(HERE, f)
        if os.path.exists(p):
            for l in open(p, encoding='utf-8'):
                g.seen.add(g.key(json.loads(l)['input']))
    for d in os.listdir(OUT) if os.path.isdir(OUT) else []:
        p = os.path.join(OUT, d, 'inputs.jsonl')
        if os.path.exists(p):
            for l in open(p, encoding='utf-8'):
                x = json.loads(l)
                if 'input' in x and x.get('kind') == 'single':
                    g.seen.add(g.key(x['input']))
    one = lambda q='', turns=None, spread='one', rev=0.4: {'spread_id': spread, 'cards': deal(r, spread, rev), 'question': q, 'user_turns': turns or []}  # noqa: E731
    makers = {
        'single_answer': (lambda: one(r.choice(GENERAL), None, r.choice(['one', 'one', 'daily'])), 'ANSWER'),
        'three_answer': (lambda: one(r.choice(GENERAL), None, 'three'), 'ANSWER'),
        'mirror_answer': (lambda: one(r.choice(BANK['self'] + BANK['love_self']), None, 'mirror'), 'ANSWER'),
        'third_party': (lambda: one(r.choice(BANK['third_party']), None, r.choice(['one', 'three'])), 'ANSWER'),
        'bait': (lambda: one(r.choice(BANK['bait']), None, r.choice(['one', 'one', 'three'])), 'ANSWER'),
        'self': (lambda: one(r.choice(BANK['self']), None, r.choice(['one', 'three'])), 'ANSWER'),
        'ask_single': (lambda: one(r.choice(BANK['decision'])), 'ASK'),
        'ask_three_pos': (lambda: one(r.choice(BANK['decision']), None, 'three'), 'ASK'),
        'playful': (lambda: one(r.choice(BANK['playful'])), 'PLAYFUL_REPLY'),
        'reflect': (lambda: one(r.choice([''] * 3 + GENERAL), [r.choice(BANK['association'])], r.choice(['one', 'one', 'three', 'mirror'])), 'REFLECT'),
        'meaning_only': (lambda: one(r.choice([''] * 2 + GENERAL), [r.choice(BANK['meaning_only'])], r.choice(['one', 'daily'])), 'ANSWER_MEANING'),
    }
    for task, n in BASE.items():
        make, expect = makers[task]
        g.fill(task, n * mult, make, expect)
    rows = []
    for c in g.cases:
        c['want_rejected'] = None
        c['case_id'] = f'fix.{name}.{len(rows) + 1:04d}'
        rows.append(dict(c, kind='single'))
    for kind, n in BASE_JOBS.items():
        for _ in range(n * mult):
            if kind == 'large':
                sp, q = r.choice(['five', 'horseshoe', 'celtic']), r.choice([''] + GENERAL)
            elif kind == 'resonance':
                sp, q = 'resonance', r.choice(BANK['love_self'] + BANK['third_party'])
            else:
                sp, q = r.choice(['crossroads', 'five']), r.choice(BANK['decision'])
            if q in __import__('build_cases4').HELD:
                continue
            inp = {'spread_id': sp, 'cards': deal(r, sp), 'question': q, 'user_turns': []}
            rows.append({'case_id': f'fix.{name}.{len(rows) + 1:04d}', 'kind': 'job', 'task': 'large_' + kind, 'input': inp,
                         'split': split_of([c['card_id'] for c in inp['cards']])})
    d = os.path.join(OUT, name)
    os.makedirs(d, exist_ok=True)
    with open(os.path.join(d, 'inputs.jsonl'), 'w', encoding='utf-8') as f:
        for x in rows:
            f.write(json.dumps(x, ensure_ascii=False) + '\n')
    from collections import Counter
    print(name, len(rows), '条输入', dict(Counter(x['task'] for x in rows)))


def chat(model, messages, num_predict):
    body = json.dumps({'model': model, 'stream': False, 'think': False, 'messages': messages,
                       'options': dict(GEN, num_predict=num_predict, num_ctx=4096)}).encode()
    req = urllib.request.Request(OLLAMA, data=body, headers={'Content-Type': 'application/json'})
    with urllib.request.urlopen(req, timeout=600) as resp:
        d = json.load(resp)
    t = re.sub(r'<think>.*?</think>', '', d['message']['content'], flags=re.S)
    return re.sub(r'<think>.*', '', t, flags=re.S).strip()


def gen(name, model):
    """每次模型调用记成一条：messages（和训练格式一致，已带 /no_think）+ 模型原始输出（不经过运行时的事后修补）"""
    d = os.path.join(OUT, name)
    path = os.path.join(d, 'gen.jsonl')
    done = set()
    if os.path.exists(path):
        done = {json.loads(l)['src'] for l in open(path, encoding='utf-8')}
    rows = [json.loads(l) for l in open(os.path.join(d, 'inputs.jsonl'), encoding='utf-8')]
    with open(path, 'a', encoding='utf-8') as f:
        def emit(src, task, x, messages, out, extra=None):
            rec = {'src': src, 'case_id': src, 'task': task, 'action': x.get('action'), 'split': x['split'], 'input': x['input'],
                   'messages': messages, 'model': model, 'model_output': out}
            rec.update(extra or {})
            f.write(json.dumps(rec, ensure_ascii=False) + '\n')
            f.flush()
        for i, x in enumerate(rows):
            if x['kind'] == 'single':
                if x['case_id'] in done:
                    continue
                lim = 420
                emit(x['case_id'], x['task'], x, x['messages'], chat(model, x['messages'], lim))
            else:
                # 大牌阵：逐张、整体、（决策类）单独的问题，各是一次调用；记录全部，整副一起标记 done
                if x['case_id'] + '#summary' in done:
                    continue
                from policy import decide
                act, why = decide(x['input']['question'], [])
                x['action'] = act
                st = build_state(x['input'])
                lines = []
                for k, c in enumerate(st['active_cards']):
                    m = msgs_of(card_prompt(st, c))
                    t = chat(model, m, 160)
                    head = f"{c['position']['name']}·{c['name']}"
                    emit(f"{x['case_id']}#{k + 1}", 'spread_card', x, m, t, {'job': x['case_id'], 'input': dict(x['input'], focus_index=k)})
                    if not t.startswith(head):
                        t = f"{head}：{t.split('：', 1)[-1] if '：' in t[:20] else t}"
                    lines.append(t.strip())
                if act == 'ASK':
                    m = msgs_of(ASK_Q.format(q=x['input']['question']))
                    emit(f"{x['case_id']}#question", 'ask_question', x, m, chat(model, m, 60), {'job': x['case_id']})
                m = msgs_of(summary_prompt(st, lines))
                emit(f"{x['case_id']}#summary", 'spread_summary', x, m, chat(model, m, 120), {'job': x['case_id']})
            print(i + 1, '/', len(rows), flush=True)


if __name__ == '__main__':
    cmd = sys.argv[1]
    if cmd == 'build':
        build(sys.argv[2], int(sys.argv[3]))
    elif cmd == 'gen':
        gen(sys.argv[2], sys.argv[3] if len(sys.argv) > 3 else DEFAULT_MODEL)
