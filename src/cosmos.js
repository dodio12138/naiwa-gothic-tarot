// 天体仪 + 原型神殿（设计稿 docs/design-cosmos.md 第 4、6、8 节，V1）
//   天体仪：外环 36 旬（小牌 2～10）、中环 12 星座、内环古典七曜、中心奶蛙；元素层可切换。
//           对应采用黄金黎明体系，数据直接取自 data/cards.json 的 astro 字段，是象征性星图，不是天文观测。
//   真实天空：src/sky.js（按设备时间算日月五星的真实黄经，和象征性星图分开）。
//   原型神殿：78 张牌的原创原型（data/archetypes.json）：光明面 / 阴影面、四种表达状态；
//           大牌六个知识节点，小牌四个（传统对应 / 数字阶段 / 心理类比 / 牌面意象）。
//           原型描述处境里的行为模式，不是人格测评；类比节点标明是类比。
import { gsap } from 'gsap';
import CARDS_DATA from '../data/cards.json';
import ARCH_DATA from '../data/archetypes.json';
import { artSrc } from './cards.js';
import { getLang, titleCase } from './i18n.js';
import { makeGraph } from './graph.js';
import { makeSky } from './sky.js';
import './cosmos.css';

const RAW = CARDS_DATA.cards;
const BY_ID = Object.fromEntries(RAW.map((c) => [c.id, c]));
// 神殿里的翻页顺序与分组：大牌 → 权杖 → 圣杯 → 宝剑 → 星币
const GROUPS = ['major', 'wands', 'cups', 'swords', 'pentacles'].map((key) => ({ key, cards: RAW.filter((c) => (key === 'major' ? c.arcana === 'major' : c.suit === key)) }));
const ORDER = GROUPS.flatMap((g) => g.cards);
const groupOf = (id) => GROUPS.find((g) => g.cards.some((c) => c.id === id));
const RANK_SHORT = { 1: 'A', 11: 'P', 12: 'Kn', 13: 'Q', 14: 'K' };
const shortNum = (c) => (c.arcana === 'major' ? c.num : RANK_SHORT[c.rank] || String(c.rank));
const ARCH = Object.fromEntries(ARCH_DATA.archetypes.map((a) => [a.card, a]));
const UI = (f) => `${import.meta.env.BASE_URL}ui/${f}`;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ════════ 对应表（黄金黎明） ════════ */
const PLANETS = [   // 迦勒底序
  { key: 'saturn', g: '♄', zh: '土星', en: 'Saturn', card: 'major_21' },
  { key: 'jupiter', g: '♃', zh: '木星', en: 'Jupiter', card: 'major_10' },
  { key: 'mars', g: '♂', zh: '火星', en: 'Mars', card: 'major_16' },
  { key: 'sun', g: '☉', zh: '太阳', en: 'The Sun', card: 'major_19' },
  { key: 'venus', g: '♀', zh: '金星', en: 'Venus', card: 'major_03' },
  { key: 'mercury', g: '☿', zh: '水星', en: 'Mercury', card: 'major_01' },
  { key: 'moon', g: '☽', zh: '月亮', en: 'The Moon', card: 'major_02' },
];
const SIGNS = [
  ['aries', '♈', '白羊', 'Aries', 'fire', 'major_04', 'mars'],
  ['taurus', '♉', '金牛', 'Taurus', 'earth', 'major_05', 'venus'],
  ['gemini', '♊', '双子', 'Gemini', 'air', 'major_06', 'mercury'],
  ['cancer', '♋', '巨蟹', 'Cancer', 'water', 'major_07', 'moon'],
  ['leo', '♌', '狮子', 'Leo', 'fire', 'major_08', 'sun'],
  ['virgo', '♍', '处女', 'Virgo', 'earth', 'major_09', 'mercury'],
  ['libra', '♎', '天秤', 'Libra', 'air', 'major_11', 'venus'],
  ['scorpio', '♏', '天蝎', 'Scorpio', 'water', 'major_13', 'mars'],
  ['sagittarius', '♐', '射手', 'Sagittarius', 'fire', 'major_14', 'jupiter'],
  ['capricorn', '♑', '摩羯', 'Capricorn', 'earth', 'major_15', 'saturn'],
  ['aquarius', '♒', '水瓶', 'Aquarius', 'air', 'major_17', 'saturn'],
  ['pisces', '♓', '双鱼', 'Pisces', 'water', 'major_18', 'jupiter'],
].map(([key, g, zh, en, el, card, ruler], i) => ({ key, g, zh, en, el, card, ruler, i }));
const ELEMENTS = [
  { key: 'fire', zh: '火', en: 'Fire', suit: 'wands', card: 'major_20' },
  { key: 'water', zh: '水', en: 'Water', suit: 'cups', card: 'major_12' },
  { key: 'air', zh: '风', en: 'Air', suit: 'swords', card: 'major_00' },
  { key: 'earth', zh: '土', en: 'Earth', suit: 'pentacles', card: 'major_21', secondary: true },
];
const SIGN = Object.fromEntries(SIGNS.map((s) => [s.key, s]));
const PLANET = Object.fromEntries(PLANETS.map((p) => [p.key, p]));
const ELEMENT = Object.fromEntries(ELEMENTS.map((e) => [e.key, e]));

// 36 旬：从小牌 2～10 的 astro（如「白羊座第一旬 · 火星（0–10°）」）解析，按黄经排好
const NTH = { 一: 0, 二: 1, 三: 2 };
const DECANS = RAW.filter((c) => c.arcana === 'minor' && c.rank >= 2 && c.rank <= 10).map((c) => {
  const m = c.astro.zh.match(/^(.+?)座第([一二三])旬 · (.+?)（/);
  if (!m) throw new Error(`旬解析失败：${c.id}`);
  const sign = SIGNS.find((s) => s.zh === m[1]);
  const planet = PLANETS.find((p) => p.zh === m[3]);
  return { key: c.id, card: c.id, sign: sign.key, n: NTH[m[2]], planet: planet.key, i: sign.i * 3 + NTH[m[2]] };
}).sort((a, b) => a.i - b.i);
const DECAN = Object.fromEntries(DECANS.map((d) => [d.key, d]));


