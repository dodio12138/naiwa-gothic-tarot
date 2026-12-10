"""小牌画面标注：自检并合并（标注说明见 MINOR_ANNOT_BRIEF.md）

用法：
  python3 ai/knowledge_base/merge_minor_annot.py          只自检，打印问题
  python3 ai/knowledge_base/merge_minor_annot.py --write  自检通过后写入：
      data/visual_symbols.json                    追加 / 更新 56 张小牌的 artwork
      ai/knowledge_base/imagery_compare_minor.json 56 张小牌的传统意象对照
输入：ai/knowledge_base/minor_annot/*.jsonl（同一张牌出现多次时，按文件名排序后最后一次为准，方便用审查后的版本覆盖）
"""
import glob
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
KINDS = {'wands': 'wand', 'cups': 'cup', 'swords': 'sword', 'pentacles': 'pentacle'}
STATUS = {'present', 'altered', 'absent'}
BASIS = {'waite_text', 'smith_image'}


def load():
    rows = {}
    for f in sorted(glob.glob(os.path.join(HERE, 'minor_annot', '*.jsonl'))):
        for line in open(f, encoding='utf-8'):
            if line.strip():
                r = json.loads(line)
                rows[r['card_id']] = r
    # 改动意象「我们画面的说法」（minor_annot/ours/，2026-12-10 决定：提示词里改动的意象用我们画面的说法）
    for f in sorted(glob.glob(os.path.join(HERE, 'minor_annot', 'ours', 'out_*.jsonl'))):
        for line in open(f, encoding='utf-8'):
            if line.strip():
                o = json.loads(line)
                cid, rws = o['key'].split('#', 1)
                for t in rows[cid]['compare']['traditional']:
                    if t['rws'] == rws:
                        t['zh_ours'] = o['zh_ours']
    return rows


def check(cid, r):
    errs, warns = [], []
    a, c = r.get('artwork') or {}, r.get('compare') or {}
    suit, rank = cid.split('_')
    rank = int(rank)
    if a.get('card_id') != cid or a.get('artwork_id') != f'naiwa.classic.{cid}':
        errs.append('artwork 的 card_id / artwork_id 不对')
    if a.get('image') != f'public/cards/art-full/{cid}.webp':
        errs.append('image 路径不对')
    for k in ('visual_description', 'lighting'):
        if not (a.get(k) or {}).get('zh') or not (a.get(k) or {}).get('en'):
            errs.append(f'{k} 缺 zh / en')
    so = a.get('suit_objects') or {}
    if so.get('kind') != KINDS[suit]:
        errs.append(f'suit_objects.kind 应为 {KINDS[suit]}')
    if rank <= 10 and so.get('count') != rank:
        warns.append(f'花色物件数 {so.get("count")} ≠ 牌号 {rank}：{so.get("detail", "")[:60]}')
    syms = a.get('visual_symbols') or []
    ids = [s.get('id') for s in syms]
    if len(ids) != len(set(ids)):
        errs.append('visual_symbols 有重复 id')
    for s in syms:
        if not s.get('zh') or not s.get('en') or not s.get('region'):
            errs.append(f'符号 {s.get("id")} 缺字段')
    trad = c.get('traditional') or []
    rws_keys = [t.get('rws') for t in trad]
    if len(rws_keys) != len(set(rws_keys)):
        errs.append('traditional 有重复 rws 键')
    for t in trad:
        if t.get('status') not in STATUS:
            errs.append(f'{t.get("rws")} status 不对')
        if t.get('basis') not in BASIS:
            errs.append(f'{t.get("rws")} basis 不对')
        if t.get('status') == 'absent':
            if t.get('symbol_ref'):
                errs.append(f'{t["rws"]} 是 absent 却有 symbol_ref')
        elif t.get('symbol_ref') and t['symbol_ref'] not in ids:
            errs.append(f'{t["rws"]} 的 symbol_ref {t["symbol_ref"]} 不在 visual_symbols 里')
        if t.get('status') == 'altered' and not t.get('note'):
            warns.append(f'{t["rws"]} 是 altered 但没写 note')
        if t.get('status') == 'altered' and not t.get('zh_ours'):
            errs.append(f'{t["rws"]} 是 altered 但没有 zh_ours（我们画面的说法）')
    for s in syms:
        if s.get('rws_ref') and s['rws_ref'] not in rws_keys:
            errs.append(f'符号 {s["id"]} 的 rws_ref {s["rws_ref"]} 不在 traditional 里')
    absent = sorted(t['rws'] for t in trad if t.get('status') == 'absent')
    if sorted(a.get('rws_absent') or []) != absent:
        errs.append(f'rws_absent 和 traditional 里的 absent 不一致')
    for k in ('style_removed', 'naiwa_kept'):
        for x in c.get(k) or []:
            if not x.get('id') or not x.get('zh'):
                errs.append(f'{k} 有条目缺 id / zh')
    if not trad:
        errs.append('traditional 为空')
    return errs, warns


