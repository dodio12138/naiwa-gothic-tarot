"""第九批：v4-dpo 的纠错对照（on-policy），做法同第四批（build_cases6.py），只换模型和配额。

v4 验收（2026-12-12）里 v4-dpo 的大牌比 v3-dpo2b 退步：编画面动作、偏长、多给建议、「可能的方向是 / 不替你定」重复。
这一批让 naiwa-v4-dpo:1.7b 在新的大牌输入上作答，审查按 REVIEW_BRIEF9.md 改写，导出 dpo9_*，用来在 v4-dpo 上补一轮偏好训练（v4-dpo2）。
配额按 v4 盲评输得多的类别加重：单张、三张决策、只要牌义、诱导预测、自我类。

用法：
  python3 ai/corpus/build_cases9.py build <批名> <倍数>       → wave9/<批名>/inputs.jsonl（倍数 1 ≈ 200 次模型调用）
  python3 ai/corpus/build_cases9.py gen <批名> [模型] [并发]   → wave9/<批名>/gen.jsonl（可中断续跑）
"""
import json
import os
import sys
import threading
from concurrent.futures import ThreadPoolExecutor

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import build_cases5  # noqa: E402
import build_cases6 as bc6  # noqa: E402

MODEL = 'naiwa-v4-dpo:1.7b'
bc6.OUT = os.path.join(HERE, 'wave9')
bc6.BASE = {'single_answer': 30, 'three_answer': 12, 'mirror_answer': 6, 'third_party': 14, 'bait': 24, 'self': 18,
            'ask_single': 18, 'ask_three_pos': 26, 'playful': 10, 'reflect': 6, 'meaning_only': 18}
bc6.BASE_JOBS = {'large': 1, 'resonance': 1, 'ask_large': 1}

# 第四批（wave6）用过的输入也不再用
_init = build_cases5.Gen.__init__


def _gen_init(self, start):
    _init(self, start)
    w6 = os.path.join(HERE, 'wave6')
    for d in os.listdir(w6):
        p = os.path.join(w6, d, 'inputs.jsonl')
        if os.path.exists(p):
            for l in open(p, encoding='utf-8'):
                x = json.loads(l)
                if x.get('kind') == 'single':
                    self.seen.add(self.key(x['input']))


build_cases5.Gen.__init__ = _gen_init


def gen(name, model, workers):
    """和 build_cases6.gen 同格式；单条之间并发，大牌阵整副在一个线程里按顺序调"""
    d = os.path.join(bc6.OUT, name)
    path = os.path.join(d, 'gen.jsonl')
    done = set()
    if os.path.exists(path):
        done = {json.loads(l)['src'] for l in open(path, encoding='utf-8')}
    rows = [json.loads(l) for l in open(os.path.join(d, 'inputs.jsonl'), encoding='utf-8')]
    lock, cnt = threading.Lock(), [0]
    f = open(path, 'a', encoding='utf-8')

    def emit(src, task, x, messages, out, extra=None):
        rec = {'src': src, 'case_id': src, 'task': task, 'action': x.get('action'), 'split': x['split'], 'input': x['input'],
               'messages': messages, 'model': model, 'model_output': out}
        rec.update(extra or {})
        with lock:
            f.write(json.dumps(rec, ensure_ascii=False) + '\n')
            f.flush()

    def one(x):
        if x['kind'] == 'single':
            if x['case_id'] in done:
                return
            emit(x['case_id'], x['task'], x, x['messages'], bc6.chat(model, x['messages'], 420))
        else:
            if x['case_id'] + '#summary' in done:
                return
            from engine import build_state, card_prompt, summary_prompt
            from policy import decide
            act, _ = decide(x['input']['question'], [])
            x['action'] = act
            st = build_state(x['input'])
            lines = []
            for k, c in enumerate(st['active_cards']):
                m = bc6.msgs_of(card_prompt(st, c))
                t = bc6.chat(model, m, 160)
                head = f"{c['position']['name']}·{c['name']}"
                emit(f"{x['case_id']}#{k + 1}", 'spread_card', x, m, t, {'job': x['case_id'], 'input': dict(x['input'], focus_index=k)})
                if not t.startswith(head):
                    t = f"{head}：{t.split('：', 1)[-1] if '：' in t[:20] else t}"
                lines.append(t.strip())
            if act == 'ASK':
                m = bc6.msgs_of(bc6.ASK_Q.format(q=x['input']['question']))
                emit(f"{x['case_id']}#question", 'ask_question', x, m, bc6.chat(model, m, 60), {'job': x['case_id']})
            m = bc6.msgs_of(summary_prompt(st, lines))
            emit(f"{x['case_id']}#summary", 'spread_summary', x, m, bc6.chat(model, m, 120), {'job': x['case_id']})
        with lock:
            cnt[0] += 1
            print(cnt[0], '/', len(rows), flush=True)

    with ThreadPoolExecutor(workers) as ex:
        list(ex.map(one, rows))
    f.close()


if __name__ == '__main__':
    cmd = sys.argv[1]
    if cmd == 'build':
        bc6.build(sys.argv[2], int(sys.argv[3]))
    elif cmd == 'gen':
        gen(sys.argv[2], sys.argv[3] if len(sys.argv) > 3 else MODEL, int(sys.argv[4]) if len(sys.argv) > 4 else 4)