/* ════════ 文案 ════════ */
const TXT = {
  zh: {
    astro: '天体仪', temple: '原型神殿', graph: '知识星座', toGraph: '在知识星座中看', close: '关闭',
    astroHint: '点一个星座、行星或旬，看它对应哪张牌',
    astroNote: '黄金黎明体系的象征对应，不是天文观测；不同流派的对应会有出入。',
    elements: '元素', fire: '火', water: '水', air: '风', earth: '土',
    sign: (s) => `${s}座`, ruler: '守护星', range: (a, b) => `黄道 ${a}–${b}°`,
    elementOf: (e) => `${e}象星座`, rules: '守护', decansOf: '三个旬', decansRuled: '它主管的旬',
    nth: ['第一旬', '第二旬', '第三旬'], decan: '旬',
    planets: '古典七曜', suit: { wands: '权杖', cups: '圣杯', swords: '宝剑', pentacles: '星币' },
    elSigns: '星座', elSuit: '花色', elCourt: '元素之根与宫廷牌', secondary: '（次要对应：世界的主要对应是土星）',
    majorOf: '对应大牌', toTemple: '进入原型神殿', viewCard: '查看牌义', archOf: '原型',
    pickCard: '选择一张牌', major: '大阿卡纳', drive: '核心动力', light: '光明面', shadow: '阴影面',
    states: '表达状态', stateKeys: { lack: '不足', balance: '适度', excess: '过度', blocked: '受阻' },
    templeNote: '原型名称与光影面是奶蛙项目的原创设计，描述处境里的行为模式，不是人格测评，也不以抽到的牌推断你是怎样的人。',
    kinds: { traditional: '传统对应', structure: '数字阶段', analogy: '原创类比', image: '牌面意象' },
    domains: { astral: '天体', mythos: '神话', psyche: '心理', logos: '哲学', genesis: '规律', symbol: '符号', number: '数字', court: '宫廷' },
    toAstro: '在天体仪中看', prev: '上一张', next: '下一张', drawn: '本次抽到',
    houses: '本次的十二宫', housesHint: '第 n 宫对应第 n 个星座（白羊起）。点星座看这一宫抽到的牌。', houseOf: '本次在这一宫', rev: '逆位',
    gateSkip: '点击跳过',
  },
  en: {
    astro: 'Astrolabe', temple: 'Temple of Archetypes', tabTemple: 'Temple', graph: 'Constellations', toGraph: 'Open in Constellations', close: 'Close',
    astroHint: 'Tap a sign, planet or decan to see its card',
    astroNote: 'Symbolic correspondences of the Golden Dawn — not astronomical observation. Traditions differ.',
    elements: 'Elements', fire: 'Fire', water: 'Water', air: 'Air', earth: 'Earth',
    sign: (s) => s, ruler: 'Ruler', range: (a, b) => `${a}–${b}° of the zodiac`,
    elementOf: (e) => `${e} sign`, rules: 'Rules', decansOf: 'Its three decans', decansRuled: 'Decans it rules',
    nth: ['1st decan', '2nd decan', '3rd decan'], decan: 'decan',
    planets: 'The seven classical planets', suit: { wands: 'Wands', cups: 'Cups', swords: 'Swords', pentacles: 'Pentacles' },
    elSigns: 'Signs', elSuit: 'Suit', elCourt: 'Root and court cards', secondary: '(secondary — the World is mainly Saturn)',
    majorOf: 'Major Arcana', toTemple: 'Enter the Temple', viewCard: 'Card meaning', archOf: 'Archetype',
    pickCard: 'Choose a card', major: 'Major Arcana', drive: 'Core drive', light: 'Light', shadow: 'Shadow',
    states: 'Expression', stateKeys: { lack: 'Deficient', balance: 'Balanced', excess: 'Excessive', blocked: 'Blocked' },
    templeNote: "Archetype names and their light and shadow are Naiwa's own design. They describe patterns of behaviour in a situation — not a personality test, and a drawn card says nothing about who you are.",
    kinds: { traditional: 'Traditional', structure: 'Number stage', analogy: 'Original analogy', image: 'Card imagery' },
    domains: { astral: 'Astral', mythos: 'Mythos', psyche: 'Psyche', logos: 'Logos', genesis: 'Genesis', symbol: 'Symbol', number: 'Number', court: 'Court' },
    toAstro: 'View on the Astrolabe', prev: 'Previous', next: 'Next', drawn: 'Drawn this time',
    houses: 'Your twelve houses', housesHint: 'House n pairs with the n-th sign, starting from Aries. Tap a sign to see the card drawn for its house.', houseOf: 'Drawn for this house', rev: 'reversed',
    gateSkip: 'Tap to skip',
  },
};
const en = () => getLang() === 'en';
const tx = (k) => TXT[en() ? 'en' : 'zh'][k];
const L = (o) => (o ? o[en() ? 'en' : 'zh'] : '');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cardName = (id) => { const c = BY_ID[id]; return en() ? titleCase(c.name.en) : c.name.zh; };
const archName = (id) => (ARCH[id] ? L(ARCH[id].name) : '');
const nameOf = (o) => (en() ? o.en : o.zh);

/* ════════ 天体仪几何 ════════ */
// 黄经 0°（白羊 0°）在左侧，逆时针增加（传统星盘画法）；SVG 的 y 轴朝下
const R = { limb: 500, scale: 482, dOut: 470, dIn: 410, sOut: 410, sIn: 318, orbit: 232, core: 108 };
const pt = (lon, r) => { const a = (lon * Math.PI) / 180; return [-r * Math.cos(a), r * Math.sin(a)]; };
const f = (n) => n.toFixed(1);
function seg(l1, l2, r1, r2) {
  const [a, b] = pt(l1, r2), [c, d] = pt(l2, r2), [e, g] = pt(l2, r1), [h, k] = pt(l1, r1);
  return `M${f(a)} ${f(b)}A${r2} ${r2} 0 0 0 ${f(c)} ${f(d)}L${f(e)} ${f(g)}A${r1} ${r1} 0 0 1 ${f(h)} ${f(k)}Z`;
}
const planetPos = (i) => { const a = (-90 + (i * 360) / 7) * Math.PI / 180; return [Math.cos(a) * R.orbit, Math.sin(a) * R.orbit]; };
// 四芒星（装饰用）
const star4 = (x, y, r, k = 0.28) => {
  const p = [];
  for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4 - Math.PI / 2, rr = i % 2 ? r * k : r; p.push(`${f(x + Math.cos(a) * rr)},${f(y + Math.sin(a) * rr)}`); }
  return `<polygon class="cz-star" points="${p.join(' ')}"/>`;
};
// 镀金渐变、光晕等共用定义（天体仪和神殿的星环都用）
const SVG_DEFS = `
  <linearGradient id="czg" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#7a4216"/><stop offset=".3" stop-color="#f2c77e"/><stop offset=".55" stop-color="#c88a45"/>
    <stop offset=".8" stop-color="#ecc98a"/><stop offset="1" stop-color="#7a4216"/></linearGradient>
  <radialGradient id="czseg" cx="0" cy="0" r="520" gradientUnits="userSpaceOnUse">
    <stop offset=".55" stop-color="#1d1522" stop-opacity=".92"/><stop offset="1" stop-color="#2a1a26" stop-opacity=".92"/></radialGradient>
  <radialGradient id="czorb"><stop offset="0" stop-color="#3a2833"/><stop offset="1" stop-color="#140e15"/></radialGradient>
  <radialGradient id="czhalo"><stop offset="0" stop-color="#f6d9a0" stop-opacity=".5"/><stop offset=".45" stop-color="#c88a45" stop-opacity=".14"/><stop offset="1" stop-color="#c88a45" stop-opacity="0"/></radialGradient>
  <filter id="czglow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>`;

