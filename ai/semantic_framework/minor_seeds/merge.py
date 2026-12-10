"""小牌低语种子：写手输出 out_<花色>.jsonl + 审查改动 review_<花色>.jsonl → ai/semantic_framework/seeds_minor.json

审查改动每行：{"seed_id", "problem", "replace": {完整的种子}} 或 {"seed_id", "problem", "drop": true}
合并后全部标为 reviewed（写手写 + 独立审查过）。
用法：python3 ai/semantic_framework/minor_seeds/merge.py
"""
import json
import os

HERE = os.path.dirname(os.path.abspath(__file__))
SUITS = ('wands', 'cups', 'swords', 'pentacles')


def load(p):
    return [json.loads(l) for l in open(p, encoding='utf-8') if l.strip()] if os.path.exists(p) else []


def main():
    seeds, changed, dropped = [], 0, 0
    for s in SUITS:
        rows = {r['seed_id']: r for r in load(os.path.join(HERE, f'out_{s}.jsonl'))}
        for fix in load(os.path.join(HERE, f'review_{s}.jsonl')):
            if fix.get('drop'):
                rows.pop(fix['seed_id'], None)
                dropped += 1
            elif fix.get('replace'):
                rows[fix['seed_id']] = fix['replace']
                changed += 1
        for fix in load(os.path.join(HERE, 'review_extra.jsonl')):   # 跨花色的第二轮修改（去掉重复的句式）
            if fix['seed_id'] in rows and fix.get('replace'):
                rows[fix['seed_id']] = fix['replace']
                changed += 1
        for r in rows.values():
            r['review_status'] = 'reviewed'
            seeds.append(r)
    seeds.sort(key=lambda r: r['seed_id'])
    out = {'$comment': '小牌低语种子（2026-12-10）：每张 3 条，子代理按 minor_seeds/BRIEF.md 写、独立审查。小牌没有命题层，proposition_ref 为 none。运行时作为「可选的低语」。',
           'seeds': seeds}
    with open(os.path.join(HERE, '..', 'seeds_minor.json'), 'w', encoding='utf-8') as f:
        json.dump(out, f, ensure_ascii=False, indent=1)
        f.write('\n')
    print(f'种子 {len(seeds)} 条，审查替换 {changed}、删除 {dropped}')


if __name__ == '__main__':
    main()
