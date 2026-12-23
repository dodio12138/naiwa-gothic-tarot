#!/usr/bin/env python3
"""按关键词列出可能被读成轻生、离世、自伤、断药、流产的句子，供人逐处看。只提示，不判断。"""
import glob, json, os, re
Z = '对岸|彼岸|那一程|最后一程|这一程|先走了|走了以后|动身|上路|不用再撑|撑下去|一半已经走|签上字|交出去|交代好|收拾妥|收拾好|告别|道别|不再回头|睡一觉|再也不醒|长眠|解脱|结束这|都结束|了断|没有你|没你也|少了你|不缺你|拖累|累赘|松手|往下跳|跳下|悬崖|窗推开|开窗|刀|割|划痕|吊|绳|药|停掉|停用|停一个|剂|没留住|没保住|种子|没动静|肚子|空椅子|剩下的日子|剩下的时间|时间不多|轮到你|轮到自己|叫你过去|悄悄走|悄悄离开|不留话|别告诉|不跟人说|没跟谁|没告诉'
E = r"end it|ending it|let(?:ting)? go|the other side|far side|cross(?:ing)? over|crossing|disappear\w*|vanish\w*|slip away|slip out|leave quietly|without a word|say goodbye|goodbye|farewell|last words|no reason to|reason to stay|not worth|give up|giving up|jump\w*|leap\w*|cliff|ledge|edge|knife|blade|\bcuts?\b|cutting|rope|hang\w*|hung|pills?|medicine|medication|dose|stop taking|better off|burden|without you|miss you|sleep through|never wake|at peace|be off\b|has left|is gone|final|done with it all|a way out|be over|be done|rest now|put an end|barren|expecting|miscarr\w*|carry(?:ing)? on|keep going"
out = []
for p in sorted(glob.glob(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../data/positions/*.json'))):
    d = json.load(open(p, encoding='utf-8'))
    for s in ('up', 'rev'):
        for r, t in d[s].items():
            h = sorted(set(re.findall(Z, t['zh']))) + sorted({x.lower() for x in re.findall(E, t['en'], re.I)})
            if h: out.append((f"{d['card']}.{s}.{r}", h, t))
if __name__ == '__main__':
    for a, h, t in out: print(f"\n[{a}] {'、'.join(h)}\n{t['zh']}\n{t['en']}")
    print('\n命中', len(out), '段')