function astroSVG() {
  const decans = DECANS.map((d) => {
    const l = d.i * 10, c = BY_ID[d.card];
    const [x, y] = pt(l + 5, (R.dOut + R.dIn) / 2);
    return `<g class="cz-node cz-decan s-${c.suit}" data-type="decan" data-key="${d.key}" tabindex="0" role="button" aria-label="${esc(cardName(d.card))}">
      <path d="${seg(l, l + 10, R.dIn, R.dOut)}"/><text x="${f(x)}" y="${f(y)}">${c.num}</text></g>`;
  }).join('');
  const signs = SIGNS.map((s) => {
    const l = s.i * 30;
    const [x, y] = pt(l + 15, (R.sIn + R.sOut) / 2);
    return `<g class="cz-node cz-sign e-${s.el}" data-type="sign" data-key="${s.key}" tabindex="0" role="button" aria-label="${esc(tx('sign')(nameOf(s)))}">
      <path d="${seg(l, l + 30, R.sIn, R.sOut)}"/>
      <text class="g" x="${f(x)}" y="${f(y - 15)}">${s.g}&#xFE0E;</text><text class="n" x="${f(x)}" y="${f(y + 24)}">${esc(nameOf(s))}</text></g>`;
  }).join('');
  const trigons = ELEMENTS.map((e) => {
    const ps = SIGNS.filter((s) => s.el === e.key).map((s) => pt(s.i * 30 + 15, R.sIn - 8).map(f).join(' '));
    return `<polygon class="cz-trigon e-${e.key}" data-el="${e.key}" points="${ps.join(' ')}"/>`;
  }).join('');
  const planets = PLANETS.map((p, i) => {
    const [x, y] = planetPos(i);
    return `<g class="cz-node cz-planet" data-type="planet" data-key="${p.key}" tabindex="0" role="button" aria-label="${esc(nameOf(p))}" transform="translate(${f(x)} ${f(y)})">
      <circle class="o" r="38"/><circle class="i" r="31"/><text class="g" y="2">${p.g}&#xFE0E;</text><text class="n" y="62">${esc(nameOf(p))}</text></g>`;
  }).join('');
  // 星盘边缘的刻度：每 1° 一短刻，5° 中刻，10° 长刻
  const ticks = Array.from({ length: 360 }, (_, i) => {
    const len = i % 10 === 0 ? 14 : i % 5 === 0 ? 9 : 4;
    const [a, b] = pt(i, R.scale), [c, d] = pt(i, R.scale - len);
    return `<line x1="${f(a)}" y1="${f(b)}" x2="${f(c)}" y2="${f(d)}"${i % 10 ? '' : ' class="l"'}/>`;
  }).join('');
  // 星座分界上的小菱形、四个方位的四芒星
  const marks = SIGNS.map((s) => { const [x, y] = pt(s.i * 30, (R.limb + R.scale) / 2); return `<rect class="cz-mk" x="${f(x - 4)}" y="${f(y - 4)}" width="8" height="8" transform="rotate(45 ${f(x)} ${f(y)})"/>`; }).join('')
    + [0, 90, 180, 270].map((l) => { const [x, y] = pt(l, R.limb + 14); return star4(x, y, 16); }).join('');
  // 中心徽章四周的光芒
  const rays = Array.from({ length: 48 }, (_, i) => {
    const a = (i * 360) / 48, [x1, y1] = pt(a, R.core + 8), [x2, y2] = pt(a, R.core + (i % 4 === 0 ? 46 : i % 2 ? 18 : 28));
    return `<line x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}"/>`;
  }).join('');
  return `
  <svg class="cz-svg" viewBox="-540 -540 1080 1080" role="group" aria-label="${esc(tx('astro'))}">
    <defs>${SVG_DEFS}<clipPath id="cz-core"><circle r="${R.core - 12}"/></clipPath></defs>
    <circle r="${R.limb + 30}" fill="url(#czhalo)" class="cz-aura"/>
    <g class="cz-spin"><image href="${UI('starchart.webp')}" x="-470" y="-470" width="940" height="940" class="cz-chart"/></g>
    <circle class="cz-line" r="${R.limb}"/><circle class="cz-line thin" r="${R.limb - 5}"/>
    <circle class="cz-line" r="${R.scale}"/>
    <g class="cz-ticks">${ticks}</g>
    <g class="cz-marks">${marks}</g>
    <g class="cz-decans">${decans}</g>
    <g class="cz-signs">${signs}</g>
    <circle class="cz-line" r="${R.dOut}"/><circle class="cz-line" r="${R.sIn}"/><circle class="cz-line thin" r="${R.sIn - 7}"/>
    <g class="cz-trigons">${trigons}</g>
    <circle class="cz-line orbit" r="${R.orbit}"/>
    <g class="cz-planets">${planets}</g>
    <g class="cz-rays">${rays}</g>
    <circle r="${R.core + 40}" fill="url(#czhalo)"/>
    <circle class="cz-line core" r="${R.core}"/><circle class="cz-line thin" r="${R.core - 7}"/>
    <image href="${UI('naidan-avatar.webp')}" x="${-R.core + 12}" y="${-R.core + 12}" width="${(R.core - 12) * 2}" height="${(R.core - 12) * 2}" clip-path="url(#cz-core)" class="cz-naiwa"/>
  </svg>`;
}

