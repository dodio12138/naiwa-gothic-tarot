// 知识星座（设计稿 docs/design-cosmos.md 第 7、8.3 节，V3）
//   以一个节点为中心，外圈是它的一阶邻居；点外圈节点就把它移到中心（重新定心），保留来路可以返回。
//   节点：78 张牌、七曜 / 十二星座 / 四元素、22 张大牌各自的五个知识节点（神话 / 心理 / 哲学 / 规律 / 符号）、
//         原创主题、数字与宫廷等级。
//   边的类别：传统对应（黄金黎明）· 结构（顺序、数字、等级）· 对照 · 主题 · 原创类比 · 牌面意象。
//   传统对应、大牌顺序、知识节点都从 cards.json / archetypes.json 推出；主题、对照、数字名称在 data/graph.json。
//   由 cosmos.js 以 makeGraph(ctx) 创建（ctx 带上天体仪的对应表和共用的小工具，避免循环引用）。
import { gsap } from 'gsap';
import GRAPH from '../data/graph.json';

const CATS = ['traditional', 'structure', 'contrast', 'theme', 'analogy', 'image'];
const DOMAINS = ['mythos', 'psyche', 'logos', 'genesis', 'symbol'];
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];

const TXT = {
  zh: {
    search: '搜索牌、星座、行星、主题……', back: '返回', start: '起点', noResult: '没有找到',
    cats: { traditional: '传统对应', structure: '结构', contrast: '对照', theme: '主题', analogy: '原创类比', image: '牌面意象' },
    catNote: {
      traditional: '黄金黎明体系的象征对应，不是天文观测。',
      structure: '牌组本身的顺序、数字与宫廷等级。',
      contrast: '两张牌放在一起看的语义对照，奶蛙原创，尚未审定。',
      theme: '奶蛙原创的主题，把有共同母题的牌串在一起，尚未审定。',
      analogy: '原创类比：借别的领域打比方，不是史实，也不是科学结论。',
      image: '牌面上的意象与道具。',
    },
    types: { major: '大阿卡纳', minor: '小阿卡纳', sign: '星座', planet: '古典七曜', element: '元素', concept: '知识节点', theme: '主题', number: '数字', rank: '宫廷等级' },
    domains: { mythos: '神话', psyche: '心理', logos: '哲学', genesis: '规律', symbol: '符号' },
    rels: 'TA 的关系', via: (a, r) => `从「${a}」经「${r}」来到这里`, filters: '关系类别',
    viewCard: '查看牌义', toTemple: '进入原型神殿', toAstro: '在天体仪中看', ofCard: '所属的牌', none: '筛选后没有可显示的关系。',
    note: '图谱把传统对应、原创类比和牌组结构放在一起，颜色区分关系的类别。点外圈的节点，把它移到中心。',
    drive: '核心动力', keys: '关键词', members: (n) => `${n} 张牌`,
    numberDesc: '小牌里数字相同的四张牌，常和同号的大牌放在一起看。', rankDesc: '四个花色里同一等级的宫廷牌。',
    sign: (s) => `${s}座`,
    r: {
      corr: '对应', corrBack: '对应的大牌', decanSign: '所在星座', decanOf: (n) => `第${'一二三'[n]}旬`,
      decanPlanet: '旬的主星', decanRuled: '主管的旬', ruler: '守护星', ruled: '守护的星座', el: '元素', elSigns: '星座',
      root: '元素之根', court: '宫廷牌', next: '下一张', prev: '上一张', num: '数字', numOf: '同数字的牌', rank: '等级', rankOf: '同等级的牌',
      ofCard: '所属的牌', theme: '主题', member: '成员', contrast: '对照', secondary: '对应（次要）',
    },
  },
  en: {
    search: 'Search cards, signs, planets, themes…', back: 'Back', start: 'Start', noResult: 'Nothing found',
    cats: { traditional: 'Tradition', structure: 'Structure', contrast: 'Contrast', theme: 'Theme', analogy: 'Analogy', image: 'Imagery' },
    catNote: {
      traditional: 'Symbolic correspondences of the Golden Dawn system — not astronomy.',
      structure: "The deck's own order, numbers and court ranks.",
      contrast: "Two cards read side by side — Naiwa's own pairing, not yet reviewed.",
      theme: "Naiwa's own themes linking cards that share a motif — not yet reviewed.",
      analogy: 'Original analogies borrowed from other fields — not history, not scientific claims.',
      image: 'Images and objects on the card.',
    },
    types: { major: 'Major Arcana', minor: 'Minor Arcana', sign: 'Sign', planet: 'Classical planet', element: 'Element', concept: 'Idea', theme: 'Theme', number: 'Number', rank: 'Court rank' },
    domains: { mythos: 'Myth', psyche: 'Psyche', logos: 'Philosophy', genesis: 'Patterns', symbol: 'Symbol' },
    rels: 'Connections', via: (a, r) => `From “${a}” · ${r}`, filters: 'Kinds of connection',
    viewCard: 'View card', toTemple: 'Enter the Temple', toAstro: 'View on the Astrolabe', ofCard: 'Belongs to', none: 'No connections match the filters.',
    note: 'The map sets traditional correspondences, original analogies and the structure of the deck side by side; colours mark the kind of connection. Tap an outer node to bring it to the centre.',
    drive: 'Core drive', keys: 'Keywords', members: (n) => `${n} cards`,
    numberDesc: 'The four minor cards sharing a number, often read alongside the major of the same number.', rankDesc: 'Court cards of the same rank across the four suits.',
    sign: (s) => s,
    r: {
      corr: 'Corresponds to', corrBack: 'Major card', decanSign: 'Sign', decanOf: (n) => `Decan ${n + 1}`,
      decanPlanet: 'Decan ruler', decanRuled: 'Rules decan', ruler: 'Ruler', ruled: 'Rules', el: 'Element', elSigns: 'Sign',
      root: 'Root of the element', court: 'Court card', next: 'Next', prev: 'Previous', num: 'Number', numOf: 'Same number', rank: 'Rank', rankOf: 'Same rank',
      ofCard: 'Belongs to', theme: 'Theme', member: 'Member', contrast: 'Contrast', secondary: 'Corresponds to (secondary)',
    },
  },
};