def main():
    rows = load()
    minor = [c['id'] for c in json.load(open(os.path.join(ROOT, 'data/cards.json'), encoding='utf-8'))['cards'] if c.get('arcana') == 'minor']
    missing = [m for m in minor if m not in rows]
    n_err = 0
    for cid in minor:
        if cid not in rows:
            continue
        errs, warns = check(cid, rows[cid])
        n_err += len(errs)
        for e in errs:
            print(f'✗ {cid} {e}')
        for w in warns:
            print(f'· {cid} {w}')
    print(f'已标 {len(rows)} / 56 张，缺 {len(missing)} 张，错误 {n_err} 处')
    if missing:
        print('缺：', ' '.join(missing))
    if '--write' not in sys.argv:
        return
    if n_err or missing:
        sys.exit('有错误或缺牌，不写入')
    vs_path = os.path.join(ROOT, 'data/visual_symbols.json')
    vs = json.load(open(vs_path, encoding='utf-8'))
    keep = [x for x in vs['artworks'] if x['card_id'] not in rows]
    vs['artworks'] = keep + [rows[cid]['artwork'] for cid in minor]
    vs['$comment'] = ('78 张牌实际画面的可见符号标注（奶蛙传统故事牌组 v1）。只记录画面中真实可见的元素；'
                      '小牌另有 suit_objects（花色物件的数量与摆放）。review_status 为 draft，待人工核对。')
    with open(vs_path, 'w', encoding='utf-8') as f:
        f.write(json.dumps(vs, ensure_ascii=False, indent=2) + '\n')
    cmp_path = os.path.join(HERE, 'imagery_compare_minor.json')
    out = {
        '$comment': ('56 张小牌：韦特传统意象与我们实际牌面的对照（子代理看图标注、独立审查，待人工核对）。'
                     'traditional.status：present 一致 / altered 有改动（zh_ours 是照我们画面写的说法，提示词里用它）/ absent 画面没有；basis：waite_text 出自韦特 1911 原文，'
                     'smith_image 为原文没写的 Smith 原画通行意象。style_removed：哥特与风格化夜晚元素，不进入 AI 数据。'
                     'naiwa_kept：传统没有、我们多出的其它元素，按大牌的决定（2026-11-27）作为奶蛙版特有象征保留，与传统意象分开。'
                     '标注说明见 MINOR_ANNOT_BRIEF.md。'),
        'cards': {cid: rows[cid]['compare'] for cid in minor},
    }
    with open(cmp_path, 'w', encoding='utf-8') as f:
        f.write(json.dumps(out, ensure_ascii=False, indent=2) + '\n')
    print('已写入', os.path.relpath(vs_path, ROOT), '和', os.path.relpath(cmp_path, ROOT))


if __name__ == '__main__':
    main()