/* 小图标（24×24，描线） */
const ICON = {
  astral: '<path d="M12 2.5l1.6 6.1 6.1 1.6-6.1 1.6L12 17.9l-1.6-6.1-6.1-1.6 6.1-1.6z"/><circle cx="18.5" cy="18.5" r="1.4"/><circle cx="5" cy="19" r=".9"/>',
  mythos: '<path d="M12 3c2.6 3 4 5.3 4 7.6A4 4 0 0 1 8 10.6C8 8.3 9.4 6 12 3z"/><path d="M12 8.5c1 1.2 1.6 2.1 1.6 3a1.6 1.6 0 0 1-3.2 0c0-.9.6-1.8 1.6-3z"/><path d="M9 14.6h6l-1.2 6.4h-3.6z"/>',
  psyche: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3.2"/><circle cx="12" cy="12" r=".8"/>',
  logos: '<path d="M4 6.5h16M5.5 4h13l1.5 2.5M6.5 6.5v11M10 6.5v11M14 6.5v11M17.5 6.5v11M4.5 17.5h15l1 2.5h-17z"/>',
  genesis: '<ellipse cx="12" cy="12" rx="9.5" ry="3.6"/><ellipse cx="12" cy="12" rx="9.5" ry="3.6" transform="rotate(60 12 12)"/><ellipse cx="12" cy="12" rx="9.5" ry="3.6" transform="rotate(120 12 12)"/><circle cx="12" cy="12" r="1.3"/>',
  number: '<rect x="3.5" y="3.5" width="17" height="17" rx="2.5"/><circle cx="8" cy="8" r="1.2"/><circle cx="16" cy="8" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="8" cy="16" r="1.2"/><circle cx="16" cy="16" r="1.2"/>',
  symbol: '<circle cx="7.5" cy="12" r="4"/><circle cx="7.5" cy="12" r="1.4"/><path d="M11.5 12H21M17.5 12v3.5M20 12v2.5"/>',
  sun: '<circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>',
  moon: '<path d="M15.5 3.5A8.6 8.6 0 1 0 20.5 16 7 7 0 0 1 15.5 3.5z"/>',
};
const icon = (k) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg>`;
// 元素符号（炼金术三角）
const elIcon = (k) => `<svg viewBox="0 0 24 24" aria-hidden="true">${{
  fire: '<path d="M12 4l8.5 15h-17z"/>', water: '<path d="M12 20L3.5 5h17z"/>',
  air: '<path d="M12 4l8.5 15h-17zM6.4 13.5h11.2"/>', earth: '<path d="M12 20L3.5 5h17zM6.4 10.5h11.2"/>',
}[k]}</svg>`;

/* ════════ 知识星座（src/graph.js） ════════ */
let graphView = null;
const G = () => (graphView ??= makeGraph({
  RAW, BY_ID, ARCH, PLANETS, SIGNS, ELEMENTS, DECANS, en, L, esc, cardName, archName, nameOf, artSrc, UI, ICON, star4, SVG_DEFS, reduced,
  audio: () => deps?.audio,
}));
/* ════════ 真实天空（src/sky.js） ════════ */
let skyView = null;
const SK = () => (skyView ??= makeSky({
  SIGNS, PLANET, DECANS, BY_ID, R, pt, seg, f, SVG_DEFS, UI, esc, nameOf, en, reduced,
  cardBtn: (id, small) => cardBtn(id, small), audio: () => deps?.audio,
}));
const graphBtn = (id) => `<button class="cz-go cz-tog" type="button" data-graph="${id}">${tx('toGraph')} ›</button>`;

/* ════════ DOM ════════ */
let root, deps, state = { view: 'astro', sel: null, el: null, card: 'major_00', domain: 'astral', st: 'balance', focus: new Set(), houses: null };
let gateTl = null;
const $ = (s) => root.querySelector(s);

const thumb = (id, extra = '') => `<span class="cz-thumb ${extra}"><img src="${artSrc(id)}" alt="" loading="lazy"><img src="${UI('frame-sm.webp')}" alt="" loading="lazy"></span>`;
const cardBtn = (id, small = false) => `
  <button class="cz-card ${small ? 'sm' : ''} ${state.focus.has(id) ? 'focus' : ''}" type="button" data-card="${id}">
    ${thumb(id)}<span><b>${esc(cardName(id))}</b><small>${esc(archName(id))}</small></span></button>`;

function build() {
  root = document.createElement('section');
  root.id = 'cosmos';
  root.hidden = true;
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.style.setProperty('--starchart', `url("${UI('starchart.webp')}")`);
  document.body.appendChild(root);
  root.addEventListener('click', onClick);
  root.addEventListener('input', (e) => { if (state.view === 'graph') G().onInput(e); if (state.view === 'sky') SK().onInput(e); });
  root.addEventListener('pointerover', (e) => { if (state.view === 'graph') G().onHover(e); });
  root.addEventListener('focusin', (e) => { if (state.view === 'graph') G().onHover(e); });
  root.addEventListener('keydown', (e) => {
    if (state.view === 'graph' && G().onKey(e)) return;
    if (state.view === 'sky' && SK().onKey(e)) return;
    if ((e.key === 'Enter' || e.key === ' ') && e.target.closest('.cz-node')) { e.preventDefault(); onClick(e); }
    if (state.view === 'temple' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !e.target.closest('input')) step(e.key === 'ArrowLeft' ? -1 : 1);
  });
}

function render() {
  root.innerHTML = `
    <div class="cz-sky" aria-hidden="true"></div>
    <header class="cz-head">
      <div class="cz-tabs" role="tablist">
        ${['astro', 'temple', 'graph', 'sky'].map((v) => `<button class="plate sm" type="button" role="tab" data-view="${v}" aria-selected="${state.view === v}">${v === 'sky' ? SK().label() : (v === 'temple' && tx('tabTemple')) || tx(v)}</button>`).join('')}
      </div>
      <i class="cz-div" aria-hidden="true"></i>
      <button class="plate sm icon cz-close" type="button" data-close aria-label="${tx('close')}">✕</button>
    </header>
    <div class="cz-body">${state.view === 'astro' ? astroHTML() : state.view === 'temple' ? templeHTML() : state.view === 'sky' ? SK().html() : G().html()}</div>`;
  if (state.view === 'astro') paintAstro();
  if (state.view === 'sky') SK().mount(root);
  if (state.view === 'graph') G().mount(root);
}

/* ── 天体仪 ── */
function astroHTML() {
  return `
    <div class="cz-astro">
      <div class="cz-wheel">${astroSVG()}</div>
      <aside class="cz-info">
        <div class="cz-els" role="group" aria-label="${tx('elements')}">
          ${ELEMENTS.map((e) => `<button type="button" class="cz-el e-${e.key}" data-type="element" data-key="${e.key}">${elIcon(e.key)}<span>${tx(e.key)}</span></button>`).join('')}
        </div>
        <div class="cz-panel cz-detail" aria-live="polite">${infoHTML()}</div>
        <p class="cz-note">${tx('astroNote')}</p>
      </aside>
    </div>`;
}

function infoHTML() {
  const s = state.sel;
  if (!s) {
    const focus = [...state.focus];
    if (state.houses) return `<p class="cz-hint">${tx('housesHint')}</p>
      <h4>${tx('houses')}</h4><div class="cz-cards">${state.houses.map((_, i) => houseRow(i)).join('')}</div>`;
    return `<p class="cz-hint">${tx('astroHint')}</p>
      ${focus.length ? `<h4>${tx('drawn')}</h4><div class="cz-cards">${focus.map((id) => cardBtn(id, true)).join('')}</div>` : ''}`;
  }
  if (s.type === 'sign') {
    const g = SIGN[s.key], p = PLANET[g.ruler];
    return `<h3><span class="glyph">${g.g}&#xFE0E;</span>${esc(tx('sign')(nameOf(g)))}</h3>
      <p class="cz-meta">${tx('elementOf')(tx(g.el))} · ${tx('ruler')} ${p.g}&#xFE0E; ${esc(nameOf(p))} · ${tx('range')(g.i * 30, g.i * 30 + 30)}</p>
      ${state.houses?.[g.i] ? `<h4>${tx('houseOf')}</h4>${houseRow(g.i, false)}` : ''}
      <h4>${tx('majorOf')}</h4>${cardBtn(g.card)}${templeBtn(g.card)}${graphBtn(`sign:${g.key}`)}
      <h4>${tx('decansOf')}</h4><div class="cz-cards">${DECANS.filter((d) => d.sign === g.key).map((d) => decanRow(d)).join('')}</div>`;
  }
  if (s.type === 'planet') {
    const p = PLANET[s.key];
    const ruled = SIGNS.filter((g) => g.ruler === p.key);
    return `<h3><span class="glyph">${p.g}&#xFE0E;</span>${esc(nameOf(p))}</h3>
      <p class="cz-meta">${tx('planets')} · ${tx('rules')} ${ruled.map((g) => `${g.g}&#xFE0E; ${esc(tx('sign')(nameOf(g)))}`).join('、')}</p>
      <h4>${tx('majorOf')}</h4>${cardBtn(p.card)}${templeBtn(p.card)}${graphBtn(`planet:${p.key}`)}
      <h4>${tx('decansRuled')}</h4><div class="cz-cards">${DECANS.filter((d) => d.planet === p.key).map((d) => decanRow(d)).join('')}</div>`;
  }
  if (s.type === 'element') {
    const e = ELEMENT[s.key];
    const suit = RAW.filter((c) => c.suit === e.suit && (c.rank === 1 || c.rank > 10)).map((c) => c.id);
    return `<h3><span class="glyph el e-${e.key}">${elIcon(e.key)}</span>${tx(e.key)}</h3>
      <p class="cz-meta">${tx('elSigns')} ${SIGNS.filter((g) => g.el === e.key).map((g) => `${g.g}&#xFE0E; ${esc(tx('sign')(nameOf(g)))}`).join('、')} · ${tx('elSuit')} ${tx('suit')[e.suit]}</p>
      <h4>${tx('majorOf')}${e.secondary ? ` <small>${tx('secondary')}</small>` : ''}</h4>${cardBtn(e.card)}${templeBtn(e.card)}${graphBtn(`element:${e.key}`)}
      <h4>${tx('elCourt')}</h4><div class="cz-cards">${suit.map((id) => cardBtn(id, true)).join('')}</div>`;
  }
  const d = DECAN[s.key], g = SIGN[d.sign], p = PLANET[d.planet];
  return `<h3><span class="glyph">${g.g}&#xFE0E;</span>${esc(tx('sign')(nameOf(g)))} · ${tx('nth')[d.n]}</h3>
    <p class="cz-meta">${p.g}&#xFE0E; ${esc(nameOf(p))} · ${tx('range')(d.i * 10, d.i * 10 + 10)}</p>
    ${cardBtn(d.card)}${graphBtn(d.card)}
    <h4>${tx('majorOf')}</h4><div class="cz-cards">${cardBtn(g.card, true)}${cardBtn(p.card, true)}</div>`;
}
// 黄道十二宫牌阵：第 i 宫抽到的牌（自然宫位：第 n 宫 ↔ 第 n 个星座）
const houseRow = (i, small = true) => {
  const h = state.houses[i], g = SIGNS[i];
  return `<button class="cz-card ${small ? 'sm' : ''} focus" type="button" data-card="${h.card}" data-pos="${esc(h.name)}" ${h.reversed ? 'data-rev="1"' : ''}>
    ${thumb(h.card, h.reversed ? 'rev' : '')}<span><b>${esc(cardName(h.card))}${h.reversed ? `<em class="cz-rev">${tx('rev')}</em>` : ''}</b>
    <small>${esc(h.name)} · ${g.g}&#xFE0E; ${esc(tx('sign')(nameOf(g)))}</small></span></button>`;
};
const decanRow = (d) => cardBtn(d.card, true).replace('<small>', `<small>${tx('nth')[d.n]} · ${PLANET[d.planet].g}&#xFE0E; ${esc(nameOf(PLANET[d.planet]))} · `);
const templeBtn = (id) => (ARCH[id] ? `<button class="plate sm cz-go" type="button" data-temple="${id}">${tx('toTemple')} ›</button>` : '');