export function makeGraph(ctx) {
  const { RAW, BY_ID, ARCH, PLANETS, SIGNS, ELEMENTS, DECANS, en, L, esc, cardName, archName, nameOf, artSrc, UI, ICON, star4, SVG_DEFS, reduced } = ctx;
  const tg = (k) => TXT[en() ? 'en' : 'zh'][k];
  const rl = (k, ...a) => { const v = tg('r')[k]; return typeof v === 'function' ? v(...a) : v; };

  /* ════════ 建图 ════════ */
  const N = new Map();     // id → node
  const E = [];            // { a, b, cat, la(), lb(), note() }
  const ADJ = new Map();   // id → [edge index]
  const node = (n) => { N.set(n.id, n); ADJ.set(n.id, []); return n; };
  const edge = (a, b, cat, la, lb = la, note = null) => {
    const i = E.push({ a, b, cat, la, lb, note }) - 1;
    ADJ.get(a).push(i); ADJ.get(b).push(i);
  };

  for (const c of RAW) node({ id: c.id, type: 'card', card: c, name: () => cardName(c.id), sort: RAW.indexOf(c) });
  PLANETS.forEach((p, i) => node({ id: `planet:${p.key}`, type: 'planet', p, name: () => nameOf(p), sort: 100 + i }));
  SIGNS.forEach((s) => node({ id: `sign:${s.key}`, type: 'sign', s, name: () => tg('sign')(nameOf(s)), sort: 200 + s.i }));
  ELEMENTS.forEach((e, i) => node({ id: `element:${e.key}`, type: 'element', e, name: () => nameOf(e), sort: 300 + i }));
  for (let n = 1; n <= 10; n++) node({ id: `num:${n}`, type: 'number', n, name: () => L(GRAPH.numbers[n]), sort: 400 + n });
  for (let n = 11; n <= 14; n++) node({ id: `rank:${n}`, type: 'rank', n, name: () => L(GRAPH.ranks[n]), sort: 400 + n });
  GRAPH.themes.forEach((t, i) => node({ id: t.id, type: 'theme', t, name: () => L(t.name), sort: 500 + i }));

  const archText = (id, k) => () => L(ARCH[id]?.domains?.[k]?.text);
  // 大牌：传统对应（星座 / 行星 / 元素），说明取原型神殿的「天体」节点
  for (const s of SIGNS) edge(s.card, `sign:${s.key}`, 'traditional', () => rl('corr'), () => rl('corrBack'), archText(s.card, 'astral'));
  for (const p of PLANETS) edge(p.card, `planet:${p.key}`, 'traditional', () => rl('corr'), () => rl('corrBack'), archText(p.card, 'astral'));
  for (const e of ELEMENTS) edge(e.card, `element:${e.key}`, 'traditional', () => rl(e.secondary ? 'secondary' : 'corr'), () => rl('corrBack'), e.secondary ? null : archText(e.card, 'astral'));
  // 星座 → 守护星、元素
  for (const s of SIGNS) {
    edge(`sign:${s.key}`, `planet:${s.ruler}`, 'traditional', () => rl('ruler'), () => rl('ruled'));
    edge(`sign:${s.key}`, `element:${s.el}`, 'traditional', () => rl('el'), () => rl('elSigns'));
  }
  // 小牌 2～10：所在的旬（星座 + 主星）
  for (const d of DECANS) {
    const astro = () => L(BY_ID[d.card].astro);
    edge(d.card, `sign:${d.sign}`, 'traditional', () => rl('decanSign'), () => rl('decanOf', d.n), astro);
    edge(d.card, `planet:${d.planet}`, 'traditional', () => rl('decanPlanet'), () => rl('decanRuled'), astro);
  }
  // 王牌、宫廷牌 → 花色的元素
  for (const c of RAW.filter((x) => x.arcana === 'minor' && (x.rank === 1 || x.rank > 10))) {
    const e = ELEMENTS.find((x) => x.suit === c.suit);
    edge(c.id, `element:${e.key}`, 'traditional', () => rl('el'), () => rl(c.rank === 1 ? 'root' : 'court'));
  }
  // 结构：大牌顺序、数字、宫廷等级
  const majors = RAW.filter((c) => c.arcana === 'major');
  for (let i = 0; i + 1 < majors.length; i++) edge(majors[i].id, majors[i + 1].id, 'structure', () => rl('next'), () => rl('prev'));
  for (const c of RAW) {
    if (c.arcana === 'minor' && c.rank <= 10) edge(c.id, `num:${c.rank}`, 'structure', () => rl('num'), () => rl('numOf'));
    if (c.arcana === 'minor' && c.rank > 10) edge(c.id, `rank:${c.rank}`, 'structure', () => rl('rank'), () => rl('rankOf'));
  }
  for (let n = 1; n <= 10; n++) edge(majors[n].id, `num:${n}`, 'structure', () => rl('num'), () => rl('numOf'));
  // 知识节点：大牌五个（神话 / 心理 / 哲学 / 规律 / 符号），小牌两个（心理 / 符号）；
  // 天体与数字节点已由传统对应、结构边表示，不再重复
  for (const c of RAW) {
    const a = ARCH[c.id];
    if (!a) continue;
    for (const k of c.arcana === 'major' ? DOMAINS : ['psyche', 'symbol']) {
      const d = a.domains[k];
      const id = `concept:${c.id}:${k}`;
      node({ id, type: 'concept', domain: k, kind: d.kind, owner: c.id, d, name: () => L(d.title), sort: 600 + DOMAINS.indexOf(k) });
      edge(c.id, id, k === 'symbol' ? 'image' : 'analogy', () => tg('domains')[k], () => rl('ofCard'));
    }
  }
  // 编辑数据：主题、对照
  for (const t of GRAPH.themes) for (const m of t.members) edge(m, t.id, 'theme', () => rl('theme'), () => rl('member'));
  for (const c of GRAPH.contrasts) edge(c.a, c.b, 'contrast', () => rl('contrast'), () => rl('contrast'), () => L(c.text));

  /* ════════ 状态 ════════ */
  const st = { hist: [{ id: 'major_00', via: null }], off: new Set(), q: '' };
  const center = () => st.hist[st.hist.length - 1].id;
  let root = null;

  const neighbors = (id) => ADJ.get(id)
    .map((i) => { const e = E[i]; const other = e.a === id ? e.b : e.a; return { i, e, other: N.get(other), label: e.a === id ? e.la() : e.lb() }; })
    .filter((x) => !st.off.has(x.e.cat))
    .sort((x, y) => CATS.indexOf(x.e.cat) - CATS.indexOf(y.e.cat) || x.other.sort - y.other.sort);

  // 外圈用：同一个邻居有几条关系（如战车既是「上一张」又是「对照」）合成一个节点，标签连起来，颜色取排在前面的类别
  const ringOf = (id) => {
    const m = new Map();
    for (const x of neighbors(id)) {
      const y = m.get(x.other.id);
      if (y) y.label += ` · ${x.label}`; else m.set(x.other.id, { ...x });
    }
    return [...m.values()];
  };

  /* ════════ SVG ════════ */
  const f = (n) => n.toFixed(1);
  const RING = 300;
  const wrap = (s, n) => {   // 英文长名折成两行
    if (s.length <= n) return [s];
    const w = s.split(' '); let a = '';
    while (w.length && (a + ' ' + w[0]).trim().length <= n) a = (a + ' ' + w.shift()).trim();
    if (!a) return [s.slice(0, n), s.slice(n)];
    const b = w.join(' ');
    return [a, b.length > n + 4 ? `${b.slice(0, n + 2)}…` : b];
  };
  const label = (s, y, big = false) => {
    // 小屏字号放大（见 cosmos.css），每行能放的字更少
    const small = innerWidth < 760;
    const n = en() ? (big ? (small ? 16 : 22) : (small ? 11 : 16)) : (big ? 12 : small ? 6 : 8);
    const lines = en() ? wrap(s, n) : (s.length > n + 1 ? [s.slice(0, n), s.slice(n)] : [s]);
    return `<text class="gp-label ${big ? 'big' : ''}" y="${y}">${lines.map((t, i) => `<tspan x="0" dy="${i ? '1.2em' : 0}">${esc(t)}</tspan>`).join('')}</text>`;
  };
  // 节点的图形（不含标签）；big = 中心节点
  function glyph(n, big) {
    const r = big ? 64 : 34;
    if (n.type === 'card') {
      const w = big ? 128 : 54, h = w * 1.5;
      return { h: h / 2, svg: `<rect class="gp-cardbg" x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx="3"/>
        <image href="${artSrc(n.id)}" x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid slice"/>
        <image href="${UI('frame-sm.webp')}" x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" preserveAspectRatio="none"/>
        <rect class="gp-ring" x="${-w / 2 - 3}" y="${-h / 2 - 3}" width="${w + 6}" height="${h + 6}" rx="5"/>` };
    }
    let inner = '';
    const s = r * 0.95;
    const sub = (paths, cls = '') => `<svg class="gp-ico ${cls}" x="${-s / 2}" y="${-s / 2}" width="${s}" height="${s}" viewBox="0 0 24 24">${paths}</svg>`;
    if (n.type === 'sign') inner = `<text class="gp-glyph" font-size="${r * 0.95}">${n.s.g}&#xFE0E;</text>`;
    else if (n.type === 'planet') inner = `<text class="gp-glyph" font-size="${r * 0.9}">${n.p.g}&#xFE0E;</text>`;
    else if (n.type === 'element') inner = sub({ fire: '<path d="M12 4l8.5 15h-17z"/>', water: '<path d="M12 20L3.5 5h17z"/>', air: '<path d="M12 4l8.5 15h-17zM6.4 13.5h11.2"/>', earth: '<path d="M12 20L3.5 5h17zM6.4 10.5h11.2"/>' }[n.e.key], `el e-${n.e.key}`);
    else if (n.type === 'concept') inner = sub(ICON[n.domain]);
    else if (n.type === 'theme') inner = star4(0, 0, r * 0.62, 0.3);
    else if (n.type === 'number') inner = `<text class="gp-num" font-size="${r * 0.62}">${ROMAN[n.n]}</text>`;
    else if (n.type === 'rank') inner = `<text class="gp-num" font-size="${r * 0.58}">${en() ? ['P', 'Kn', 'Q', 'K'][n.n - 11] : '侍骑后王'[n.n - 11]}</text>`;
    return { h: r, svg: `<circle class="gp-disc t-${n.type}" r="${r}"/><circle class="gp-disc-in" r="${r - 5}"/>${inner}<circle class="gp-ring" r="${r + 4}"/>` };
  }
  function svgHTML() {
    const c = N.get(center());
    const nb = ringOf(c.id);
    const k = nb.length;
    const rr = k > 10 ? RING + 20 : RING;
    const pos = nb.map((_, i) => { const a = -Math.PI / 2 + (i * 2 * Math.PI) / Math.max(k, 1); return [Math.cos(a) * rr, Math.sin(a) * rr * 0.9]; });
    const edges = nb.map((x, i) => `<line class="gp-edge c-${x.e.cat}" data-e="${x.other.id}" x1="0" y1="0" x2="${f(pos[i][0])}" y2="${f(pos[i][1])}"/>`).join('');
    const nodes = nb.map((x, i) => {
      const g = glyph(x.other, false);
      return `<g class="gp-node c-${x.e.cat}" data-go="${esc(x.other.id)}" data-edge="${x.i}" transform="translate(${f(pos[i][0])} ${f(pos[i][1])})" tabindex="0" role="button" aria-label="${esc(`${x.label} · ${x.other.name()}`)}">
        ${g.svg}${label(x.other.name(), g.h + 18)}<text class="gp-rel" y="${-g.h - 9}">${esc(x.label)}</text></g>`;
    }).join('');
    const g = glyph(c, true);
    return `<svg class="gp-svg" viewBox="-470 -440 940 890" role="img" aria-label="${esc(c.name())}">
      <defs>${SVG_DEFS}</defs>
      <circle r="${rr + 60}" fill="url(#czhalo)" opacity=".5"/>
      <g class="cz-spin"><circle class="cz-line thin" r="${rr}" transform="scale(1 .9)"/></g>
      <circle class="cz-line orbit" r="${rr * 0.5}"/>
      <g class="gp-edges">${edges}</g>
      <g class="gp-nodes">${nodes}</g>
      <g class="gp-center t-${c.type}">${g.svg}${label(c.name(), g.h + 26, true)}</g>
      ${k ? '' : `<text class="gp-empty" y="${g.h + 80}">${esc(tg('none'))}</text>`}
    </svg>`;
  }

  /* ════════ 详情 ════════ */
  const btn = (attr, text) => `<button class="plate sm" type="button" ${attr}>${text}</button>`;
  function detailHTML() {
    const c = N.get(center());
    const T = tg('types');
    let type = '', title = esc(c.name()), meta = '', body = '', acts = '';
    if (c.type === 'card') {
      const d = c.card;
      type = T[d.arcana];
      meta = `${d.num} · ${esc(en() ? cardName(d.id) : d.name.en)}${archName(d.id) ? ` · ${esc(archName(d.id))}` : ''}`;
      const a = ARCH[d.id];
      if (a) body += `<p class="gp-drive"><b>${tg('drive')}</b>${esc(L(a.drive))}</p>`;
      body += `<div class="gp-keys">${(L(d.keys) || []).map((k) => `<span>${esc(k)}</span>`).join('')}</div>`;
      acts = btn(`data-card="${d.id}"`, tg('viewCard')) + (a ? btn(`data-temple="${d.id}"`, tg('toTemple')) : '') + btn(`data-toastro="${d.id}"`, tg('toAstro'));
    } else if (c.type === 'concept') {
      type = `${T.concept} · ${tg('domains')[c.domain]}`;
      meta = `<span class="gp-kind k-${c.kind}">${tg('cats')[c.kind === 'image' ? 'image' : 'analogy']}</span>`;
      body = `<p class="gp-text">${esc(L(c.d.text))}</p>`;
      acts = btn(`data-go="${c.owner}"`, `${tg('ofCard')} · ${esc(cardName(c.owner))}`);
    } else if (c.type === 'theme') {
      type = T.theme;
      meta = `<span class="gp-kind k-theme">${tg('cats').theme}</span> · ${tg('members')(c.t.members.length)}`;
      body = `<p class="gp-text">${esc(L(c.t.desc))}</p>`;
    } else if (c.type === 'number' || c.type === 'rank') {
      type = T[c.type];
      body = `<p class="gp-text">${tg(c.type === 'number' ? 'numberDesc' : 'rankDesc')}</p>`;
    } else {
      type = T[c.type];
      if (c.type === 'sign') meta = `${c.s.g}&#xFE0E; · ${tg('cats').traditional}`;
      if (c.type === 'planet') meta = `${c.p.g}&#xFE0E; · ${tg('cats').traditional}`;
      if (c.type === 'element') meta = tg('cats').traditional;
      acts = btn(`data-astro="${c.type}:${(c.s || c.p || c.e).key}"`, tg('toAstro'));
    }
    // 来路：从哪个节点、经什么关系过来，附上这条边的说明
    const h = st.hist[st.hist.length - 1];
    let via = '';
    if (h.via) {
      const e = E[h.via.edge], from = N.get(h.via.from);
      const lab = e.a === from.id ? e.la() : e.lb();
      const note = e.note?.();
      via = `<div class="gp-via c-${e.cat}"><div class="gp-via-h"><i></i>${esc(tg('via')(from.name(), lab))}<span>${tg('cats')[e.cat]}</span></div>
        ${note ? `<p>${esc(note)}</p>` : ''}<small>${tg('catNote')[e.cat]}</small></div>`;
    }
    const nb = neighbors(c.id);
    const groups = CATS.filter((k) => nb.some((x) => x.e.cat === k)).map((k) => `
      <div class="gp-group c-${k}"><h5><i></i>${tg('cats')[k]}</h5>
        ${nb.filter((x) => x.e.cat === k).map((x) => `<button type="button" class="gp-row" data-go="${esc(x.other.id)}" data-edge="${x.i}"><small>${esc(x.label)}</small><b>${esc(x.other.name())}</b><span aria-hidden="true">›</span></button>`).join('')}
      </div>`).join('');
    return `${via}
      <div class="gp-type">${type}</div>
      <h3>${title}</h3>
      ${meta ? `<p class="cz-meta">${meta}</p>` : ''}
      ${body}
      ${acts ? `<div class="gp-acts">${acts}</div>` : ''}
      <h4>${tg('rels')}</h4>
      ${groups || `<p class="cz-hint">${tg('none')}</p>`}`;
  }

  function crumbsHTML() {
    const from = Math.max(0, st.hist.length - 5);
    return st.hist.slice(from).map((h, j) => {
      const i = from + j, last = i === st.hist.length - 1;
      return `${j ? '<i aria-hidden="true">›</i>' : ''}<button type="button" data-crumb="${i}" ${last ? 'aria-current="true" disabled' : ''}>${esc(N.get(h.id).name())}</button>`;
    }).join('');
  }

  function html() {
    return `
      <div class="gp">
        <div class="gp-stage">
          <div class="gp-top">
            <button class="plate sm" type="button" data-gback ${st.hist.length > 1 ? '' : 'disabled'}>‹ ${tg('back')}</button>
            <nav class="gp-crumbs" aria-label="${tg('back')}">${crumbsHTML()}</nav>
          </div>
          <div class="gp-svgbox">${svgHTML()}</div>
        </div>
        <aside class="gp-side">
          <div class="gp-search">
            <input type="search" placeholder="${esc(tg('search'))}" value="${esc(st.q)}" aria-label="${esc(tg('search'))}" autocomplete="off">
            <div class="gp-sug" role="listbox" hidden></div>
          </div>
          <div class="gp-filters" role="group" aria-label="${tg('filters')}">
            ${CATS.map((k) => `<button type="button" class="gp-chip c-${k}" data-gfilter="${k}" aria-pressed="${!st.off.has(k)}"><i></i>${tg('cats')[k]}</button>`).join('')}
          </div>
          <div class="cz-panel gp-detail" aria-live="polite">${detailHTML()}</div>
          <p class="cz-note">${tg('note')}</p>
        </aside>
      </div>`;
  }

  /* ════════ 交互 ════════ */
  function refresh(anim = 'in', from = null) {
    if (!root) return;
    const box = root.querySelector('.gp-svgbox');
    const draw = () => {
      box.innerHTML = svgHTML();
      root.querySelector('.gp-detail').innerHTML = detailHTML();
      root.querySelector('.gp-crumbs').innerHTML = crumbsHTML();
      root.querySelector('[data-gback]').disabled = st.hist.length < 2;
      if (reduced) return;
      const svg = box.querySelector('svg');
      gsap.from(svg.querySelectorAll('.gp-node'), { x: 0, y: 0, scale: 0.3, opacity: 0, duration: 0.7, ease: 'expo.out', stagger: 0.025 });
      gsap.from(svg.querySelectorAll('.gp-edge'), { opacity: 0, duration: 0.6, delay: 0.15 });
      gsap.from(svg.querySelector('.gp-center'), { scale: 0.7, opacity: 0, duration: 0.6, ease: 'back.out(1.6)' });
      gsap.from(root.querySelector('.gp-detail').children, { y: 10, opacity: 0, duration: 0.45, ease: 'power3.out', stagger: 0.03 });
    };
    if (anim === 'in' && from && !reduced) {
      // 被点的节点移到中心，其余淡出
      const svg = box.querySelector('svg');
      const tr = from.transform.baseVal.consolidate()?.matrix;
      const dx = tr ? -tr.e : 0, dy = tr ? -tr.f : 0;
      gsap.to(svg.querySelectorAll('.gp-nodes, .gp-edges, .gp-center'), { x: dx, y: dy, duration: 0.42, ease: 'power3.in' });
      gsap.to(svg.querySelectorAll('.gp-edges, .gp-center, .gp-node:not([data-go="' + CSS.escape(center()) + '"])'), { opacity: 0, duration: 0.3 });
      gsap.delayedCall(0.42, draw);
    } else draw();
  }

  function go(id, edgeIdx = null, el = null) {
    if (!N.has(id) || id === center()) return;
    const from = center();
    st.hist.push({ id, via: edgeIdx == null ? null : { from, edge: edgeIdx } });
    if (st.hist.length > 60) st.hist.splice(1, st.hist.length - 60);
    ctx.audio?.()?.click?.();
    refresh('in', el);
  }

  function onClick(e) {
    const t = e.target;
    const g = t.closest('[data-go]');
    if (g) {
      const edge = g.dataset.edge != null ? +g.dataset.edge : null;
      go(g.dataset.go, edge, g.classList.contains('gp-node') ? g : null);
      hideSug();
      return true;
    }
    if (t.closest('[data-gback]')) {
      if (st.hist.length > 1) { st.hist.pop(); ctx.audio?.()?.click?.(); refresh('back'); }
      return true;
    }
    const cr = t.closest('[data-crumb]');
    if (cr) { st.hist.length = +cr.dataset.crumb + 1; ctx.audio?.()?.click?.(); refresh('back'); return true; }
    const fl = t.closest('[data-gfilter]');
    if (fl) {
      const k = fl.dataset.gfilter;
      if (st.off.has(k)) st.off.delete(k); else st.off.add(k);
      fl.setAttribute('aria-pressed', !st.off.has(k));
      ctx.audio?.()?.click?.();
      refresh('filter');
      return true;
    }
    if (!t.closest('.gp-search')) hideSug();
    return false;
  }

  /* 搜索：牌、星座、行星、元素、主题、知识节点（中英文名都能搜） */
  const norm = (s) => s.toLowerCase().replace(/\s+/g, '');
  function searchIndex(q) {
    const k = norm(q);
    if (!k) return [];
    const out = [];
    for (const n of N.values()) {
      const names = n.type === 'card' ? [n.card.name.zh, n.card.name.en] : n.type === 'sign' ? [n.s.zh, n.s.en] : n.type === 'planet' ? [n.p.zh, n.p.en] : n.type === 'element' ? [n.e.zh, n.e.en]
        : n.type === 'theme' ? [n.t.name.zh, n.t.name.en] : n.type === 'concept' ? [n.d.title.zh, n.d.title.en] : [n.name()];
      const hit = names.map(norm).findIndex((s) => s.includes(k));
      if (hit >= 0) out.push({ n, score: names.map(norm).some((s) => s.startsWith(k)) ? 0 : 1 });
    }
    return out.sort((a, b) => a.score - b.score || a.n.sort - b.n.sort).slice(0, 8).map((x) => x.n);
  }
  function hideSug() { const s = root?.querySelector('.gp-sug'); if (s) s.hidden = true; }
  function onInput(e) {
    const inp = e.target.closest('.gp-search input');
    if (!inp) return;
    st.q = inp.value;
    const box = root.querySelector('.gp-sug');
    const hits = searchIndex(st.q);
    box.hidden = !st.q.trim();
    box.innerHTML = hits.length
      ? hits.map((n) => `<button type="button" role="option" data-go="${esc(n.id)}"><b>${esc(n.name())}</b><small>${esc(n.type === 'card' ? tg('types')[n.card.arcana] : n.type === 'concept' ? `${tg('domains')[n.domain]} · ${cardName(n.owner)}` : tg('types')[n.type])}</small></button>`).join('')
      : `<p>${tg('noResult')}</p>`;
  }
  function onKey(e) {
    if (e.target.closest('.gp-search input') && e.key === 'Enter') {
      const first = root.querySelector('.gp-sug button');
      if (first) { e.preventDefault(); first.click(); }
      return true;
    }
    if ((e.key === 'Enter' || e.key === ' ') && e.target.closest('.gp-node')) { e.preventDefault(); onClick(e); return true; }
    return false;
  }
  // 悬停外圈节点或右侧的关系行：高亮对应的连线
  function onHover(e) {
    const g = e.target.closest?.('[data-go]');
    root.querySelectorAll('.gp-edge.hot, .gp-node.hot').forEach((x) => x.classList.remove('hot'));
    if (!g) return;
    const id = g.dataset.go;
    root.querySelector(`.gp-edge[data-e="${CSS.escape(id)}"]`)?.classList.add('hot');
    root.querySelector(`.gp-node[data-go="${CSS.escape(id)}"]`)?.classList.add('hot');
  }

  return {
    html,
    mount(r) {
      root = r;
      if (!reduced) {
        const svg = r.querySelector('.gp-svg');
        gsap.from(svg.querySelectorAll('.gp-node'), { x: 0, y: 0, scale: 0.3, opacity: 0, duration: 0.8, ease: 'expo.out', stagger: 0.03 });
      }
    },
    onClick, onInput, onKey, onHover,
    /** 从外部指定中心（牌 ID 或 'sign:aries' 这类）；reset 时清掉来路 */
    setCenter(id, reset = true) {
      if (!N.has(id)) return;
      if (reset) st.hist = [{ id, via: null }];
      else if (id !== center()) st.hist.push({ id, via: null });
    },
    has: (id) => N.has(id),
    stats: () => ({ nodes: N.size, edges: E.length }),
  };
}