// 选中 / 元素层 / 本次抽到的牌 → SVG 上的高亮
function paintAstro() {
  const s = state.sel;
  root.querySelectorAll('.cz-node').forEach((n) => {
    const { type, key } = n.dataset;
    const on = s && s.type === type && s.key === key;
    let rel = false;
    if (s && !on) {
      if (s.type === 'sign') rel = (type === 'decan' && DECAN[key].sign === s.key) || (type === 'planet' && SIGN[s.key].ruler === key);
      if (s.type === 'planet') rel = (type === 'decan' && DECAN[key].planet === s.key) || (type === 'sign' && SIGN[key].ruler === s.key);
      if (s.type === 'decan') rel = (type === 'sign' && DECAN[s.key].sign === key) || (type === 'planet' && DECAN[s.key].planet === key);
      if (s.type === 'element') rel = (type === 'sign' && SIGN[key].el === s.key) || (type === 'decan' && SIGN[DECAN[key].sign].el === s.key);
    }
    const card = type === 'decan' ? key : (type === 'sign' ? SIGN[key] : PLANET[key]).card;
    n.classList.toggle('on', !!on);
    n.classList.toggle('rel', rel);
    n.classList.toggle('dim', !!s && !on && !rel);
    n.classList.toggle('focus', state.focus.has(card));
  });
  root.querySelectorAll('.cz-trigon').forEach((p) => p.classList.toggle('on', s?.type === 'element' && s.key === p.dataset.el));
  root.querySelectorAll('.cz-el').forEach((b) => b.classList.toggle('on', s?.type === 'element' && s.key === b.dataset.key));
}

function select(type, key) {
  state.sel = state.sel && state.sel.type === type && state.sel.key === key ? null : { type, key };
  deps?.audio?.click();
  const box = $('.cz-detail');
  box.innerHTML = infoHTML();
  paintAstro();
  if (!reduced) gsap.fromTo(box.children, { y: 10, opacity: 0 }, { y: 0, opacity: 1, duration: 0.45, ease: 'power3.out', stagger: 0.03 });
  if (innerWidth < 900 && state.sel) box.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'nearest' });
}

// 一张牌在天体仪上的位置
function nodeOfCard(id) {
  if (DECAN[id]) return { type: 'decan', key: id };
  const s = SIGNS.find((g) => g.card === id); if (s) return { type: 'sign', key: s.key };
  const p = PLANETS.find((x) => x.card === id); if (p) return { type: 'planet', key: p.key };
  const e = ELEMENTS.find((x) => x.card === id && !x.secondary); if (e) return { type: 'element', key: e.key };
  const c = BY_ID[id];
  if (c?.arcana === 'minor') return { type: 'element', key: ELEMENTS.find((x) => x.suit === c.suit).key };
  return null;
}

/* ── 原型神殿 ── */
const DOMAIN_KEYS = ['astral', 'mythos', 'psyche', 'logos', 'genesis', 'symbol'];
const MINOR_KEYS = ['astral', 'number', 'psyche', 'symbol'];
const keysOf = (id) => (BY_ID[id].arcana === 'major' ? DOMAIN_KEYS : MINOR_KEYS);
// 节点在神殿里的位置（百分比，大屏）；小屏改成网格。大牌六个，小牌四个（上下左右）
const NODE_POS = { astral: [50, 7], mythos: [13, 31], psyche: [87, 31], logos: [13, 69], genesis: [87, 69], symbol: [50, 93] };
const MINOR_POS = { astral: [50, 7], number: [13, 50], psyche: [87, 50], symbol: [50, 93] };
const posOf = (id, k) => (BY_ID[id].arcana === 'major' ? NODE_POS : MINOR_POS)[k];
// 小牌的「数字」节点在宫廷牌上叫「宫廷」
const domLabel = (id, k) => TXT[en() ? 'en' : 'zh'].domains[k === 'number' && BY_ID[id].rank > 10 ? 'court' : k];
const HALL = [900, 720];
// 牌后的尖拱窗与星环
function altarSVG() {
  const ticks = Array.from({ length: 120 }, (_, i) => {
    const a = (i * 3 * Math.PI) / 180, r1 = 262, r2 = i % 5 ? 254 : 246;
    return `<line x1="${f(Math.cos(a) * r1)}" y1="${f(Math.sin(a) * r1)}" x2="${f(Math.cos(a) * r2)}" y2="${f(Math.sin(a) * r2)}"/>`;
  }).join('');
  const dots = Array.from({ length: 12 }, (_, i) => {
    const a = (i * 30 * Math.PI) / 180, x = Math.cos(a) * 284, y = Math.sin(a) * 284;
    return `<rect class="cz-mk" x="${f(x - 4)}" y="${f(y - 4)}" width="8" height="8" transform="rotate(45 ${f(x)} ${f(y)})"/>`;
  }).join('');
  // 尖拱：两段弧在顶上交成尖顶，拱顶正好落在「天体」徽章下方
  const w = 168, sy = 24, rr = 2 * w, apex = sy - Math.sqrt(rr * rr - w * w);
  const arch = (k) => { const W = w + k, A = apex - k * 1.4, B = 250 + k, Y = sy; return `M${-W} ${B}L${-W} ${Y}Q${-W} ${f((Y + A) / 2)} 0 ${f(A)}Q${W} ${f((Y + A) / 2)} ${W} ${Y}L${W} ${B}`; };
  return `
  <svg class="cz-altar-svg" viewBox="-320 -380 640 760" aria-hidden="true">
    <defs>${SVG_DEFS}</defs>
    <circle r="300" fill="url(#czhalo)"/>
    <g class="cz-spin slow"><circle class="cz-line" r="270"/><circle class="cz-line thin" r="240"/><g class="cz-ticks">${ticks}</g>${dots}</g>
    <circle class="cz-line orbit" r="214"/>
    <path class="cz-arch" d="${arch(0)}"/><path class="cz-arch thin" d="${arch(14)}"/>
  </svg>`;
}
function templeHTML() {
  const a = ARCH[state.card], c = BY_ID[state.card];
  const i = ORDER.indexOf(c), grp = groupOf(c.id), keys = keysOf(c.id);
  if (!keys.includes(state.domain)) state.domain = 'astral';
  const T = TXT[en() ? 'en' : 'zh'];
  const [W, H] = HALL;
  const lines = keys.map((k) => {
    const [x, y] = posOf(c.id, k), X = (x / 100) * W, Y = (y / 100) * H, mx = X + (W / 2 - X) * 0.42, my = Y + (H / 2 - Y) * 0.42;
    return `<g class="cz-ray d-${k} ${state.domain === k ? 'on' : ''}" data-ray="${k}"><line x1="${f(X)}" y1="${f(Y)}" x2="${W / 2}" y2="${H / 2}"/>${star4(mx, my, 7)}</g>`;
  }).join('');
  return `
    <div class="cz-temple ${c.arcana}">
      <nav class="cz-groups" aria-label="${tx('pickCard')}">
        ${GROUPS.map((g) => `<button type="button" class="${g === grp ? 'on' : ''} ${g.cards.some((x) => state.focus.has(x.id)) ? 'focus' : ''}" data-group="${g.key}" aria-pressed="${g === grp}">${esc(g.key === 'major' ? T.major : T.suit[g.key])}</button>`).join('')}
      </nav>
      <nav class="cz-strip" aria-label="${tx('pickCard')}">
        ${grp.cards.map((m) => `<button type="button" class="cz-pick ${m.id === state.card ? 'on' : ''} ${state.focus.has(m.id) ? 'focus' : ''}" data-pick="${m.id}" aria-label="${esc(cardName(m.id))}" ${m.id === state.card ? 'aria-current="true"' : ''}>${thumb(m.id)}<small>${shortNum(m)}</small></button>`).join('')}
      </nav>
      <div class="cz-hall">
        <svg class="cz-rays" viewBox="0 0 ${W} ${H}" aria-hidden="true"><defs>${SVG_DEFS}</defs>${lines}</svg>
        <div class="cz-altar">
          ${altarSVG()}
          <button type="button" class="cz-step prev" data-step="-1" aria-label="${tx('prev')}" ${i === 0 ? 'disabled' : ''}>‹</button>
          <button type="button" class="cz-big" data-card="${state.card}" aria-label="${tx('viewCard')}">${thumb(state.card)}</button>
          <button type="button" class="cz-step next" data-step="1" aria-label="${tx('next')}" ${i === ORDER.length - 1 ? 'disabled' : ''}>›</button>
        </div>
        ${keys.map((k) => {
          const d = a.domains[k], [x, y] = posOf(c.id, k);
          return `<button type="button" class="cz-dom d-${k} ${state.domain === k ? 'on' : ''}" style="--x:${x}%;--y:${y}%" data-domain="${k}" aria-pressed="${state.domain === k}">
            <span class="cz-medal">${icon(k)}</span><span class="cz-dk">${domLabel(c.id, k)}</span><b>${esc(L(d.title))}</b></button>`;
        }).join('')}
      </div>
      <div class="cz-title">
        <div class="cz-eyebrow">${c.num} · ${esc(cardName(c.id))}${state.focus.has(c.id) ? ` · ${tx('drawn')}` : ''}</div>
        <h2>${esc(L(a.name))}</h2>
        <div class="cz-alt">${esc(en() ? a.name.zh : a.name.en)}</div>
        <i class="cz-div" aria-hidden="true"></i>
        <p class="cz-drive"><b>${tx('drive')}</b>${esc(L(a.drive))}</p>
      </div>
      <section class="cz-panel cz-domain" aria-live="polite">${domainHTML()}</section>
      <section class="cz-sides">
        <div class="cz-panel cz-side light"><h4>${icon('sun')}${tx('light')}</h4><div>${L(a.light).map((w) => `<span>${esc(w)}</span>`).join('')}</div></div>
        <div class="cz-panel cz-side shadow"><h4>${icon('moon')}${tx('shadow')}</h4><div>${L(a.shadow).map((w) => `<span>${esc(w)}</span>`).join('')}</div></div>
      </section>
      <section class="cz-panel cz-states">
        <h4>${tx('states')}</h4>
        <div class="cz-gauge" role="radiogroup" aria-label="${tx('states')}">
          ${Object.keys(T.stateKeys).map((k) => `<button type="button" role="radio" data-st="${k}" aria-checked="${state.st === k}"><i></i><span>${T.stateKeys[k]}</span></button>`).join('')}
        </div>
        <p class="cz-sttext" aria-live="polite">${esc(L(a.states[state.st]))}</p>
      </section>
      <div class="cz-links">
        <button class="plate sm" type="button" data-card="${state.card}">${tx('viewCard')}</button>
        <button class="plate sm" type="button" data-toastro="${state.card}">${tx('toAstro')}</button>
        <button class="plate sm" type="button" data-graph="${state.card}">${tx('toGraph')}</button>
      </div>
      <p class="cz-note">${tx('templeNote')}</p>
    </div>`;
}
function domainHTML() {
  const d = ARCH[state.card].domains[state.domain];
  return `<div class="cz-dhead"><span class="cz-medal sm">${icon(state.domain)}</span><div><div class="cz-kind k-${d.kind}">${tx('kinds')[d.kind]}</div><h3>${esc(L(d.title))}</h3></div></div><p>${esc(L(d.text))}</p>`;
}

function setCard(id, dir = 0) {
  if (!ARCH[id] || id === state.card) return;
  state.card = id;
  deps?.audio?.click();
  const body = $('.cz-body');
  const sx = body.querySelector('.cz-strip')?.scrollLeft || 0;
  body.innerHTML = templeHTML();
  const strip = body.querySelector('.cz-strip');
  strip.scrollLeft = sx;
  strip.querySelector('.on')?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', inline: 'center', block: 'nearest' });
  if (!reduced) {
    gsap.fromTo(body.querySelector('.cz-big'), { x: dir * 40, opacity: 0, rotationY: dir * 18 }, { x: 0, opacity: 1, rotationY: 0, duration: 0.6, ease: 'expo.out' });
    gsap.fromTo(body.querySelectorAll('.cz-dom, .cz-ray'), { opacity: 0 }, { opacity: 1, duration: 0.5, ease: 'power2.out', stagger: 0.04, clearProps: 'opacity' });
    gsap.fromTo(body.querySelectorAll('.cz-title > *'), { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.5, ease: 'power3.out', stagger: 0.04 });
  }
}
function step(d) {
  const i = ORDER.findIndex((m) => m.id === state.card) + d;
  if (i >= 0 && i < ORDER.length) setCard(ORDER[i].id, d);
}

function switchView(view, opts = {}) {
  if (view === 'sky' && state.view !== 'sky') SK().now();   // 每次切进来都从此刻开始
  state.view = view;
  if (opts.card && ARCH[opts.card]) state.card = opts.card;
  if (opts.sel !== undefined) state.sel = opts.sel;
  render();
  const body = $('.cz-body');
  body.scrollTop = 0;
  if (view === 'temple') body.querySelector('.cz-strip .on')?.scrollIntoView({ inline: 'center', block: 'nearest' });
  if (!reduced) gsap.fromTo(body.firstElementChild, { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.5, ease: 'power3.out' });
}

function onClick(e) {
  const t = e.target;
  if (t.closest('[data-close]')) return closeCosmos();
  if (t.closest('.cz-gate')) { gateTl?.progress(1); return; }
  const v = t.closest('[data-view]'); if (v) { deps?.audio?.click(); return switchView(v.dataset.view); }
  const gr = t.closest('[data-graph]'); if (gr) { deps?.audio?.click(); G().setCenter(gr.dataset.graph); return switchView('graph'); }
  const as = t.closest('[data-astro]'); if (as) { deps?.audio?.click(); const [type, key] = as.dataset.astro.split(':'); return switchView('astro', { sel: { type, key } }); }
  if (state.view === 'graph' && G().onClick(e)) return;
  if (state.view === 'sky' && SK().onClick(e)) return;
  const n = t.closest('[data-type]'); if (n) return select(n.dataset.type, n.dataset.key);
  const go = t.closest('[data-temple]'); if (go) { deps?.audio?.click(); return switchView('temple', { card: go.dataset.temple }); }
  const ta = t.closest('[data-toastro]'); if (ta) { deps?.audio?.click(); return switchView('astro', { sel: nodeOfCard(ta.dataset.toastro) }); }
  const pk = t.closest('[data-pick]'); if (pk) { const a = ORDER.findIndex((m) => m.id === state.card), b = ORDER.findIndex((m) => m.id === pk.dataset.pick); return setCard(pk.dataset.pick, Math.sign(b - a)); }
  const gp = t.closest('[data-group]');
  if (gp) {
    const g = GROUPS.find((x) => x.key === gp.dataset.group);
    if (g === groupOf(state.card)) return;
    const to = g.cards.find((x) => state.focus.has(x.id)) || g.cards[0];
    return setCard(to.id, Math.sign(ORDER.indexOf(to) - ORDER.findIndex((m) => m.id === state.card)));
  }
  const sp = t.closest('[data-step]'); if (sp) return step(+sp.dataset.step);
  const dm = t.closest('[data-domain]');
  if (dm) {
    state.domain = dm.dataset.domain;
    deps?.audio?.click();
    root.querySelectorAll('.cz-dom').forEach((b) => { const on = b.dataset.domain === state.domain; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    root.querySelectorAll('.cz-ray').forEach((g) => g.classList.toggle('on', g.dataset.ray === state.domain));
    const box = $('.cz-domain'); box.innerHTML = domainHTML();
    if (!reduced) gsap.fromTo(box.children, { y: 8, opacity: 0 }, { y: 0, opacity: 1, duration: 0.4, ease: 'power3.out', stagger: 0.04 });
    if (innerWidth < 900) box.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'nearest' });
    return;
  }
  const st = t.closest('[data-st]');
  if (st) {
    state.st = st.dataset.st;
    deps?.audio?.click();
    root.querySelectorAll('[data-st]').forEach((b) => b.setAttribute('aria-checked', b.dataset.st === state.st));
    $('.cz-sttext').textContent = L(ARCH[state.card].states[state.st]);
    return;
  }
  const cb = t.closest('[data-card]');
  if (cb) deps?.openCard?.(cb.dataset.card, cb.querySelector('.cz-thumb') || cb, cb.dataset.pos || archName(cb.dataset.card), !!cb.dataset.rev);
}

/* ════════ 开启神秘之门：牌缘光线延展 → 背景暗化 → 星环展开（可跳过，减少动效时直接淡入） ════════ */
function playGate() {
  const svg = $('.cz-svg');
  if (reduced || !svg) return;
  const gate = document.createElement('div');
  gate.className = 'cz-gate';
  gate.innerHTML = '<i></i>';
  root.prepend(gate);
  gate.dataset.skip = tx('gateSkip');
  const rings = svg.querySelectorAll('.cz-line, .cz-sign path, .cz-decan path');
  gateTl = gsap.timeline({ onComplete() { gate.remove(); gateTl = null; svg.querySelectorAll('[style]').forEach((x) => x.removeAttribute('style')); } });
  gateTl.fromTo(gate.querySelector('i'), { scale: 0.05, opacity: 1 }, { scale: 3.2, opacity: 0, duration: 1.6, ease: 'expo.out' }, 0)
    .fromTo(gate, { opacity: 1 }, { opacity: 0, duration: 0.6 }, 1.0)
    .fromTo(svg, { scale: 0.6, rotation: -40, opacity: 0 }, { scale: 1, rotation: 0, opacity: 1, duration: 1.8, ease: 'expo.out', transformOrigin: '50% 50%' }, 0.25)
    .fromTo(rings, { opacity: 0 }, { opacity: 1, duration: 0.8, stagger: { each: 0.012, from: 'random' } }, 0.5)
    .fromTo(svg.querySelectorAll('.cz-planet'), { scale: 0, transformOrigin: '50% 50%' }, { scale: 1, duration: 0.7, ease: 'back.out(2)', stagger: 0.07 }, 1.1)
    .fromTo($('.cz-info'), { opacity: 0, x: 30 }, { opacity: 1, x: 0, duration: 0.7, ease: 'power3.out' }, 1.3);
}

/* ════════ 入口 ════════ */
/**
 * @param o.view   'astro' | 'temple' | 'graph' | 'sky'
 * @param o.node   知识星座以哪个节点为中心（牌 ID，或 'sign:aries' / 'planet:mars' / 'element:fire'）
 * @param o.card   原型神殿打开哪张大牌
 * @param o.focus  本次抽到的牌（id 数组），在天体仪和神殿里标出
 * @param o.gate   是否播放「开启神秘之门」过渡
 * @param o.houses 黄道十二宫牌阵：[{ card, name, reversed }] × 12，按宫位顺序；不传且带 focus 时清空
 * @param o.openCard(id, el, posText)  打开牌义大图（由 main.js 提供）
 */
export function openCosmos(o = {}) {
  if (!root) build();
  deps = { ...deps, ...o };
  if (o.focus) state.focus = new Set(o.focus);
  if (o.houses !== undefined) state.houses = o.houses?.length === 12 ? o.houses : null;
  else if (o.focus) state.houses = null;
  if (o.card && ARCH[o.card]) state.card = o.card;
  if (o.node) G().setCenter(o.node);
  state.view = o.view || state.view;
  state.sel = o.view === 'astro' && o.focus?.length ? null : (o.sel !== undefined ? o.sel : state.sel);
  const wasOpen = !root.hidden;
  render();
  document.body.classList.add('in-cosmos');
  root.hidden = false;
  $('.cz-body').scrollTop = 0;
  if (state.view === 'temple') $('.cz-strip .on')?.scrollIntoView({ inline: 'center', block: 'nearest' });
  if (o.gate && state.view === 'astro') return playGate();
  if (!wasOpen && !reduced) {
    gsap.fromTo(root, { opacity: 0 }, { opacity: 1, duration: 0.4 });
    gsap.fromTo($('.cz-body').firstElementChild, { opacity: 0, y: 18 }, { opacity: 1, y: 0, duration: 0.6, ease: 'power3.out' });
  }
}
export function closeCosmos() {
  if (!root || root.hidden) return;
  gateTl?.kill(); gateTl = null;
  deps?.audio?.close?.();
  const done = () => { root.hidden = true; gsap.set(root, { clearProps: 'opacity' }); document.body.classList.remove('in-cosmos'); deps?.onClose?.(); };
  if (reduced) done(); else gsap.to(root, { opacity: 0, duration: 0.25, onComplete: done });
}
export const isCosmosOpen = () => !!root && !root.hidden;
export const hasArchetype = (id) => !!ARCH[id];
export const archetypeName = (id) => archName(id);
export function relabelCosmos() { if (isCosmosOpen()) render(); }
// 校验用：36 旬齐全且不重复
export const COSMOS_CHECK = { decans: DECANS.length, unique: new Set(DECANS.map((d) => d.i)).size };
