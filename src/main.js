import './style.css';
import { gsap } from 'gsap';
import { CARDS, CARDS_EN, SPREADS, SPREADS_EN, GRID, artSrc, cardById, loreOf } from './cards.js';
import { createParticles } from './particles.js';
import { createAudio } from './audio.js';
import { lightsHTML } from './lights.js';
import { startDepth, stopDepth } from './depth.js';
import { BILI, INSET, onInsetChange, toyQr, textIsSafe, saveToAlbum, sharePic, canAppShare, canAppSave } from './bili.js';
import { Q, onQuality, setQualityPick, tickFps } from './perf.js';
import { renderShare } from './share.js';
import { dailyFate, recordDaily, streak, drawnToday, collect, collected } from './journal.js';
import { t, getLang, setLang, titleCase } from './i18n.js';
import { sayStage, hush, setEnabled as setNaiwa } from './naiwa.js';
import { openGame, closeGame, isGameOpen, relabelGame } from './game.js';
import { inCrisis, loadSafety } from './safety.js';
import { layers } from './reading.js';
import { loadPositions, positionText } from './positions.js';

/* ════════ 语言 ════════ */
const isEn = () => getLang() === 'en';
const spreadText = (key) => (isEn() ? SPREADS_EN[key] : SPREADS[key]);
const posName = (i) => spreadText(S.key).positions[i];
const cardName = (d) => (isEn() ? titleCase(d.en) : d.zh);
const cardText = (d) => (isEn() ? { ...d, ...CARDS_EN[d.id] } : d);
const lore = (d) => loreOf(d.id, isEn());
// 奶蛙的低语：原有一句 + lore.js 里的三句，每张抽到的牌固定随机一句（解读、详情、分享图保持一致）
function whisperOf(c) {
  if (c.wi == null) c.wi = Math.floor(rand() * 4);
  const pool = [cardText(c.data).whisper, ...(lore(c.data)?.whispers || [])];
  return pool[c.wi % pool.length];
}

/* ════════ 基础 ════════ */
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
// 牌的基准尺寸：GPU 按这个尺寸 × 设备像素比生成图层纹理，再缩放显示。
// 22 张牌同时在场，尺寸过大会吃掉几百 MB 显存（iOS 超限会直接杀掉页面）。
// 取「画质档位上限」和「这块屏幕上牌最大会显示多宽」中较小的那个；每次开新一轮抽牌时重算。
// 桌面上没被选中的牌另用一个小尺寸 DECK：它们在牌堆 / 扇形里最大也只有一百多像素宽，
// 按揭示尺寸生成图层纯属浪费。被选中的那张才切换成 BASE（见 pick 里的 grow）。
let BASE = 360, DECK = 170;
function updateBase() {
  const small = Math.min(innerWidth, innerHeight) <= 760;
  BASE = Math.min(Q.p.base, small ? 260 : 360);
  DECK = Math.min(BASE, small ? 110 : 170);
  document.documentElement.style.setProperty('--card-w', `${BASE}px`);
  document.documentElement.style.setProperty('--deck-w', `${DECK}px`);
}
const baseOf = (c) => (c.el.classList.contains('deck') ? DECK : BASE);
updateBase();
const TAU = Math.PI * 2;
const BACK = `${import.meta.env.BASE_URL}back.webp`;
const UI = (f) => `${import.meta.env.BASE_URL}ui/${f}`;
const touch = matchMedia('(pointer: coarse)').matches;

// 图片素材通过 CSS 变量注入，保证相对路径部署时也正确
{
  // 必须转成绝对地址：CSS 变量里的相对 url() 会按“使用它的样式表”解析，
  // 线上样式表在 assets/ 下，相对路径会指到 assets/ui/… 而 404。
  const abs = (u) => new URL(u, document.baseURI).href;
  const r = document.documentElement.style;
  r.setProperty('--plate-img', `url("${abs(UI('plate.webp'))}")`);
  r.setProperty('--divider-img', `url("${abs(UI('divider.webp'))}")`);
  r.setProperty('--back-img', `url("${abs(BACK)}")`);
}

const $ = (s) => document.querySelector(s);
const stage = $('#stage');
const hint = $('#hint');
const intro = $('#intro');
const introFit = $('.intro-fit');
const introKids = () => [...introFit.querySelectorAll('.intro-a > *, .intro-b > *')];
const flash = $('#flash');
const reading = $('#reading');
const readingInner = $('#reading-inner');
const modal = $('#modal');
const btnRestart = $('#restart');
const btnRevealAll = $('#reveal-all');

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const rad = (d) => (d * Math.PI) / 180;
const deg = (r) => (r * 180) / Math.PI;
// mobile：窄屏手机布局；sheet：解读面板从底部升起（手机 + 竖屏平板），否则从右侧滑入
const SHEET_MQ = matchMedia('(max-width: 760px), (orientation: portrait) and (max-width: 1100px)');
const vp = () => ({ W: innerWidth, H: innerHeight, mobile: innerWidth < 760, sheet: SHEET_MQ.matches });
const esc = (s) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rand = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;


const fx = createParticles($('#fx'), { reduced, density: Q.p.dust, dprCap: Q.p.dpr });
const audio = createAudio();

/* ════════ 设置（本地记忆） ════════ */
const CFG_KEY = 'naiwa-tarot-settings';
const CFG = {
  autoDraw: false, autoReveal: false, skipIntro: false, reversed: true, revProb: 40,   // revProb：逆位概率（%）
  deck: 'full',   // full：完整 78 张；major：只用 22 张大阿卡纳
  parallax: true, lights: true, calm: false, sound: !audio.muted, ambient: true,
  naiwa: true,   // 奶蛙气泡：仪式各阶段的低语
};
try { Object.assign(CFG, JSON.parse(localStorage.getItem(CFG_KEY) || '{}')); } catch { /* 无存储时用默认值 */ }
// 当前牌组
const deckCards = () => (CFG.deck === 'major' ? CARDS.filter((c) => c.arcana === 'major') : CARDS);
// 摆在桌上供选择的牌数：大屏摆满整副，平板 / 横屏 56 张，手机 44 张，低画质 33 张。
// 牌组先整体洗乱，再取最上面的若干张——每一张被选中的概率仍然相同
function fanCount(total) {
  const { W, H } = vp();
  let n = W >= 1100 && H >= 600 ? 78 : W >= 760 ? 56 : 44;
  if (Q.tier === 'low') n = Math.min(n, 33);
  return Math.min(total, n);
}
const revChance = () => (CFG.reversed ? clamp(+CFG.revProb || 0, 0, 100) / 100 : 0);
const saveCfg = () => { try { localStorage.setItem(CFG_KEY, JSON.stringify(CFG)); } catch { /* 忽略 */ } };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
addEventListener('pointerdown', audio.unlock, { passive: true });
addEventListener('keydown', audio.unlock);
if (import.meta.env.DEV) Object.assign(window, { __audio: audio, __gsap: gsap });

const S = {
  phase: 'intro',     // intro → dealing → pick → gather → reveal → done
  key: null,
  spread: null,
  chronicleId: null,  // 这次解读已经收进手记的那一条
  note: '',           // 解读面板里写的感想（草稿，跟着会话保存）
  question: '',
  cards: [],          // 全部 22 张（洗好顺序）
  picked: [],
  slots: [],
  readingOpen: false,
  busy: false,
  modalCard: null,
  auto: false,       // 一键抽牌进行中
  skipping: false,   // 快进洗牌中
};

function applySpeed() {
  gsap.globalTimeline.timeScale(S.skipping ? 8 : (reduced || CFG.calm ? 1.6 : 1));
}
applySpeed();

/* ════════ 预加载牌面 ════════
   首页先把带宽让给字体与首屏；入场动画结束、浏览器空闲时再后台预载 22 张牌面。
   翻牌前 reveal() 会再确认该张已解码，所以即使没预载完也不会翻出空白。 */
function preload(srcs) {
  srcs.forEach((src) => {
    const img = new Image();
    img.decoding = 'async';
    img.src = src;
  });
}
const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 300));
setTimeout(() => idle(() => preload([UI('frame-sm.webp')]), { timeout: 3000 }), 1800);

/* ════════ 背景法阵 ════════ */
function buildSigil() {
  $('#sigil').innerHTML = `<img src="${UI('starchart.webp')}" alt="" draggable="false">`;
  const spin = gsap.to('#sigil img', { rotation: 360, duration: 240, repeat: -1, ease: 'none' });
  return {
    spin,
    speed(v, d = 1) { gsap.to(spin, { timeScale: v, duration: d, ease: 'power2.inOut', overwrite: true }); },
  };
}
const sigil = buildSigil();

/* ════════ 画质档位（见 perf.js） ════════ */
onQuality(() => {
  fx.setQuality(Q.p.dust, Q.p.dpr);
  sigil.spin.paused(!Q.p.spin);
  if (S.phase !== 'intro' && !Q.p.mb) motionBlur(false);
  syncQualityUI();
});
gsap.ticker.add(() => tickFps(performance.now()));
{
  const sx = gsap.quickTo('#sigil', 'x', { duration: 1.6, ease: 'power3' });
  const sy = gsap.quickTo('#sigil', 'y', { duration: 1.6, ease: 'power3' });
  addEventListener('pointermove', (e) => {
    sx((e.clientX / innerWidth - 0.5) * -24);
    sy((e.clientY / innerHeight - 0.5) * -24);
  }, { passive: true });
}

/* ════════ 首页 ════════ */
let heroTl;
// 标题逐字拆分（入场动画按字错落）
function renderTitle() {
  const split = (el, txt) => { el.innerHTML = [...txt].map((ch) => `<span class="ch">${ch === ' ' ? '&nbsp;' : ch}</span>`).join(''); };
  split($('.title .t1'), t('titleSmall'));
  split($('.title .t2'), t('titleBig'));
}
function renderSpreads() {
  $('#spreads').innerHTML = Object.keys(SPREADS).filter((k) => SPREADS[k].home).map((k) => {
    const s = spreadText(k);
    return `
    <button class="spread-btn" type="button" data-spread="${k}"><span class="sb-in">
      <span class="pips" style="--n:${s.positions.length}">${s.positions.map((_, i) => `<i style="--i:${i}"></i>`).join('')}</span>
      <b class="plate">${s.name}</b><small>${s.sub.replace(/^(.+?) · /, '<span class="n">$1 · </span>')}</small>
    </span></button>`;
  }).join('');
}
function buildIntro() {
  renderTitle();
  renderSpreads();
  $('#spreads').addEventListener('click', (e) => {
    const b = e.target.closest('[data-spread]');
    if (b) { audio.unlock(); audio.click(); start(b.dataset.spread); }
  });
  // 输入法选字时的回车不算（Safari 选字那一下 isComposing 已经是 false，只能看 keyCode 229）
  $('#question').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) start('three'); });

  // 悬浮小牌：不断翻面展示不同的牌
  const hc = $('#hero-card');
  hc.innerHTML = `<div class="hc-inner">
    <div class="hc-face hc-back"><img src="${BACK}" alt=""></div>
    <div class="hc-face hc-front"><img alt=""><img class="hc-frame" src="${UI('frame-sm.webp')}" alt=""></div></div>`;
  const inner = hc.querySelector('.hc-inner');
  const front = hc.querySelector('.hc-front img');
  let idx = Math.floor(rand() * CARDS.length);
  front.src = artSrc(CARDS[idx].id);
  // 牌在 -2 ~ -14px 之间浮动；影子固定在原地，牌越高影子越小越淡
  gsap.fromTo(hc, { y: -2 }, { y: -14, duration: 2.6, ease: 'sine.inOut', yoyo: true, repeat: -1 });
  gsap.fromTo('.hero-shadow', { scaleX: 1, scaleY: 1, opacity: 1 }, { scaleX: 0.66, scaleY: 0.75, opacity: 0.45, duration: 2.6, ease: 'sine.inOut', yoyo: true, repeat: -1 });
  gsap.to(hc, { rotation: 2, duration: 3.4, ease: 'sine.inOut', yoyo: true, repeat: -1 });
  heroTl = gsap.timeline({ repeat: -1, delay: 1.6 })
    .to(inner, { rotationY: 180, duration: 1.2, ease: 'power3.inOut' })
    .to(inner, { rotationY: 360, duration: 1.2, ease: 'power3.inOut' }, '+=2.2')
    .add(() => {
      gsap.set(inner, { rotationY: 0 });
      idx = (idx + 1 + Math.floor(rand() * 5)) % CARDS.length;
      front.src = artSrc(CARDS[idx].id);
    }, '+=0.9');
}

function introIn() {
  document.body.classList.add('is-intro');
  intro.style.visibility = 'visible';
  intro.classList.remove('gone');
  const kids = introKids();
  gsap.set(kids, { clearProps: 'all' });
  const tl = gsap.timeline();
  tl.from('.hero-wrap', { y: 40, opacity: 0, scale: 0.8, duration: 1.2, ease: 'expo.out' })
    .from('.eyebrow', { opacity: 0, letterSpacing: '1.2em', duration: 1.2, ease: 'expo.out' }, 0.1)
    .from('.title-rule', { opacity: 0, scaleX: 0.2, duration: 1.2, ease: 'expo.out' }, 0.5)
    .from('.title .ch', {
      yPercent: 70, opacity: 0, filter: 'blur(14px)', rotationX: -60,
      duration: 1.1, ease: 'expo.out', stagger: 0.06,
    }, 0.2)
    .from(['.lede', '.question'], { y: 20, opacity: 0, duration: 0.9, ease: 'power3.out', stagger: 0.1 }, 0.6)
    .from('.spread-btn', { y: 30, opacity: 0, scale: 0.94, duration: 0.9, ease: 'expo.out', stagger: 0.08 }, 0.8)
    .from('.auto-toggle', { y: 30, opacity: 0, duration: 0.9, ease: 'expo.out' }, 0.96)
    .add(() => { if (S.phase === 'intro' && careEl.hidden) sayStage('opening'); }, 1.8);
  heroTl?.play();
  return tl;
}

async function introOut() {
  heroTl?.pause();
  await gsap.to(introKids(), {
    y: -24, opacity: 0, filter: 'blur(10px)', duration: 0.55, ease: 'power2.in', stagger: 0.04,
  });
  intro.classList.add('gone');
  intro.style.visibility = 'hidden';
  document.body.classList.remove('is-intro');
}

/* ════════ 提示文字 ════════ */
let hintText = '';
let hintFn = null;
function hintBy(fn) { hintFn = fn; setHint(fn ? fn() : ''); }
function setHint(t) {
  if (t === hintText) return;
  hintText = t;
  gsap.to(hint, {
    opacity: 0, y: -6, duration: 0.2, ease: 'power1.in', overwrite: true,
    onComplete() {
      hint.textContent = hintText;
      gsap.fromTo(hint, { opacity: 0, y: 6 }, { opacity: 1, y: 0, duration: 0.5, ease: 'power3.out' });
    },
  });
}

/* ════════ 卡牌 DOM ════════ */
// 正面三层：插画（随视差移动）→ 边框（静止，SVG 蒙版只露出窗口外一圈）→ 编号铭牌（悬停显示）
// 光源数量随画质档位：桌面全部，手机只留最大的几个；大图详情至少保留 4 个
const lightCount = (size) => (size === 'full' ? Math.max(4, Q.p.lights) : Math.max(3, Q.p.lights));
// 牌框金属上的星芒点（相对牌框图 0~1），倾斜时高光扫过哪里，哪里就亮（参考 holo-card-3d 的「框上星芒」）
const FRAME_GLINTS = [
  [0.500, 0.036, 1.0], [0.047, 0.074, 0.7], [0.953, 0.074, 0.7], [0.500, 0.948, 0.9],
  [0.062, 0.381, 0.55], [0.938, 0.381, 0.55], [0.098, 0.800, 0.6], [0.902, 0.800, 0.6],
];
const frameFx = (frameSrc) => `
      <div class="foil foil-iri" style="--fm:url('${frameSrc}')"></div>
      <div class="foil foil-gloss" style="--fm:url('${frameSrc}')"></div>
      ${FRAME_GLINTS.map(([x, y, s], i) => `<i class="glint" style="--gx:${x};--gy:${y};--gs:${s};--gd:${(i * 0.73) % 4}s"></i>`).join('')}`;

const frontLayers = (id, size = 'sm') => `
  <div class="layers">
    <div class="art-wrap"><img class="art" src="${artSrc(id, size)}" alt="" draggable="false">${lightsHTML(id, lightCount(size))}</div>
    <div class="frame-wrap"><img class="frame" src="${UI(size === 'full' ? 'frame.webp' : 'frame-sm.webp')}" alt="" draggable="false">${frameFx(UI('frame-sm.webp'))}</div>
    <div class="plates" aria-hidden="true">
      <span class="plate pl-num"><b>${cardById(id).num}</b></span>
      <span class="plate pl-name"><b>${cardById(id).en}</b></span>
    </div>
  </div>`;

if (import.meta.env.DEV) window.__front = (id) => frontLayers(id, 'full');

function makeCard(data) {
  const el = document.createElement('div');
  el.className = 'card deck';   // deck：小尺寸、无 3D 图层，选中时去掉
  el.innerHTML = `
    <div class="aura"></div>
    <div class="lift">
      <div class="tilt"><div class="inner">
        <div class="face back"><img src="${BACK}" alt="" draggable="false"></div>
        <div class="face front"></div>
      </div></div>
      ${Q.p.mb ? `<img class="mb mbx" src="${UI('back-blur-x.webp')}" alt="" draggable="false">
      <img class="mb mby" src="${UI('back-blur-y.webp')}" alt="" draggable="false">` : ''}
    </div>`;
  const c = {
    el, data,
    inner: el.querySelector('.inner'),
    tilt: el.querySelector('.tilt'),
    aura: el.querySelector('.aura'),
    backFace: el.querySelector('.face.back'),
    mbx: el.querySelector('.mbx'),
    mby: el.querySelector('.mby'),
    bx: 0, by: 0, px: null, py: null,
    reversed: false, revealed: false, busy: false, slot: -1, fan: -1,
  };
  el.addEventListener('click', () => onCardClick(c));
  return c;
}

/* ════════ 视差：鼠标悬停 / 手机陀螺仪 ════════ */
const tilts = new Set();
const gyro = { x: 0, y: 0, on: false, base: null };

function attachTilt(host, tiltEl, max = 12) {
  gsap.set(tiltEl, { '--px': 0, '--py': 0 });
  const rx = gsap.quickTo(tiltEl, 'rotationX', { duration: 0.7, ease: 'power3' });
  const ry = gsap.quickTo(tiltEl, 'rotationY', { duration: 0.7, ease: 'power3' });
  const qx = gsap.quickTo(tiltEl, '--px', { duration: 0.7, ease: 'power3' });
  const qy = gsap.quickTo(tiltEl, '--py', { duration: 0.7, ease: 'power3' });
  const t = {
    host, hovering: false,
    set(px, py) {
      if (!CFG.parallax) { px = 0; py = 0; }
      ry(px * max); rx(-py * max); qx(px); qy(py);
    },
  };
  host.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || host.dataset.tilt !== 'on') return;
    t.hovering = true;
    const r = host.getBoundingClientRect();
    t.set(clamp(((e.clientX - r.left) / r.width) * 2 - 1, -1, 1), clamp(((e.clientY - r.top) / r.height) * 2 - 1, -1, 1));
  });
  host.addEventListener('pointerleave', () => { t.hovering = false; t.set(gyro.x, gyro.y); });
  tilts.add(t);
  return t;
}

function onOrient(e) {
  if (e.beta == null || e.gamma == null) return;
  if (!gyro.base) gyro.base = { b: e.beta, g: e.gamma };
  // 基准缓慢跟随，手机换个姿势握也会自动回中
  gyro.base.b += (e.beta - gyro.base.b) * 0.008;
  gyro.base.g += (e.gamma - gyro.base.g) * 0.008;
  gyro.x = clamp((e.gamma - gyro.base.g) / 18, -1, 1);
  gyro.y = clamp((e.beta - gyro.base.b) / 18, -1, 1);
  for (const t of tilts) if (t.host.dataset.tilt === 'on' && !t.hovering) t.set(gyro.x, gyro.y);
}
function enableGyro() {
  if (gyro.on || !touch || !('DeviceOrientationEvent' in window)) return;
  gyro.on = true;
  // 先挂监听（安卓等无需授权的浏览器直接生效），iOS 再弹授权框
  addEventListener('deviceorientation', onOrient);
  const D = window.DeviceOrientationEvent;
  if (typeof D.requestPermission === 'function') D.requestPermission().catch(() => {});
}
addEventListener('pointerdown', enableGyro, { passive: true });
if (import.meta.env.DEV) Object.assign(window, { __S: S, __gyro: gyro, __tilts: tilts });

/* ════════ 运动模糊 ════════
   预烘焙了牌背的横向 / 纵向模糊贴图；每帧根据牌在“自身坐标系”里的速度，
   交叉淡入对应方向的模糊层。只改 opacity，不触发重排，也不用实时滤镜。 */
const MB = { on: false };
function mbTick() {
  if (!MB.on) return;
  const dt = gsap.ticker.deltaRatio(60) || 1;
  for (const c of S.cards) {
    if (c.revealed || c.busy || !c.mbx) continue;
    const x = gsap.getProperty(c.el, 'x'), y = gsap.getProperty(c.el, 'y');
    if (c.px === null) { c.px = x; c.py = y; continue; }
    const dx = (x - c.px) / dt, dy = (y - c.py) / dt;
    c.px = x; c.py = y;
    const th = rad(gsap.getProperty(c.el, 'rotation'));
    const cos = Math.cos(th), sin = Math.sin(th);
    const lx = dx * cos + dy * sin;          // 牌自身的横向速度
    const ly = -dx * sin + dy * cos;         // 牌自身的纵向速度
    const w = baseOf(c) * gsap.getProperty(c.el, 'scale');
    const tx = clamp((Math.abs(lx) / w - 0.04) * 3.4, 0, 1);
    const ty = clamp((Math.abs(ly) / w - 0.04) * 3.4, 0, 1);
    const nbx = c.bx + (tx - c.bx) * 0.45, nby = c.by + (ty - c.by) * 0.45;
    if (Math.abs(nbx - c.bx) + Math.abs(nby - c.by) < 0.004 && tx === 0 && ty === 0 && c.bx < 0.01 && c.by < 0.01) continue;
    c.bx = nbx < 0.01 ? 0 : nbx; c.by = nby < 0.01 ? 0 : nby;
    c.mbx.style.opacity = c.bx.toFixed(3);
    c.mby.style.opacity = c.by.toFixed(3);
    // 牌背只在模糊层接近不透明时才淡出：中间阶段两层都半透明会叠出透明感，透出背后的牌位框
    const m = Math.max(c.bx, c.by);
    c.backFace.style.opacity = (1 - clamp((m - 0.6) / 0.4, 0, 1) * 0.9).toFixed(3);
  }
}
gsap.ticker.add(mbTick);
function motionBlur(on) {
  MB.on = on && !reduced && Q.p.mb;
  if (!MB.on) for (const c of S.cards) {
    c.bx = c.by = 0; c.px = c.py = null;
    if (!c.mbx) continue;
    c.mbx.style.opacity = 0; c.mby.style.opacity = 0; c.backFace.style.opacity = '';
  }
}

function shuffled(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/* ════════ 布局几何 ════════ */
function deckScale() {
  const { W, H } = vp();
  return clamp(Math.min(W * 0.17, H * 0.16), 96, 170) / DECK;
}

// 牌河：所有牌排成一条比屏幕宽的长河，左右拨动时流过；正中那张抬起放大，点它就选中。
// 不管桌上摆多少张，每张露出的宽度都一样（旧的扇形在 78 张时每张只剩一条边）。
// d = 牌序号 - 当前偏移（RIV.off），d = 0 是正中那张
function riverGeom() {
  const { W, H, mobile } = vp();
  const fw = mobile ? clamp(W * 0.19, 62, 88) : clamp(Math.min(W * 0.078, H * 0.14), 64, 116);
  const fh = fw * 1.5;
  const sp = fw * (mobile ? 0.3 : 0.44);   // 相邻两张的中心距：电脑上每张露出约一半，手机上窄一些、多看到几张
  const gap = fw * (mobile ? 0.8 : 0.9);    // 正中那张两侧额外让出的宽度（放大后不被邻牌压住）
  const lift = fh * 0.26;
  const sink = fh * 0.2;                    // 河的两端往下沉，像一道弧
  // 两端的牌下沉又斜着，最低点也要留在屏幕里
  const y0 = H - (mobile ? Math.max(30, H * 0.035) : 30) - INSET.b - fh / 2 - sink - fh * 0.06;
  const half = W / 2;
  const xAt = (d) => half + sp * d + gap * Math.tanh(d / 1.1);
  const posAt = (d) => {
    const x = xAt(d), u = (x - half) / half;   // 屏幕左右边缘为 ±1
    const e = Math.exp((-d * d) / 0.8);        // 越靠近正中越接近 1
    return {
      x, y: y0 + u * u * sink - lift * e, rotation: u * 8,
      scale: (fw / DECK) * (1 + 0.14 * e),
      opacity: clamp((1.06 - Math.abs(u)) / 0.2, 0, 1),   // 两端淡出
    };
  };
  return { fw, fh, sp, top: y0 - fh / 2 - lift, bottom: H, posAt, xAt };
}

function pickSlotGeom(n) {
  const { W, mobile } = vp();
  const f = riverGeom();
  const y0 = (mobile ? 62 : 80) + INSET.t;
  const y1 = f.top - (mobile ? 30 : 46);
  const availH = Math.max(80, y1 - y0);
  const gap = mobile ? 12 : 28;
  // 张数多时分两排（凯尔特十字 10 张、马蹄 7 张……），排间留出标签的高度
  const rows = n > (mobile ? 4 : 6) ? 2 : 1;
  const per = Math.ceil(n / rows);
  const rgap = mobile ? 22 : 34;
  let h = Math.min((availH - rgap * (rows - 1)) / rows, mobile ? 230 : 340);
  let w = h / 1.5;
  const maxW = (W * 0.92 - gap * (per - 1)) / per;
  if (w > maxW) { w = maxW; h = w * 1.5; }
  const cy = y0 + availH / 2;
  return Array.from({ length: n }, (_, i) => {
    const r = Math.floor(i / per), k = i - r * per, cnt = Math.min(per, n - r * per);
    return { x: W / 2 + (k - (cnt - 1) / 2) * (w + gap), y: cy + (r - (rows - 1) / 2) * (h + rgap), w, h };
  });
}


// 揭示布局：默认按牌阵的十字 / 横排摆放；若改成一行横排能让牌明显更大
// （横屏手机、手机上解读面板打开时只剩上半屏），就改用横排，牌名标签照常跟着牌位
function revealSlotGeom() {
  const grid = GRID[S.key];
  const ring = SPREADS[S.key].ring;
  const a = slotGeomFor(grid, ring);
  if (grid.length < 4) return a;
  // 备选：按牌位顺序排成 1～3 排；明显更大时才用（牌名标签照常跟着牌位，横放的牌改回竖放）
  let best = null;
  for (const rows of [1, 2, 3]) {
    if (rows > 1 && grid.length < rows * 2) continue;
    const per = Math.ceil(grid.length / rows);
    const g = grid.map((_, i) => {
      const r = Math.floor(i / per), k = i - r * per, cnt = Math.min(per, grid.length - r * per);
      return [k - (cnt - 1) / 2, r - (rows - 1) / 2, false];
    });
    const b = slotGeomFor(g);
    if (!best || b[0].w > best[0].w) best = b;
  }
  // 优先保留牌阵本身的形状（十字、马蹄、凯尔特十字）；只有牌被挤得太小、或排成几排能大一倍时才改排
  const small = a[0].w < (vp().mobile ? 56 : 72);
  // 排成一圈的牌阵（黄道十二宫）只在牌太小时才改排
  if (ring) return small && best[0].w > a[0].w * 1.15 ? best : a;
  return (small && best[0].w > a[0].w * 1.15) || best[0].w > a[0].w * 2 ? best : a;
}
function slotGeomFor(g, ring = false) {
  const { W, H, mobile, sheet } = vp();
  // 手机顶部的状态文字到 75px 左右，牌位从它下面开始（竖向排的牌阵贴顶时不压字）
  const area = { x0: INSET.l, x1: W - INSET.r, y0: (mobile ? 80 : 76) + INSET.t, y1: H - (mobile ? 34 : 44) - INSET.b };
  if (S.readingOpen) {
    if (sheet) area.y1 = H * 0.44 - 4;
    else area.x1 = W - Math.min(440, W * 0.38);
  }
  // 按外接框排版：牌阵可以不对称（凯尔特十字右侧那一列），坐标也可以是小数
  const xs = g.map(([x]) => x), ys = g.map(([, y]) => y);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const spanX = maxX - minX, spanY = maxY - minY;
  // 一圈的牌阵不显示牌下标签，牌可以挨得更紧
  const sx = ring ? 1.08 : 1.14;
  const label = ring ? 0 : mobile ? 40 : 54;   // 标签两行：位置 + 牌名
  const byW = ((area.x1 - area.x0) * 0.92) / (spanX * sx + 1);
  // 行距至少要容得下牌下方的标签，否则上一排的标签会被下一排的牌盖住
  let sy = ring ? 1.06 : 1.16, w = 0;
  for (let k = 0; k < 3; k++) {
    const byH = ((area.y1 - area.y0 - label) * 0.94) / ((spanY * sy + 1) * 1.5);
    w = Math.min(byW, byH, mobile ? 260 : 330);
    if (spanY === 0 || ring) break;
    sy = Math.max(1.16, 1 + (label + 10) / (w * 1.5));
  }
  const h = w * 1.5;
  const cx = (area.x0 + area.x1) / 2 - ((minX + maxX) / 2) * w * sx;
  const cy = (area.y0 + area.y1) / 2 - label / 2 - ((minY + maxY) / 2) * h * sy;
  return g.map(([gx, gy, cross]) => ({ x: cx + gx * w * sx, y: cy + gy * h * sy, w, h, rot: cross ? 90 : 0, ring }));
}

/* ════════ 流程 ════════ */
(window.requestIdleCallback || ((f) => setTimeout(f, 1500)))(() => loadSafety());
// 问题里有危机内容：先停下仪式，平实地提醒一句，去留由用户决定（返回 true = 继续）
const careEl = $('#care');
let careDone = null;
function careFirst() {
  const from = document.activeElement;
  hush();
  $('#care-lead').textContent = t('careLead');
  $('#care-text').textContent = t('careText');
  $('#care-stop').textContent = t('careStop');
  $('#care-go').textContent = t('careGo');
  careEl.hidden = false;
  gsap.fromTo(careEl, { opacity: 0 }, { opacity: 1, duration: 0.3, overwrite: true });
  $('#care-body').focus({ preventScroll: true });   // 不直接落在按钮上：按着回车进来时不会误触
  return new Promise((resolve) => {
    careDone = (go) => {
      careDone = null;
      gsap.to(careEl, { opacity: 0, duration: 0.25, overwrite: true, onComplete() { careEl.hidden = true; gsap.set(careEl, { clearProps: 'opacity' }); } });
      if (!go) {
        $('#question').value = '';
        // 从牌阵面板进来时原来的按钮已经收起，焦点回到打开面板的入口
        (from !== document.body && from.getClientRects().length ? from : $('#more-link')).focus({ preventScroll: true });
      }
      resolve(go);
    };
  });
}
$('#care-stop').addEventListener('click', () => careDone?.(false));
$('#care-go').addEventListener('click', () => careDone?.(true));
careEl.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') careDone?.(false);
  if (e.key !== 'Tab') return;
  e.preventDefault();   // 只有两个按钮，Tab 在它们之间来回
  $(document.activeElement === $('#care-stop') || (e.shiftKey && document.activeElement !== $('#care-go')) ? '#care-go' : '#care-stop').focus();
});
// 能离开这一屏的问题（手记、分享图）：危机内容不带出去
const keepableQuestion = () => (inCrisis(S.question) ? '' : S.question);

async function start(key) {
  if (S.busy || S.phase !== 'intro' || !careEl.hidden) return;
  if (inCrisis($('#question').value) && !(await careFirst())) return;
  S.busy = true;
  S.key = key;
  S.spread = SPREADS[key];
  S.question = $('#question').value.trim();
  S.phase = 'dealing';
  S.fate = key === 'daily' ? dailyFate(deckCards().map((c) => c.id)) : null;
  S.replay = !!(S.fate && S.fate.drawn);   // 今天已经抽过：快速重放到揭示
  S.auto = CFG.autoDraw || S.replay;
  hush();
  await introOut();
  hintBy(() => t(S.replay ? 'hDailyAgain' : S.auto ? 'hShuffleAuto' : 'hShuffle'));
  if (!S.replay && !CFG.skipIntro) sayStage('shuffle');
  buildDeck();                       // 牌背立即可用；牌面在后台预载，翻牌前再确认
  motionBlur(true);
  if (CFG.skipIntro || S.replay) setSkipping(true);
  else { btnSkip.hidden = false; gsap.fromTo(btnSkip, { opacity: 0 }, { opacity: 1, duration: 0.5 }); }
  await dealIn();
  await shuffleAnim();
  buildSlots();
  await fanOut();
  fanReady(true);
  setSkipping(false);
  S.busy = false;
  btnRestart.hidden = false;
  gsap.fromTo(btnRestart, { opacity: 0 }, { opacity: 1, duration: 0.6 });
  if (S.auto) autoPick();
}

function setSkipping(on) {
  S.skipping = on;
  btnSkip.hidden = true;
  applySpeed();
}

// 一键抽牌：命运之手依次替你抽牌
async function autoPick() {
  hintBy(() => t('hAutoPick'));
  while (S.phase === 'pick' && S.picked.length < S.slots.length) {
    await wait(CFG.calm ? 380 : 700);
    if (S.phase !== 'pick') break;
    const rest = S.cards.filter((c) => c.slot < 0);
    const idx = Math.floor(rand() * rest.length);
    setHot(idx);
    await wait(CFG.calm ? 420 : 640);
    if (S.phase !== 'pick') break;
    pick(rest[idx]);
  }
}

function buildDeck() {
  updateBase();   // 画质可能在上一轮中途被自动下调，新一轮按新档位建牌
  stage.innerHTML = '';
  // 洗牌时就锁定每张牌的顺序与朝向：之后选哪张、何时翻开，都不会改变它本来的正逆
  const p = revChance();
  S.cards = shuffled(deckCards()).slice(0, fanCount(deckCards().length)).map((d) => Object.assign(makeCard(d), { reversed: rand() < p }));
  // 牌面只预载摆出来的这几张（今日一签再加上注定的那张）
  preload([...S.cards.map((c) => artSrc(c.data.id)), ...(S.fate ? [artSrc(S.fate.id)] : [])]);
  S.picked = [];
  const { W, H } = vp();
  const s = deckScale();
  S.cards.forEach((c, i) => {
    stage.appendChild(c.el);
    gsap.set(c.el, {
      x: W / 2 + (rand() - 0.5) * 200, y: H + 300, scale: s, rotation: (rand() - 0.5) * 60, zIndex: i + 1,
    });
    attachTilt(c.el, c.tilt);
  });
}

function stackPos(i) {
  const { W, H } = vp();
  return { x: W / 2, y: H / 2 - i * 0.6, rotation: (rand() - 0.5) * 4 };
}

function dealIn() {
  const tl = gsap.timeline();
  const each = Math.min(0.028, 1.1 / S.cards.length);   // 张数多时总时长封顶
  const every = Math.max(1, Math.round(S.cards.length / 24));
  S.cards.forEach((c, i) => {
    tl.to(c.el, { ...stackPos(i), duration: 0.9, ease: 'expo.out' }, i * each);
    if (i % every === 0) tl.add(() => audio.deal(), i * each + 0.06);
  });
  tl.to(fx.state, { glow: 0.6, duration: 0.6, yoyo: true, repeat: 1 }, 0);
  return tl;
}

function shuffleAnim() {
  const { W, H } = vp();
  const cx = W / 2, cy = H / 2;
  const rx = Math.min(W * 0.36, 440), ry = Math.min(H * 0.24, 230);
  const n = S.cards.length;
  const base = deckScale();
  const tl = gsap.timeline();

  // 1. 漩涡展开
  tl.add(() => sigil.speed(16, 1.2), 0);
  tl.add(() => audio.shuffle(0.05 + n * 0.012 + 0.75 + 1.15 + 0.7), 0);
  tl.to(fx.state, { vortex: 1, duration: 1.1, ease: 'power2.in' }, 0);
  tl.to('#sigil', { opacity: 0.85, duration: 1 }, 0);
  const place = (c, i, t) => {
    const a = (i / n) * TAU + t * TAU * 1.15 - Math.PI / 2;
    const depth = Math.sin(a);                   // -1 远 ~ 1 近
    return {
      x: cx + Math.cos(a) * rx,
      y: cy + depth * ry,
      rotation: deg(a) + 90,
      scale: base * (0.86 + 0.2 * (depth + 1) / 2),
      zIndex: Math.round(100 + depth * 50),
    };
  };
  S.cards.forEach((c, i) => {
    const p = place(c, i, 0);
    tl.to(c.el, { x: p.x, y: p.y, rotation: p.rotation, scale: p.scale, duration: 0.75, ease: 'power3.out' }, 0.05 + i * 0.012);
    tl.set(c.el, { zIndex: p.zIndex }, 0.05 + i * 0.012);
  });
  // 2. 绕轨道旋转
  const orbit = { t: 0 };
  const t0 = 0.05 + n * 0.012 + 0.75;
  tl.to(orbit, {
    t: 1, duration: 1.15, ease: 'power1.inOut',
    onUpdate() { S.cards.forEach((c, i) => gsap.set(c.el, place(c, i, orbit.t))); },
  }, t0);
  // 3. 收拢回牌堆
  const t1 = t0 + 1.15;
  const order = shuffled(S.cards.map((_, i) => i));
  S.cards.forEach((c, i) => {
    const k = order[i];
    tl.to(c.el, { ...stackPos(k), scale: base, duration: 0.6, ease: 'power3.inOut' }, t1 + k * 0.012);
    tl.set(c.el, { zIndex: k + 1 }, t1 + k * 0.012 + 0.3);
  });
  tl.add(() => sigil.speed(1, 1.6), t1);
  tl.to(fx.state, { vortex: 0, duration: 1.2, ease: 'power2.out' }, t1);
  tl.to('#sigil', { opacity: 0.5, duration: 1.4 }, t1);
  // 4. 鸽尾洗牌
  const t2 = t1 + 0.6 + n * 0.012 + 0.05;
  const dw = DECK * base;
  const sorted = S.cards.slice().sort((a, b) => gsap.getProperty(a.el, 'zIndex') - gsap.getProperty(b.el, 'zIndex'));
  for (let r = 0; r < 1; r++) {
    const left = sorted.filter((_, i) => i % 2 === 0);
    const right = sorted.filter((_, i) => i % 2 === 1);
    const tt = t2 + r * 0.9;
    tl.add(() => audio.riffle(8, 0.2), tt);
    tl.add(() => audio.riffle(22, 0.5), tt + 0.38);
    tl.to(left.map((c) => c.el), { x: cx - dw * 0.6, rotation: -10, duration: 0.32, ease: 'power3.out', stagger: 0.004 }, tt);
    tl.to(right.map((c) => c.el), { x: cx + dw * 0.6, rotation: 10, duration: 0.32, ease: 'power3.out', stagger: 0.004 }, tt);
    tl.to(sorted.map((c) => c.el), {
      x: cx, rotation: () => (rand() - 0.5) * 4, duration: 0.42, ease: 'power3.inOut', stagger: { each: 0.012, from: 'end' },
    }, tt + 0.38);
  }
  tl.add(() => fx.burst(cx, cy, { count: 50, power: 0.6 }), '-=0.1');
  return tl;
}

function buildSlots() {
  S.slots = S.spread.positions.map((_, i) => {
    const el = document.createElement('div');
    el.className = 'slot';
    el.innerHTML = `<span class="ghost-frame"></span><span class="label"></span>`;
    stage.insertBefore(el, stage.firstChild);
    const slot = { el, i, card: null };
    renderSlotLabel(slot);
    return slot;
  });
  const geo = pickSlotGeom(S.slots.length);
  S.slots.forEach((s, i) => {
    const g = geo[i];
    gsap.set(s.el, { x: g.x, y: g.y, width: g.w, height: g.h, xPercent: -50, yPercent: -50 });
  });
}

// 牌位标签：位置名；翻开后加上牌名与逆位小标
function renderSlotLabel(slot) {
  const c = slot.card;
  slot.el.querySelector('.label').innerHTML = posName(slot.i)
    + (c ? `<em>${cardName(c.data)}${c.reversed ? `<small>${t('revTag')}</small>` : ''}</em>` : '');
}

function fanOut() {
  const cards = S.cards.slice().sort((a, b) => gsap.getProperty(a.el, 'zIndex') - gsap.getProperty(b.el, 'zIndex'));
  S.cards = cards;
  const f = riverGeom();
  const tl = gsap.timeline();
  tl.add(() => audio.fan(), 0);
  // 从偏右几张的位置铺开，随后缓缓流回正中，让人一眼看出这条河是能拨动的
  const mid = Math.floor((cards.length - 1) / 2);
  RIV.off = S.auto || reduced ? mid : Math.min(cards.length - 1, mid + 5);
  cards.forEach((c, i) => {
    c.fan = i;
    gsap.set(c.el, { zIndex: riverZ(i - RIV.off) });
    tl.to(c.el, { ...f.posAt(i - RIV.off), duration: 1.0, ease: 'expo.out' }, Math.min(Math.abs(i - RIV.off), 14) * 0.03);
  });
  tl.fromTo(S.slots.map((s) => s.el), { opacity: 0, scale: 0.9 }, {
    opacity: 1, scale: 1, duration: 0.8, ease: 'expo.out', stagger: 0.08,
  }, 0.3);
  tl.add(() => {
    S.phase = 'pick';
    updatePickHint();
    if (!S.auto) sayStage('pick');
    cards.forEach((c) => c.el.classList.add('in-fan'));
  }, 0.6);
  return tl;
}

/* ════════ 牌河选牌 ════════
   拖动 / 滑动 / 滚轮 / ←→ 键让牌河流动，松手带惯性并停在整张上；正中那张抬起，
   点它（或按回车）选中；点别的牌，那张会先流到正中。位置由 quickTo 实时跟随。 */
const RIV = { off: 0, ready: false, drag: null, tw: null, wheelT: 0, mouse: false };
const FAN = RIV;   // 旧名字：重新开始时会重置
const fanRest = () => S.cards.filter((c) => c.slot < 0);
const riverZ = (d) => 250 - Math.min(240, Math.round(Math.abs(d) * 3));   // 越靠近正中越在上；选中飞走的牌在 300 以上
const riverHot = () => clamp(Math.round(RIV.off), 0, Math.max(0, fanRest().length - 1));

function fanApply() {
  const rest = fanRest();
  if (!rest.length) return;
  const f = riverGeom();
  const hot = riverHot();
  rest.forEach((c, i) => {
    c.fan = i;
    const d = i - RIV.off;
    const p = f.posAt(d);
    if (c.q) { c.q.x(p.x); c.q.y(p.y); c.q.r(p.rotation); c.q.s(p.scale); c.q.o(p.opacity); }
    else gsap.to(c.el, { ...p, duration: 0.5, ease: 'power3.out', overwrite: 'auto' });
    c.el.classList.toggle('hot', RIV.ready && i === hot && Math.abs(d) < 0.35);
    c.el.style.zIndex = riverZ(d);
    c.el.style.pointerEvents = p.opacity < 0.05 ? 'none' : '';
  });
}
// 流到第 i 张（带缓动）；没有选中动作，只是让它停在正中
function riverTo(i, dur = 0.55) {
  const n = fanRest().length;
  if (!n) return;
  const to = clamp(Math.round(i), 0, n - 1);
  const prev = riverHot();
  RIV.tw?.kill();
  RIV.tw = gsap.to(RIV, {
    off: to, duration: reduced ? Math.min(dur, 0.25) : dur, ease: 'power3.out', onUpdate: fanApply,
    onComplete() { RIV.tw = null; fanApply(); },
  });
  if (to !== prev) audio.hover(to);
}
const setHot = (i) => riverTo(i);   // 一键抽牌用
function fanReady(on) {
  RIV.ready = on;
  RIV.drag = null;
  RIV.tw?.kill(); RIV.tw = null;
  document.body.classList.toggle('picking', on);
  for (const c of fanRest()) {
    if (on) {
      const o = { duration: 0.32, ease: 'power3' };
      c.q = { x: gsap.quickTo(c.el, 'x', o), y: gsap.quickTo(c.el, 'y', o), r: gsap.quickTo(c.el, 'rotation', o), s: gsap.quickTo(c.el, 'scale', o), o: gsap.quickTo(c.el, 'opacity', o) };
    } else if (c.q) {
      gsap.killTweensOf(c.el, 'x,y,rotation,scale,opacity');
      c.q = null;
      c.el.classList.remove('hot');
    }
  }
  if (on) {
    fanApply();
    const mid = Math.floor((fanRest().length - 1) / 2);
    if (!S.auto && Math.round(RIV.off) !== mid) riverTo(mid, 1.6);
  }
}
// 指针下是哪张牌（按 x 找最近的一张；不在牌河那一带就返回 -1）
function fanIndexAt(px, py) {
  const rest = fanRest();
  if (!rest.length) return -1;
  const f = riverGeom();
  if (py < f.top - 10) return -1;
  let best = -1, bd = Infinity;
  const lo = Math.max(0, Math.floor(RIV.off) - 30), hi = Math.min(rest.length - 1, Math.ceil(RIV.off) + 30);
  for (let i = lo; i <= hi; i++) {
    const dist = Math.abs(f.xAt(i - RIV.off) - px);
    if (dist < bd) { bd = dist; best = i; }
  }
  return bd < f.fw * 0.75 ? best : -1;
}
const fanActive = () => S.phase === 'pick' && RIV.ready && !S.auto && S.picked.length < S.slots.length;
const inRiverBand = (e) => e.clientY >= riverGeom().top - 24 && !e.target.closest?.('button, a, input, textarea, .reading, .modal, .settings, .naiwa');

addEventListener('pointerdown', (e) => {
  if (!fanActive() || e.button > 0 || !inRiverBand(e)) return;
  RIV.tw?.kill(); RIV.tw = null;
  RIV.mouse = e.pointerType === 'mouse';
  RIV.drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, off0: RIV.off, moved: false, hist: [[e.clientX, performance.now()]] };
});
addEventListener('pointermove', (e) => {
  const g = RIV.drag;
  if (!g || e.pointerId !== g.id || !fanActive()) return;
  const dx = e.clientX - g.x0;
  if (!g.moved && Math.abs(dx) < 7) return;
  g.moved = true;
  const n = fanRest().length;
  const prev = riverHot();
  // 拉过两头时有阻尼
  let off = g.off0 - dx / riverGeom().sp;
  if (off < 0) off *= 0.35; else if (off > n - 1) off = n - 1 + (off - (n - 1)) * 0.35;
  RIV.off = off;
  g.hist.push([e.clientX, performance.now()]);
  if (g.hist.length > 6) g.hist.shift();
  fanApply();
  if (riverHot() !== prev) audio.hover(riverHot());
}, { passive: true });
addEventListener('pointerup', (e) => {
  const g = RIV.drag;
  if (!g || e.pointerId !== g.id) return;
  RIV.drag = null;
  if (!fanActive()) return;
  if (!g.moved) {
    // 轻点：点正中那张就选它，点别的就先让它流到正中
    const i = fanIndexAt(e.clientX, e.clientY);
    if (i < 0) return;
    if (i === riverHot() && Math.abs(RIV.off - i) < 0.35) pick(fanRest()[i]);
    else riverTo(i);
    return;
  }
  // 松手：按最后几帧的速度带一点惯性，停在整张上
  const [x1, t1] = g.hist[g.hist.length - 1], [x0, t0] = g.hist[0];
  const v = t1 - t0 > 0 ? -((x1 - x0) / (t1 - t0)) * 1000 / riverGeom().sp : 0;   // 张 / 秒
  const fling = clamp(v * 0.28, -18, 18);
  riverTo(RIV.off + fling, clamp(0.45 + Math.abs(fling) * 0.06, 0.45, 1.3));
});
addEventListener('pointercancel', () => { if (RIV.drag) { RIV.drag = null; riverTo(RIV.off); } });
addEventListener('wheel', (e) => {
  if (!fanActive()) return;
  const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
  if (!d) return;
  RIV.tw?.kill(); RIV.tw = null;
  const n = fanRest().length;
  const prev = riverHot();
  RIV.off = clamp(RIV.off + (d * (e.deltaMode === 1 ? 16 : 1)) / (riverGeom().sp * 2.2), 0, n - 1);
  fanApply();
  if (riverHot() !== prev) audio.hover(riverHot());
  clearTimeout(RIV.wheelT);
  RIV.wheelT = setTimeout(() => riverTo(RIV.off, 0.35), 140);
}, { passive: true });
addEventListener('keydown', (e) => {
  if (!fanActive()) return;
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    e.preventDefault();
    riverTo(riverHot() + (e.key === 'ArrowLeft' ? -1 : 1), 0.4);
  } else if ((e.key === 'Enter' || e.key === ' ') && document.activeElement?.tagName !== 'INPUT') {
    e.preventDefault();
    pick(fanRest()[riverHot()]);
  }
});

function updatePickHint() {
  hintBy(() => {
    const left = S.slots.length - S.picked.length;
    if (!left) return t('hPicked');
    return S.auto ? t('hAutoPick') : t('hPick')(left, posName(S.picked.length));
  });
}

function onCardClick(c) {
  if (S.phase === 'pick' && c.slot < 0) { if (!FAN.ready) pick(c); return; }
  if (S.phase === 'reveal' && !c.revealed) return reveal(c);
  if (c.revealed && !c.busy) return openModal(c);
}

// 换掉一张牌的正面（每日一签用）
function setFace(card, data) {
  card.data = data;
  const front = card.el.querySelector('.face.front');
  front.setAttribute('aria-label', `${data.zh} · ${titleCase(data.en)}`);
  front.innerHTML = `${frontLayers(data.id)}<div class="sheen"></div><div class="glare"></div>`;
}

function pick(c) {
  if (S.picked.length >= S.slots.length) return;
  c.el.classList.remove('in-fan', 'chosen', 'hot');   // 清掉高亮抬起，否则落位后整张牌会高出牌位
  if (c.q) { gsap.killTweensOf(c.el, 'x,y,rotation,scale,opacity'); c.q = null; }
  gsap.set(c.el, { opacity: 1 });
  c.el.style.pointerEvents = '';
  c.slot = S.picked.length;
  S.picked.push(c);
  if (S.fate) {
    // 今日一签是特例：同一台设备同一天固定同一张牌，所以在选中时把那张牌换到手上
    const fated = S.cards.find((x) => x.data.id === S.fate.id);
    if (fated && fated !== c) [c.data, fated.data] = [fated.data, c.data];
    else if (!fated) c.data = cardById(S.fate.id);   // 注定的牌不在桌面上的 22 张里：直接换到手上
    c.reversed = S.fate.drawn ? S.fate.reversed : S.fate.revRoll < revChance();
  }
  c.el.classList.toggle('reversed', c.reversed);
  // grow：从桌面的小尺寸换成揭示用的大尺寸，同时按比例改 scale，画面上大小不跳
  const sc = gsap.getProperty(c.el, 'scale');
  c.el.classList.remove('deck');
  gsap.set(c.el, { scale: sc * DECK / BASE });
  c.wi = Math.floor(rand() * 4);   // 低语也在此时定下，刷新恢复后保持同一句
  setFace(c, c.data);   // 牌面只给选中的牌生成：没选中的牌永远不会翻开，省掉它们的正面图层

  // 余下的牌合拢：后面的牌往前补一位，下一张正好流到正中
  RIV.tw?.kill(); RIV.tw = null;
  RIV.off = clamp(Math.round(RIV.off), 0, Math.max(0, fanRest().length - 1));
  fanApply();

  // 飞向牌位（x/y 不同缓动 → 弧线轨迹）
  const slot = S.slots[c.slot];
  const g = pickSlotGeom(S.slots.length)[c.slot];
  const s = g.w / BASE;
  gsap.set(c.el, { zIndex: 300 + c.slot });
  // 牌位层在牌之上（为了让标签不被遮住），所以牌飞过去之前先把目标框收掉，否则框会画在飞行中的牌上面
  slot.el.classList.add('incoming');
  audio.pick();
  const tl = gsap.timeline();
  tl.to(c.el, { x: g.x, duration: 0.85, ease: 'power2.inOut' }, 0)
    .to(c.el, { y: g.y, duration: 0.85, ease: 'back.inOut(1.4)' }, 0)
    .to(c.el, { rotation: 0, duration: 0.85, ease: 'power3.inOut' }, 0)
    .to(c.el, { scale: s * 1.12, duration: 0.5, ease: 'power2.out' }, 0)
    .to(c.el, { scale: s, duration: 0.35, ease: 'power2.in' }, 0.5)
    .add(() => {
      slot.el.classList.add('filled');
      audio.land();
      fx.burst(g.x, g.y + g.h / 2, { count: 26, power: 0.45 });
      gsap.fromTo(c.aura, { opacity: 0.8 }, { opacity: 0, duration: 0.8 });
    }, 0.82);

  updatePickHint();
  if (S.picked.length === S.slots.length) {
    S.phase = 'gather';
    tl.add(() => afterPick(), '+=0.15');
  }
}

async function afterPick() {
  fanReady(false);
  const rest = S.cards.filter((c) => c.slot < 0);
  rest.forEach((c) => c.el.classList.remove('in-fan'));
  gsap.to(rest.filter((c) => +gsap.getProperty(c.el, 'opacity') < 1).map((c) => c.el), { opacity: 1, duration: 0.3 });
  const { W, H } = vp();
  audio.gather();
  if (!S.replay) sayStage('gather');
  loadPositions(S.picked.map((c) => c.data.id));
  // 剩余牌收拢并沉没
  await gsap.timeline()
    .to(rest.map((c) => c.el), { x: W / 2, rotation: 0, duration: 0.5, ease: 'power3.in', stagger: { each: 0.01, from: 'edges' } })
    .to(rest.map((c) => c.el), { y: H + 300, opacity: 0, duration: 0.6, ease: 'power3.in', stagger: 0.008 }, '-=0.15');
  rest.forEach((c) => c.el.remove());
  S.cards = S.picked.slice();
  motionBlur(false);
  S.phase = 'reveal';
  saveSession();
  await layoutReveal(0.9);
  S.picked.forEach((c) => c.el.classList.add('revealable'));
  hintBy(() => t(S.picked.length > 1 ? 'hRevealMany' : 'hRevealOne'));
  if (S.auto || CFG.autoReveal) {
    hintBy(() => t('hRevealing'));
    gsap.delayedCall(0.5, revealAll);
  } else if (S.picked.length > 1) {
    btnRevealAll.hidden = false;
    gsap.fromTo(btnRevealAll, { opacity: 0, x: 10 }, { opacity: 1, x: 0, duration: 0.5 });
  }
}

function layoutReveal(d = 0.8) {
  const geo = revealSlotGeom();
  const tl = gsap.timeline();
  const compact = geo[0].w < 84 || geo[0].ring;   // 排成一圈时标签会压到邻牌，收起
  tl.to(stage.querySelectorAll('.slot .label'), { opacity: compact ? 0 : 1, duration: 0.3 }, 0);
  S.slots.forEach((s, i) => {
    const g = geo[i];
    s.el.classList.toggle('cross', !!g.rot);   // 横放的牌位：目标框转 90°，标签隐藏（被压在下面的牌位标签里写明）
    tl.to(s.el, { x: g.x, y: g.y, width: g.w, height: g.h, duration: d, ease: 'expo.inOut' }, i * 0.04);
  });
  S.picked.forEach((c) => {
    const g = geo[c.slot];
    tl.to(c.el, { x: g.x, y: g.y, scale: g.w / BASE, rotation: g.rot, duration: d, ease: 'expo.inOut' }, c.slot * 0.04);
  });
  return tl;
}

function flashAt(x, y, size) {
  gsap.fromTo(flash, { x, y, scale: size / 300, opacity: 0.95 }, { scale: (size / 300) * 3, opacity: 0, duration: 1.1, ease: 'power2.out' });
}

function reveal(c) {
  if (c.busy || c.revealed) return Promise.resolve();
  const art = c.el.querySelector('.art');
  if (!art.complete) {
    c.busy = true;
    art.decode().catch(() => {}).finally(() => { c.busy = false; reveal(c); });
    return Promise.resolve();
  }
  c.busy = true;
  c.el.classList.remove('revealable');
  const g = revealSlotGeom()[c.slot];
  const s = g.w / BASE;
  const dark = c.data.dark;
  const colors = dark ? ['#c2334f', '#7a1d36', '#e9d39a', '#ff7a5c', '#b39963'] : undefined;
  gsap.set(c.el, { zIndex: 400 });

  const tl = gsap.timeline({
    onComplete() {
      c.busy = false;
      c.revealed = true;
      if (!S.replay) collect(c.data.id);
      if (S.key === 'daily' && !S.replay) recordDaily(c.data.id, c.reversed);
      c.el.classList.add('revealed');
      c.el.dataset.tilt = 'on';
      gsap.set(c.el, { zIndex: 300 + c.slot });
      saveSession();
      if (!S.replay) {
        const first = S.picked.filter((x) => x.revealed).length === 1;
        const left = S.picked.some((x) => !x.revealed);
        if (c.data.dark && left) sayStage('revealDark');
        else if (first && left) sayStage('reveal');
      }
      onRevealed();
    },
  });
  tl.add(() => audio.charge(0.5), 0)
    .add(() => audio.flip(), 0.5)
    .add(() => audio.reveal(dark), 0.9)
    .to(c.aura, { opacity: 1, scale: 1.15, duration: 0.5, ease: 'power2.in' }, 0)
    .to(c.el, { y: g.y - g.h * 0.05, duration: 0.5, ease: 'power2.out' }, 0)
    .fromTo(c.tilt, { rotationZ: -1.5 }, { rotationZ: 1.5, duration: 0.05, repeat: 7, yoyo: true, ease: 'none' }, 0.12)
    .to(c.tilt, { rotationZ: 0, duration: 0.08 }, 0.56)
    .to(c.inner, { rotationY: 180, duration: 0.95, ease: 'power3.inOut' }, 0.5)
    .to(c.el, { scale: s * 1.14, duration: 0.48, ease: 'power2.out' }, 0.5)
    .add(() => {
      flashAt(g.x, g.y, g.w);
      fx.burst(g.x, g.y, { count: 120, power: clamp(g.w / 180, 0.6, 1.6), colors });
      c.el.classList.add('shine', 'show-plates');
      gsap.delayedCall(2.4, () => c.el.classList.remove('show-plates'));
      if (!reduced && !CFG.calm) gsap.fromTo(stage, { x: 0 }, { x: 3, duration: 0.05, repeat: 5, yoyo: true, ease: 'none', clearProps: 'x' });
    }, 0.9)
    .to(c.el, { scale: s, y: g.y, duration: 0.8, ease: 'expo.out' }, 0.98)
    .to(c.aura, { opacity: 0.22, scale: 1, duration: 1.2, ease: 'power2.out' }, 1.0);

  // 牌位标签换成牌名
  const label = S.slots[c.slot].el.querySelector('.label');
  tl.add(() => {
    gsap.to(label, {
      opacity: 0, duration: 0.2,
      onComplete() {
        S.slots[c.slot].card = c;
        renderSlotLabel(S.slots[c.slot]);
        gsap.to(label, { opacity: 1, duration: 0.4 });
      },
    });
  }, 1.0);
  return tl;
}

function onRevealed() {
  const left = S.picked.filter((c) => !c.revealed).length;
  if (left > 0) return;
  btnRevealAll.hidden = true;
  S.phase = 'done';
  hintBy(() => t(S.key === 'daily' ? 'hDailyDone' : 'hDone'));
  sayStage(S.key === 'daily' ? 'daily' : S.picked.some((c) => c.data.dark) ? 'revealDark' : 'done');
  gsap.delayedCall(0.7, openReading);
}

async function revealAll() {
  btnRevealAll.hidden = true;
  const list = S.picked.filter((c) => !c.revealed && !c.busy);
  for (const c of list) {
    reveal(c);
    await new Promise((r) => setTimeout(r, 420));
  }
}

function placeSigil(d = 1.1) {
  const { W, H, sheet } = vp();
  let cx = W / 2, cy = H / 2;
  if (S.readingOpen) {
    if (sheet) cy = H * 0.22;
    else cx = (W - Math.min(440, W * 0.38)) / 2;
  }
  gsap.to('#sigil', { left: cx, top: cy, duration: d, ease: 'expo.inOut', overwrite: 'auto' });
}

/* ════════ 解读面板 ════════ */
// 这张牌在它的牌位上的解读；还没加载到时用通用牌义
const roleOf = (c) => SPREADS[S.key].roles[c.slot];
function readingText(c) {
  const d = cardText(c.data);
  return positionText(d.id, c.reversed, roleOf(c), isEn()) || (c.reversed ? d.rev : d.up);
}
function readingHTML() {
  return `
    <div class="r-head">
      <div class="r-eyebrow">THE READING</div>
      <h2>${spreadText(S.key).name}</h2>
      ${S.key === 'daily' ? `<p class="r-streak">${t('streak')(Math.max(1, streak()))} · ${t('comeTomorrow')}</p>` : ''}
      ${S.question ? `<p class="r-q">${esc(S.question)}</p>` : ''}
      <i class="rule"></i>
    </div>
    ${S.picked.map((c) => {
      const d = cardText(c.data);
      return `
      <div class="r-item" data-slot="${c.slot}">
        <div class="r-thumb ${c.reversed ? 'rev' : ''}"><img src="${artSrc(d.id)}" alt=""></div>
        <div>
          <div class="r-pos">${posName(c.slot)}<span class="r-pm">${spreadText(S.key).meanings[c.slot]}</span></div>
          <div class="r-name">${cardName(d)}<small>${d.num}${isEn() ? '' : ` · ${d.en}`}</small>
            <span class="badge ${c.reversed ? 'rev' : 'up'}">${t(c.reversed ? 'reversed' : 'upright')}</span></div>
          <p class="r-text">${readingText(c)}</p>
          ${roleOf(c) === 'advice' ? '' : `<p class="r-advice"><b>${t('fAdvice')}</b>${lore(d)[c.reversed ? 'rev' : 'up'].advice}</p>`}
          <p class="r-whisper"><span class="wl">${t('whisper')}</span>${whisperOf(c)}</p>
        </div>
      </div>`;
    }).join('')}
    ${layersHTML()}
    ${chronicleHTML()}
    <div class="r-foot">
      <button class="plate sm" type="button" data-share>${t('share')}</button>
      <button class="plate sm" type="button" data-again>${t('again')}</button>
      <button class="plate sm r-gate" type="button" data-gate>${t('openGate')}</button>
    </div>
    <p class="r-note">${t('disclaimer')}</p>`;
}

// 命运手记：写几句感想，收进本机的手记（src/chronicle.js，IndexedDB，不上传）
function chronicleHTML() {
  return `<section class="r-layer r-chron">
      <h3>${t('rChronicle')}</h3>
      <textarea id="r-note" rows="3" maxlength="4000" placeholder="${esc(t('notePh'))}">${esc(S.note)}</textarea>
      <div class="r-chron-row">
        <button class="plate sm" type="button" data-keep>${t(S.chronicleId ? 'updateNote' : 'keepNote')}</button>
        <span class="r-saved" role="status" aria-live="polite"></span>
        <button class="r-chron-open" type="button" data-chronicle>${t('openChronicle')}</button>
      </div>
      <p class="r-sub">${t('noteLocal')}</p>
    </section>`;
}

// 分层解读：牌与牌之间 → 整体 → 留给你的问题（src/reading.js，模板化，不预测）
function layersHTML() {
  const cards = S.picked.slice().sort((a, b) => a.slot - b.slot);
  const label = (c) => `<b>${posName(c.slot)}</b>${cardName(c.data)}${c.reversed ? `<small>${t('revTag')}</small>` : ''}`;
  const L = layers(cards, spreadText(S.key), isEn(), label);
  const sec = (title, body) => `<section class="r-layer"><h3>${title}</h3>${body}</section>`;
  return [
    L.links.length ? sec(t('rLinks'), L.links.map((l) => `
      <div class="r-link"><div class="r-pair">${l.a}<i>↔</i>${l.b}</div><p>${l.text}</p>
        ${l.notes.map((x) => `<p class="r-sub">${x}</p>`).join('')}</div>`).join('')) : '',
    L.overall.length ? sec(t('rOverall'), `<ul class="r-overall">${L.overall.map((x) => `<li>${x}</li>`).join('')}</ul>`) : '',
    L.questions.length ? sec(t('rQuestions'), `<ul class="r-qs">${L.questions.map((x) => `<li>${x}</li>`).join('')}</ul>`) : '',
    L.note ? `<p class="r-spread-note">${L.note}</p>` : '',
  ].join('');
}

function openReading() {
  if (S.readingOpen) return;
  S.readingOpen = true;
  audio.pad();
  const { sheet } = vp();
  readingInner.innerHTML = readingHTML();
  // 牌位解读通常在收牌时就加载好了；万一还没到，到了再补上
  loadPositions(S.picked.map((c) => c.data.id)).then(() => {
    if (!S.readingOpen) return;
    for (const c of S.picked) {
      const p = readingInner.querySelector(`.r-item[data-slot="${c.slot}"] .r-text`);
      if (p && p.textContent !== readingText(c)) p.textContent = readingText(c);
    }
  });
  reading.hidden = false;
  reading.scrollTop = 0;
  const tl = gsap.timeline();
  tl.fromTo(reading, sheet ? { yPercent: 100 } : { xPercent: 100 }, { xPercent: 0, yPercent: 0, duration: 0.9, ease: 'expo.out' }, 0)
    .from(readingInner.children, { y: 24, opacity: 0, duration: 0.7, ease: 'power3.out', stagger: 0.08 }, 0.25);
  tl.add(layoutReveal(0.9), 0);
  placeSigil(0.9);
}

readingInner.addEventListener('click', (e) => {
  if (e.target.closest('[data-again]')) return restart();
  if (e.target.closest('[data-keep]')) return keepInChronicle(e.target.closest('[data-keep]'));
  if (e.target.closest('[data-chronicle]')) return enterChronicle();
  if (e.target.closest('[data-share]')) return openShare();
  if (e.target.closest('[data-gate]')) {
    // 黄道十二宫：把每一宫抽到的牌带进天体仪，第 n 宫对应第 n 个星座
    const sp = spreadText(S.key);
    const houses = SPREADS[S.key].ring ? S.picked.slice().sort((a, b) => a.slot - b.slot).map((c) => ({ card: c.data.id, name: sp.positions[c.slot], reversed: c.reversed })) : null;
    return enterCosmos({ view: 'astro', focus: S.picked.map((c) => c.data.id), gate: true, houses });
  }
  const item = e.target.closest('.r-item');
  if (item) {
    const c = S.picked.find((x) => x.slot === +item.dataset.slot);
    if (c) openModal(c);
  }
});

/* ════════ 大图弹窗 ════════ */
const modalCard = $('#modal-card');
const modalText = $('#modal-text');
modalCard.innerHTML = `<div class="tilt"><div class="face"></div></div>`;
const modalTilt = modalCard.querySelector('.tilt');
const modalFace = modalCard.querySelector('.face');
modalCard.addEventListener('click', () => modalCard.classList.toggle('show-plates'));
modalCard.dataset.tilt = 'on';
attachTilt(modalCard, modalTilt, 10);

// 正 / 逆位的分项解读：感情 · 事业 · 建议
const facetsHTML = (f) => `
  <dl class="m-facets">
    <dt>${t('fLove')}</dt><dd>${f.love}</dd>
    <dt>${t('fWork')}</dt><dd>${f.work}</dd>
    <dt>${t('fAdvice')}</dt><dd>${f.advice}</dd>
  </dl>`;

function modalHTML(c) {
  const d = cardText(c.data);
  const L = lore(d);
  const mine = c.reversed ? 'rev' : 'up', other = c.reversed ? 'up' : 'rev';
  return `
    <div class="m-num">${d.num} · ${c.posText ?? posName(c.slot)}</div>
    <h3 class="m-title">${cardName(d)} <span class="badge ${c.reversed ? 'rev' : 'up'}">${t(c.reversed ? 'reversed' : 'upright')}</span></h3>
    <div class="m-en">${isEn() ? d.zh : d.en}</div>
    <div class="m-keys">${d.keys.map((k) => `<span>${k}</span>`).join('')}</div>
    <div class="m-sec"><h4>${c.posText ? t(c.reversed ? 'reversed' : 'upright') : t(c.reversed ? 'drawnRev' : 'drawnUp')}</h4><p>${d[mine]}</p>${facetsHTML(L[mine])}</div>
    <div class="m-whisper">${t('whisper')}${whisperOf(c)}</div>
    <div class="m-sec dim"><h4>${t(c.reversed ? 'upright' : 'reversed')}</h4><p>${d[other]}</p>${facetsHTML(L[other])}</div>
    <div class="m-sec m-lore"><h4>${t('mScene')}</h4><p>${L.scene}</p></div>
    ${L.origin ? `<div class="m-sec m-lore"><h4>${t('mOrigin')}</h4><p>${L.origin}</p>
      <p class="m-astro"><b>${t('mAstro')}</b>${L.astro}</p></div>` : ''}
    <div class="m-temple"><button class="plate sm" type="button" data-temple="${d.id}">${t('toTemple')} ›</button>
      <button class="plate sm" type="button" data-tograph="${d.id}">${t('toGraph')} ›</button></div>`;
}

function openModal(c) {
  if (S.modalCard) return;
  S.modalCard = c;
  audio.open();
  const d = c.data;
  modalFace.innerHTML = `${frontLayers(d.id)}<div class="glare"></div>`;
  modalCard.classList.remove('show-plates');
  // 先用小图秒开，再无缝换成高清
  const hi = [artSrc(d.id, 'full'), UI('frame.webp')].map((src) => { const i = new Image(); i.src = src; return i; });
  Promise.all(hi.map((i) => i.decode())).then(() => {
    if (S.modalCard !== c) return;
    ['.art', '.frame'].forEach((sel, k) => { modalFace.querySelector(sel).src = hi[k].src; });
    // 有深度图的牌：高画质下换成 WebGL 深度视差（没有就保持原样）
    startDepth({ id: d.id, artSrc: hi[0].src, depthSrc: `${import.meta.env.BASE_URL}cards/depth/${d.id}.webp`,
      artWrap: modalFace.querySelector('.art-wrap'), tiltEl: modalTilt, reversed: c.reversed });
  }).catch(() => {});
  modalCard.classList.toggle('reversed', c.reversed);
  modalText.innerHTML = modalHTML(c);
  modal.hidden = false;

  const from = c.el.getBoundingClientRect();
  const to = modalCard.getBoundingClientRect();
  gsap.set(c.el, { opacity: 0 });
  gsap.timeline()
    .fromTo('.modal-backdrop', { opacity: 0 }, { opacity: 1, duration: 0.5, ease: 'power2.out' }, 0)
    .fromTo(modalCard, {
      x: from.left + from.width / 2 - (to.left + to.width / 2),
      y: from.top + from.height / 2 - (to.top + to.height / 2),
      scale: from.width / to.width,
    }, { x: 0, y: 0, scale: 1, duration: 0.8, ease: 'expo.out' }, 0)
    .fromTo(modalTilt, { rotationY: -25 }, { rotationY: 0, duration: 1.1, ease: 'expo.out' }, 0)
    .fromTo(modalText.children, { x: 30, opacity: 0 }, { x: 0, opacity: 1, duration: 0.7, ease: 'power3.out', stagger: 0.05 }, 0.15)
    .fromTo('.modal-close', { opacity: 0 }, { opacity: 1, duration: 0.4 }, 0.3);
}

function closeModal() {
  const c = S.modalCard;
  if (!c) return;
  audio.close();
  stopDepth();
  const from = c.el.getBoundingClientRect();
  const to = modalCard.getBoundingClientRect();
  gsap.timeline({
    onComplete() {
      modal.hidden = true;
      gsap.set(c.el, { opacity: 1 });
      gsap.set([modalCard, modalTilt], { clearProps: 'transform' });
      S.modalCard = null;
    },
  })
    .to(modalText.children, { opacity: 0, duration: 0.2 }, 0)
    .to('.modal-backdrop', { opacity: 0, duration: 0.45 }, 0.05)
    .to(modalCard, {
      x: from.left + from.width / 2 - (to.left + to.width / 2),
      y: from.top + from.height / 2 - (to.top + to.height / 2),
      scale: from.width / to.width,
      duration: 0.55, ease: 'expo.inOut',
    }, 0)
    .to(modalTilt, { rotationX: 0, rotationY: 0, duration: 0.4 }, 0);
}

modal.addEventListener('click', (e) => {
  const tg = e.target.closest('[data-tograph]');
  if (tg) {
    closeModal();
    return enterCosmos({ view: 'graph', node: tg.dataset.tograph });
  }
  const tb = e.target.closest('[data-temple]');
  if (tb) {
    const focus = S.picked.length && S.phase !== 'intro' ? S.picked.map((c) => c.data.id) : [];
    closeModal();
    return enterCosmos({ view: 'temple', card: tb.dataset.temple, focus });
  }
  if (e.target.closest('[data-close]') || e.target.classList.contains('modal-body')) closeModal();
});
addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (S.modalCard) closeModal();
  else if (cosmos?.isCosmosOpen()) cosmos.closeCosmos();
  else if (chronicle?.isChronicleOpen()) chronicle.closeChronicle();
  else if (!codexEl.hidden) closeCodex();
});

/* ════════ 每日一签入口 / 图鉴 ════════ */
const codexEl = $('#codex');
/* 首页一屏放下：内容比可用高度高时整体等比缩小（CSS zoom 会参与排版，居中不受影响）。
   先靠各尺寸的紧凑样式尽量放下，这里只兜底；缩到 0.62 还放不下才允许滚动 */
function fitIntro() {
  introFit.style.zoom = '';
  const cs = getComputedStyle(intro);
  const avail = intro.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
  const h = introFit.scrollHeight;
  const z = clamp(avail / h, 0.62, 1);
  if (z < 0.995) introFit.style.zoom = z.toFixed(3);
}
addEventListener('resize', () => requestAnimationFrame(fitIntro));
document.fonts?.ready.then(fitIntro);

function renderHomeExtras() {
  const n = streak(), done = drawnToday();
  $('#daily-name').textContent = t('daily');
  $('#daily-sub').textContent = (done ? t('dailySubDone') : t('dailySubNew')) + (n ? ` · ${t('streak')(n)}` : '');
  $('#daily-btn').classList.toggle('done', done);
  const got = Object.keys(collected()).length;
  $('#codex-link').textContent = t('codexLink')(got, CARDS.length);
  fitIntro();   // 文案长度变了（换语言、连续天数）会影响高度
}
$('#daily-btn').addEventListener('click', () => { audio.unlock(); audio.click(); start('daily'); });

function renderCodex() {
  const col = collected();
  const got = CARDS.filter((c) => col[c.id]).length;
  $('#codex-title').textContent = t('codex');
  $('#codex-progress').textContent = t('codexProgress')(got, CARDS.length);
  $('#codex-streak').textContent = t('codexStreak')(streak());
  $('#codex-hint').textContent = t('codexHint');
  $('#codex-grid').innerHTML = CARDS.map((c) => {
    const n = col[c.id] || 0;
    return `
      <button class="cx-card ${n ? 'got' : 'locked'}" type="button" data-id="${c.id}" ${n ? '' : 'tabindex="-1" aria-disabled="true"'}>
        <span class="cx-thumb">
          <img class="cx-art" src="${artSrc(c.id)}" alt="" loading="lazy">
          <img class="cx-frame" src="${UI('frame-sm.webp')}" alt="" loading="lazy">
          ${n ? `<span class="cx-count">×${n}</span>` : '<span class="cx-q">?</span>'}
        </span>
        <span class="cx-num">${c.num}</span>
        <span class="cx-name">${n ? cardName(c) : '？？？'}</span>
      </button>`;
  }).join('');
  requestAnimationFrame(() => { $('#codex-bar').style.width = `${(got / CARDS.length) * 100}%`; });
}
function openCodex() {
  if (!codexEl.hidden) return;
  audio.unlock(); audio.open();
  if (!panel.hidden) toggleSettings(false);
  renderCodex();
  $('#codex-bar').style.width = '0';
  codexEl.hidden = false;
  codexEl.scrollTop = 0;
  gsap.fromTo(codexEl, { opacity: 0 }, { opacity: 1, duration: 0.4 });
  gsap.fromTo('.codex-head > *', { y: 16, opacity: 0 }, { y: 0, opacity: 1, duration: 0.6, stagger: 0.05, ease: 'power3.out' });
  gsap.fromTo('.cx-card', { y: 24, opacity: 0 }, { y: 0, opacity: 1, duration: 0.6, stagger: 0.025, ease: 'power3.out', delay: 0.1 });
}
function closeCodex() {
  audio.close();
  gsap.to(codexEl, { opacity: 0, duration: 0.25, onComplete() { codexEl.hidden = true; gsap.set(codexEl, { clearProps: 'opacity' }); } });
  renderHomeExtras();
}
$('#codex-btn').addEventListener('click', openCodex);
$('#codex-link').addEventListener('click', openCodex);

/* ════════ 更多牌阵：选择面板 ════════ */
const pickerEl = $('#picker');
// 迷你布局图：按牌阵坐标画小牌位，横放的牌转 90°
function miniLayout(key) {
  const g = GRID[key];
  const xs = g.map(([x]) => x), ys = g.map(([, y]) => y);
  const minX = Math.min(...xs), minY = Math.min(...ys);
  const spanX = Math.max(...xs) - minX, spanY = Math.max(...ys) - minY;
  const BW = 120, BH = 84;
  const u = Math.min(BW / (spanX * 1.15 + 1), BH / ((spanY * 1.15 + 1) * 1.5), 30);
  const ox = (BW - (spanX * 1.15 + 1) * u) / 2, oy = (BH - (spanY * 1.15 + 1) * u * 1.5) / 2;
  return `<span class="mini" aria-hidden="true">${g.map(([x, y, cross], i) => `<i style="left:${ox + (x - minX) * 1.15 * u}px;top:${oy + (y - minY) * 1.15 * u * 1.5}px;width:${u}px;height:${u * 1.5}px${cross ? ';transform:rotate(90deg)' : ''}" data-n="${i + 1}"></i>`).join('')}</span>`;
}
function renderPicker() {
  $('#picker-title').textContent = t('pickerTitle');
  const keys = Object.keys(SPREADS).filter((k) => SPREADS[k].menu);
  // 三张牌的牌阵（经典和原创）单独成组：同样三张牌，换一种问法
  const three = (k) => SPREADS[k].positions.length === 3;
  const group = (title, ks) => `<h3 class="pk-cat">${title}</h3>
      <div class="pk-grid">${ks.map((k) => {
        const sp = spreadText(k);
        const tag = three(k) && SPREADS[k].category === 'original' ? `<em class="pk-tag">${t('tagOriginal')}</em>` : '';
        return `<button class="pk-item" type="button" data-spread="${k}">${miniLayout(k)}
          <b>${sp.name}${tag}</b><small>${t('nCards')(sp.positions.length)} · ${sp.sub.replace(/^.+? · /, '')}</small></button>`;
      }).join('')}</div>`;
  $('#picker-list').innerHTML = group(t('catTraditional'), keys.filter((k) => !three(k) && SPREADS[k].category === 'traditional'))
    + group(t('catThree'), keys.filter(three))
    + group(t('catOriginal'), keys.filter((k) => !three(k) && SPREADS[k].category === 'original'));
}
function openPicker() {
  if (S.busy || S.phase !== 'intro') return;
  audio.unlock(); audio.click();
  renderPicker();
  pickerEl.hidden = false;
  gsap.fromTo(pickerEl, { opacity: 0 }, { opacity: 1, duration: 0.35 });
  gsap.from('#picker .pk-item', { y: 16, opacity: 0, duration: 0.5, ease: 'power3.out', stagger: 0.04 });
}
function closePicker(then) {
  if (pickerEl.hidden) return;
  gsap.to(pickerEl, { opacity: 0, duration: 0.25, onComplete: () => { pickerEl.hidden = true; then?.(); } });
}
$('#more-link').addEventListener('click', openPicker);
pickerEl.addEventListener('click', (e) => {
  if (e.target.closest('[data-close-picker]')) { audio.click(); return closePicker(); }
  const b = e.target.closest('[data-spread]');
  if (b) { audio.click(); closePicker(() => start(b.dataset.spread)); }
});
addEventListener('keydown', (e) => { if (e.key === 'Escape') closePicker(); });

/* ════════ 奶蛙牌局（src/game.js） ════════ */
async function enterGame() {
  if (S.busy || S.phase !== 'intro' || !careEl.hidden) return;
  if (inCrisis($('#question').value) && !(await careFirst())) return;
  S.busy = true;
  S.phase = 'game';
  audio.unlock(); audio.click();
  hush();
  await introOut();
  S.busy = false;
  openGame({ BACK, audio, fx }, async () => {
    S.phase = 'intro';
    S.busy = true;
    await introIn();
    S.busy = false;
  });
}
$('#game-link').addEventListener('click', enterGame);

/* ════════ 天体仪 + 原型神殿（src/cosmos.js） ════════ */
// 叠在最上层（弹窗之下），关掉后回到原来的页面；牌义大图仍用这里的弹窗。
// 原型数据约 100KB，点开时才加载，不拖慢首页
let cosmos = null;
let chronicle = null;   // 命运手记模块，按需加载（applyLang 启动时就会用到，所以声明放在这里）
/* ════════ 命运手记（src/chronicle.js，按需加载） ════════ */
const loadChronicle = async () => (chronicle ??= await import('./chronicle.js'));
const hhmm = (d) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
async function keepInChronicle(btn) {
  if (!S.picked.length || btn.disabled) return;
  audio.click();
  btn.disabled = true;
  const status = readingInner.querySelector('.r-saved');
  try {
    const ch = await loadChronicle();
    const e = await ch.saveEntry({
      id: S.chronicleId, key: S.key, question: keepableQuestion(), note: S.note,
      cards: S.picked.map((c) => ({ id: c.data.id, reversed: c.reversed, slot: c.slot, wi: c.wi })),
    });
    S.chronicleId = e.id;
    saveSession();
    btn.textContent = t('updateNote');
    status.textContent = t('noteSaved')(hhmm(new Date(e.updated)));
  } catch {
    status.textContent = t('noteFail');
  } finally {
    btn.disabled = false;
  }
}
let noteT = 0;
readingInner.addEventListener('input', (e) => {
  if (e.target.id !== 'r-note') return;
  S.note = e.target.value;
  readingInner.querySelector('.r-saved').textContent = '';
  clearTimeout(noteT);
  noteT = setTimeout(saveSession, 400);
});
async function enterChronicle() {
  audio.unlock(); audio.click();
  if (!panel.hidden) toggleSettings(false);
  await loadChronicle();
  chronicle.openChronicle({
    audio,
    onReplay: replayEntry,
    onDelete(id) {   // 删掉的正是这次解读收进的那条：按钮改回「收进手记」
      if (id !== S.chronicleId) return;
      S.chronicleId = null;
      saveSession();
      const b = readingInner.querySelector('[data-keep]');
      if (b) b.textContent = t('keepNote');
      const st = readingInner.querySelector('.r-saved');
      if (st) st.textContent = '';
    },
  });
}
// 回放：把这条手记里的牌原样摆回桌面（全部翻开）并打开解读；不计入图鉴、不算今日一签
async function replayEntry(e) {
  if (S.phase === 'game') return;
  if (S.phase !== 'intro') await restart();
  if (S.busy || S.phase !== 'intro') return;
  S.busy = true;
  hush();
  await introOut();
  restoreSession({ v: 1, key: e.key, question: e.question, cid: e.id, note: e.note, cards: e.cards.map((c) => ({ ...c, revealed: true })) });
  saveSession();
  S.busy = false;
}
$('#chronicle-link').addEventListener('click', () => { if (S.phase === 'intro' && !S.busy) enterChronicle(); });

async function enterCosmos(o) {
  audio.unlock(); audio.open();
  if (!panel.hidden) toggleSettings(false);
  hush();
  cosmos ??= await import('./cosmos.js');
  cosmos.openCosmos({
    ...o, audio,
    openCard(id, el, posText, reversed = false) {
      const data = CARDS.find((c) => c.id === id);
      if (data) openModal({ data, reversed, el, posText });
    },
  });
}
$('#cosmos-link').addEventListener('click', () => enterCosmos({ view: 'astro', focus: [] }));
codexEl.addEventListener('click', (e) => {
  if (e.target.closest('[data-close-codex]')) return closeCodex();
  const b = e.target.closest('.cx-card.got');
  if (!b) return;
  const data = CARDS.find((c) => c.id === b.dataset.id);
  openModal({ data, reversed: false, el: b.querySelector('.cx-thumb'), posText: t('drawnTimes')(collected()[data.id] || 0) });
});

/* ════════ 分享图 ════════ */
const shareEl = $('#share');
const shareImg = $('#share-img');
const shareMaking = $('#share-making');
const shareSend = $('#share-send');
const shareAsk = $('#share-ask');
const shareAskOn = $('#share-ask-on');
let shareBlob = null, shareUrl = null, shareData = null, shareRun = 0, shareFrom = null;
const shareName = () => `naiwa-tarot-${new Date().toISOString().slice(0, 10)}.jpg`;

async function openShare() {
  if (!shareEl.hidden) return;
  audio.click();
  shareFrom = document.activeElement;
  shareEl.hidden = false;
  shareEl.setAttribute('aria-label', t('share'));
  // 默认不印问题；每次打开都从关开始，不记住上次的选择
  shareAsk.hidden = !keepableQuestion();
  shareAskOn.checked = false;
  shareAsk.querySelector('span').textContent = t('shareAsk');
  $('#share-save').textContent = t('shareSave');
  shareSend.textContent = t('shareSend');
  $('#share-close').textContent = t('shareClose');
  $('#share-tip').textContent = t('shareTip');
  gsap.fromTo('.share-backdrop', { opacity: 0 }, { opacity: 1, duration: 0.4 });
  gsap.fromTo('.share-frame', { y: 30, opacity: 0, scale: 0.96 }, { y: 0, opacity: 1, scale: 1, duration: 0.6, ease: 'expo.out' });
  $('#share-close').focus({ preventScroll: true });
  makeShare();
}
async function makeShare() {
  // 重画期间先收走旧图，免得存到、发出和开关不一致的那张；连点开关时只认最后一次
  const run = ++shareRun;
  if (shareUrl) URL.revokeObjectURL(shareUrl);
  shareBlob = shareUrl = shareData = null;
  shareImg.removeAttribute('src');
  shareMaking.textContent = t('shareMaking');
  shareSend.hidden = true;
  try {
    const now = new Date();
    const date = isEn()
      ? now.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })
      : `${now.getFullYear()} 年 ${now.getMonth() + 1} 月 ${now.getDate()} 日`;
    const cards = S.picked.slice().sort((a, b) => a.slot - b.slot).map((c) => {
      const d = cardText(c.data);
      return {
        id: d.id, num: d.num, en: d.en, name: cardName(d), pos: posName(c.slot), reversed: c.reversed,
        badge: t(c.reversed ? 'reversed' : 'upright'), keys: d.keys,
        text: readingText(c), whisper: t('whisper') + whisperOf(c),
      };
    });
    const abs = (u) => new URL(u, document.baseURI).href;
    // B 站版：玩家问题先过内容安全检测（不通过就不印在图上）；二维码指向 Toy 本身
    let question = shareAskOn.checked ? keepableQuestion() : '';
    if (question && !(await textIsSafe(question))) {
      if (run !== shareRun) return;
      question = '';
      shareAskOn.checked = false;
    }
    const qr = BILI ? await toyQr(264) : null;
    const cv = await renderShare({
      lang: getLang(), layout: ({ 1: 'one', 3: 'three', 5: 'five' })[S.picked.length] || 'grid', cards,
      head: { eyebrow: 'NAIWA · GOTHIC · TAROT', small: t('titleSmall'), big: t('titleBig'), spread: spreadText(S.key).name, date, question },
      footer: { cta: t('shareCta'), url: qr?.url || location.origin + location.pathname, qrImage: qr?.base64 },
      assets: {
        art: (id) => abs(artSrc(id, 'full')), frame: abs(UI('frame.webp')), plate: abs(UI('plate.webp')),
        divider: abs(UI('divider.webp')), starchart: abs(UI('starchart.webp')),
      },
    });
    const blob = await new Promise((r) => cv.toBlob(r, 'image/jpeg', 0.92));
    if (run !== shareRun) return;
    shareBlob = blob;
    shareUrl = URL.createObjectURL(shareBlob);
    shareImg.src = shareUrl;
    shareMaking.textContent = '';
    const file = new File([shareBlob], shareName(), { type: 'image/jpeg' });
    if (BILI && (await canAppSave() || await canAppShare())) {
      if (run !== shareRun) return;
      // B 站 App 内：浏览器下载不可用，改用 SDK 存相册 / 拉起分享面板（图片 base64 需 ≤2MB）
      shareData = cv.toDataURL('image/jpeg', 0.86);
      if (shareData.length > 1.9e6) shareData = cv.toDataURL('image/jpeg', 0.7);
      const canSend = await canAppShare();
      if (run === shareRun) shareSend.hidden = !canSend;
    } else if (run === shareRun) {
      shareSend.hidden = !(navigator.canShare && navigator.canShare({ files: [file] }));
    }
  } catch (err) {
    console.error(err);
    if (run !== shareRun) return;
    shareMaking.textContent = t('shareFail');
  }
}
shareAskOn.addEventListener('change', () => { audio.click(); makeShare(); });
function closeShare() {
  shareRun++;
  shareFrom?.focus?.({ preventScroll: true });
  gsap.to('#share', { opacity: 0, duration: 0.25, onComplete() { shareEl.hidden = true; gsap.set('#share', { clearProps: 'opacity' }); } });
}
$('#share-save').addEventListener('click', async () => {
  if (!shareUrl) return;
  audio.click();
  if (shareData) {
    try { if (await saveToAlbum(shareData, t('shareAlbumHint'))) { shareMaking.textContent = t('shareSaved'); return; } } catch { /* 用户拒绝相册权限等 */ }
  }
  const a = document.createElement('a');
  a.href = shareUrl; a.download = shareName();
  document.body.appendChild(a); a.click(); a.remove();
});
shareSend.addEventListener('click', async () => {
  if (shareData) { try { await sharePic(shareData); } catch { /* 用户取消 */ } return; }
  try { await navigator.share({ files: [new File([shareBlob], shareName(), { type: 'image/jpeg' })], title: t('pageTitle') }); } catch { /* 用户取消 */ }
});
shareEl.addEventListener('click', (e) => { if (e.target.closest('[data-close-share]')) closeShare(); });
addEventListener('keydown', (e) => { if (e.key === 'Escape' && !shareEl.hidden) closeShare(); });
if (import.meta.env.DEV) Object.assign(window, { __openShare: openShare, __openModal: openModal, __makeCard: makeCard, __cardById: cardById });

/* ════════ 重新开始 ════════ */
async function restart() {
  if (S.busy || S.phase === 'intro' || S.phase === 'game') return;
  S.busy = true;
  hush();
  audio.restart();
  if (S.modalCard) closeModal();
  const { H } = vp();
  btnRestart.hidden = true;
  btnRevealAll.hidden = true;
  btnSkip.hidden = true;
  hintBy(null);
  const tl = gsap.timeline();
  if (S.readingOpen) {
    const { sheet } = vp();
    tl.to(reading, { ...(sheet ? { yPercent: 100 } : { xPercent: 100 }), duration: 0.6, ease: 'expo.in' }, 0);
  }
  const els = [...stage.querySelectorAll('.card')];
  tl.to(els, {
    y: H + 400, rotation: () => (rand() - 0.5) * 50, opacity: 0, duration: 0.75, ease: 'power3.in', stagger: 0.03,
  }, 0);
  tl.to(stage.querySelectorAll('.slot'), { opacity: 0, scale: 0.9, duration: 0.4, stagger: 0.04 }, 0);
  await tl;
  reading.hidden = true;
  gsap.set(reading, { clearProps: 'transform' });
  stage.innerHTML = '';
  Object.assign(S, { phase: 'intro', key: null, spread: null, cards: [], picked: [], slots: [], readingOpen: false, auto: false, fate: null, replay: false, chronicleId: null, note: '' });
  clearSession();
  renderHomeExtras();
  setSkipping(false);
  RIV.ready = false; RIV.drag = null; RIV.tw?.kill(); RIV.tw = null;
  document.body.classList.remove('picking');
  placeSigil(1);
  $('#question').value = '';
  await introIn();
  S.busy = false;
}

btnRestart.addEventListener('click', restart);

// 静音开关
const btnSound = $('#sound');
const syncSound = () => {
  btnSound.classList.toggle('off', audio.muted);
  btnSound.setAttribute('aria-pressed', String(!audio.muted));
  btnSound.setAttribute('aria-label', t(audio.muted ? 'soundOn' : 'soundOff'));
};
btnSound.addEventListener('click', () => {
  audio.unlock();
  CFG.sound = !CFG.sound;
  saveCfg(); applyCfg();
  audio.click();
});

/* ════════ 设置面板 ════════ */
const btnSkip = $('#skip');
const btnSettings = $('#settings-btn');
const panel = $('#settings');
function applyCfg() {
  audio.setMuted(!CFG.sound);
  audio.setAmbient(CFG.ambient);
  syncSound();
  applySpeed();
  document.body.classList.toggle('calm', CFG.calm);
  document.body.classList.toggle('no-lights', !CFG.lights);
  setNaiwa(CFG.naiwa);
  if (!CFG.parallax) for (const t of tilts) t.set(0, 0);
  document.querySelectorAll('input[data-k]').forEach((i) => { i.checked = !!CFG[i.dataset.k]; });
  syncRevUI();
  syncDeckUI();
}
document.addEventListener('change', (e) => {
  const k = e.target.dataset && e.target.dataset.k;
  if (!k) return;
  CFG[k] = e.target.checked;
  saveCfg(); applyCfg();
  audio.unlock(); audio.click();
});
// 牌组：大阿卡纳 22 张 / 完整 78 张
function syncDeckUI() {
  document.getElementById('st-deck-title').textContent = t('deckTitle');
  document.getElementById('st-deck-desc').textContent = t('deckDesc');
  document.querySelectorAll('#st-deck [data-deck]').forEach((b) => {
    b.textContent = t(b.dataset.deck === 'major' ? 'deckMajor' : 'deckFull');
    b.setAttribute('aria-checked', String(b.dataset.deck === CFG.deck));
  });
}
document.getElementById('st-deck').addEventListener('click', (e) => {
  const b = e.target.closest('[data-deck]');
  if (!b || b.dataset.deck === CFG.deck) return;
  CFG.deck = b.dataset.deck;
  saveCfg(); syncDeckUI();
  audio.unlock(); audio.click();
});
// 逆位概率滑杆：只在开启逆位时可调
function syncRevUI() {
  const r = document.querySelector('input[data-r="revProb"]');
  r.value = CFG.revProb;
  document.getElementById('st-rev-val').textContent = `${CFG.revProb}%`;
  document.getElementById('st-rev').classList.toggle('off', !CFG.reversed);
  r.disabled = !CFG.reversed;
  document.getElementById('st-rev-title').textContent = t('revTitle');
  document.getElementById('st-rev-desc').textContent = t('revDesc');
}
document.querySelector('input[data-r="revProb"]').addEventListener('input', (e) => {
  CFG.revProb = +e.target.value;
  document.getElementById('st-rev-val').textContent = `${CFG.revProb}%`;
});
document.querySelector('input[data-r="revProb"]').addEventListener('change', () => { saveCfg(); audio.click(); });

// 画质：自动 / 高 / 中 / 低（用 getElementById，避免启动时还没取到 panel）
function syncQualityUI() {
  const names = t('qNames');
  document.getElementById('st-q-title').textContent = t('qTitle');
  document.getElementById('st-q-desc').textContent = Q.pick === 'auto' ? t('qAutoNow') + names[Q.tier] : t('qFixed');
  document.querySelectorAll('#settings [data-q]').forEach((b) => {
    b.textContent = names[b.dataset.q];
    b.setAttribute('aria-checked', String(b.dataset.q === Q.pick));
  });
}
document.getElementById('st-quality').addEventListener('click', (e) => {
  const b = e.target.closest('[data-q]');
  if (!b || b.dataset.q === Q.pick) return;
  setQualityPick(b.dataset.q);
  audio.unlock(); audio.click();
});
function toggleSettings(open = panel.hidden) {
  if (open === !panel.hidden) return;
  btnSettings.setAttribute('aria-expanded', String(open));
  if (open) {
    panel.hidden = false;
    gsap.fromTo(panel, { opacity: 0, scale: 0.94, y: -8 }, { opacity: 1, scale: 1, y: 0, duration: 0.45, ease: 'expo.out' });
    gsap.fromTo(panel.children, { opacity: 0, x: 8 }, { opacity: 1, x: 0, duration: 0.4, stagger: 0.025, ease: 'power3.out' });
  } else {
    gsap.to(panel, { opacity: 0, scale: 0.96, duration: 0.2, ease: 'power2.in', onComplete: () => { panel.hidden = true; } });
  }
}
btnSettings.addEventListener('click', () => { audio.unlock(); audio.click(); toggleSettings(); });
addEventListener('pointerdown', (e) => {
  if (!panel.hidden && !panel.contains(e.target) && !btnSettings.contains(e.target)) toggleSettings(false);
});
addEventListener('keydown', (e) => { if (e.key === 'Escape') toggleSettings(false); });
btnSkip.addEventListener('click', () => { audio.click(); setSkipping(true); });
applyCfg();

/* ════════ 中英文切换 ════════ */
const btnLang = $('#lang');
function applyLang(rerender = true) {
  const en = isEn();
  document.documentElement.lang = en ? 'en' : 'zh-CN';
  document.body.classList.toggle('lang-en', en);
  document.title = t('pageTitle');
  $('.lede').innerHTML = t('lede');
  $('#question').placeholder = t('question');
  $('.auto-toggle span').textContent = t('autoToggle');
  $('#game-link').textContent = t('gameLink');
  $('#cosmos-link').textContent = t('cosmosLink');
  $('#chronicle-link').textContent = t('chronicleLink');
  $('#more-link').textContent = `${t('moreSpreads')} ›`;
  if (!pickerEl.hidden) renderPicker();
  relabelGame();
  cosmos?.relabelCosmos();
  chronicle?.relabelChronicle();
  btnRevealAll.textContent = t('revealAll');
  btnRestart.textContent = t('restart');
  btnSkip.textContent = t('skip');
  btnLang.textContent = t('langBtn');
  btnLang.setAttribute('aria-label', t('langAria'));
  $('#brand').setAttribute('aria-label', t('home'));
  btnSettings.setAttribute('aria-label', t('settings'));
  $('.modal-close').setAttribute('aria-label', t('close'));
  $('.st-head b').textContent = t('stHead');
  $('#st-g-read').textContent = t('stGroupRead');
  $('#st-g-show').textContent = t('stGroupShow');
  $('#st-g-about').textContent = t('stGroupAbout');
  [$('#st-hf b').textContent, $('#st-hf small').textContent] = t('hfLink');
  panel.querySelectorAll('.st-row input[data-k]').forEach((input) => {
    const row = input.closest('.st-row');
    const [title, desc] = t('st')[input.dataset.k];
    row.querySelector('b').textContent = title;
    row.querySelector('small').textContent = desc;
  });
  syncSound();
  syncQualityUI();
  syncRevUI();
  syncDeckUI();
  if (!rerender) return;
  renderTitle();
  renderSpreads();
  renderHomeExtras();
  if (!codexEl.hidden) renderCodex();
  S.slots.forEach(renderSlotLabel);
  if (S.readingOpen) readingInner.innerHTML = readingHTML();
  if (S.modalCard) modalText.innerHTML = modalHTML(S.modalCard);
  if (hintFn) setHint(hintFn());
}
btnLang.addEventListener('click', () => {
  audio.unlock(); audio.click();
  setLang(isEn() ? 'zh' : 'en');
  gsap.fromTo(['#intro', '#reading', '#modal-text', '#hint'], { opacity: 0.25 }, { opacity: 1, duration: 0.5, ease: 'power2.out' });
  applyLang();
});
applyLang(false);
renderHomeExtras();
$('#brand').addEventListener('click', () => (isGameOpen() ? closeGame() : restart()));
btnRevealAll.addEventListener('click', revealAll);

/* ════════ 窗口变化 ════════ */
let rT;
function relayout() {
  if (S.phase === 'pick') {
    fanApply();
    const geo = pickSlotGeom(S.slots.length);
    S.slots.forEach((s, i) => gsap.to(s.el, { x: geo[i].x, y: geo[i].y, width: geo[i].w, height: geo[i].h, duration: 0.4 }));
    S.picked.forEach((c) => gsap.to(c.el, { x: geo[c.slot].x, y: geo[c.slot].y, scale: geo[c.slot].w / BASE, duration: 0.4 }));
  } else if (S.phase === 'reveal' || S.phase === 'done') {
    layoutReveal(0.4);
  }
  placeSigil(0.4);
}
addEventListener('resize', () => { clearTimeout(rT); rT = setTimeout(relayout, 120); });
// B 站 App：安全区 / 胶囊留白变化（转屏、沉浸切换）后重新排版
onInsetChange(() => { clearTimeout(rT); rT = setTimeout(() => { relayout(); fitIntro(); }, 60); });

/* ════════ 启动 ════════ */
buildIntro();

/* ════════ 会话：牌一旦布好阵就记下来，刷新页面后原样恢复 ════════
   存在 sessionStorage（只对当前标签页有效，关掉就没了）；只在牌全部落位之后保存，
   洗牌、选牌途中刷新则重新开始——此时牌还没定，不存在「改变结果」的问题。 */
const SESSION_KEY = 'naiwa-tarot-session';
function saveSession() {
  if (!S.key || !S.picked.length) return;
  const data = {
    v: 1, key: S.key, question: S.question, cid: S.chronicleId, note: S.note,
    cards: S.picked.map((c) => ({ id: c.data.id, reversed: c.reversed, slot: c.slot, revealed: !!c.revealed, wi: c.wi })),
  };
  try { sessionStorage.setItem(SESSION_KEY, JSON.stringify(data)); } catch { /* 忽略 */ }
}
function clearSession() { try { sessionStorage.removeItem(SESSION_KEY); } catch { /* 忽略 */ } }
function loadSession() {
  try {
    const d = JSON.parse(sessionStorage.getItem(SESSION_KEY) || 'null');
    if (!d || d.v !== 1 || !SPREADS[d.key]) return null;
    if (d.cards.length !== SPREADS[d.key].positions.length || d.cards.some((c) => !cardById(c.id))) return null;
    return d;
  } catch { return null; }
}

function restoreSession(d) {
  S.key = d.key;
  S.spread = SPREADS[d.key];
  S.question = d.question || '';
  S.chronicleId = d.cid || null;
  S.note = d.note || '';
  $('#question').value = S.question;
  intro.classList.add('gone');
  intro.style.visibility = 'hidden';
  document.body.classList.remove('is-intro');
  heroTl?.pause();
  updateBase();
  stage.innerHTML = '';
  buildSlots();
  S.picked = d.cards.slice().sort((a, b) => a.slot - b.slot).map((s) => {
    const c = makeCard(cardById(s.id));
    c.el.classList.remove('deck');
    Object.assign(c, { slot: s.slot, reversed: s.reversed, wi: s.wi });
    c.el.classList.toggle('reversed', c.reversed);
    setFace(c, c.data);
    stage.appendChild(c.el);
    attachTilt(c.el, c.tilt);
    if (s.revealed) {
      c.revealed = true;
      gsap.set(c.inner, { rotationY: 180 });
      c.el.classList.add('revealed');
      c.el.dataset.tilt = 'on';
      S.slots[c.slot].card = c;
      renderSlotLabel(S.slots[c.slot]);
    } else {
      c.el.classList.add('revealable');
    }
    return c;
  });
  S.cards = S.picked.slice();
  const geo = revealSlotGeom();
  S.slots.forEach((s, i) => { s.el.classList.toggle('cross', !!geo[i].rot); gsap.set(s.el, { x: geo[i].x, y: geo[i].y, width: geo[i].w, height: geo[i].h, xPercent: -50, yPercent: -50 }); });
  S.picked.forEach((c) => gsap.set(c.el, { x: geo[c.slot].x, y: geo[c.slot].y, scale: geo[c.slot].w / BASE, rotation: geo[c.slot].rot, zIndex: 300 + c.slot }));
  if (geo[0].w < 84) gsap.set(stage.querySelectorAll('.slot .label'), { opacity: 0 });
  gsap.from(stage.children, { opacity: 0, duration: 0.6, stagger: 0.05 });
  btnRestart.hidden = false;
  if (S.picked.every((c) => c.revealed)) {
    S.phase = 'done';
    hintBy(() => t(S.key === 'daily' ? 'hDailyDone' : 'hDone'));
    gsap.delayedCall(0.4, openReading);
  } else {
    S.phase = 'reveal';
    hintBy(() => t(S.picked.length > 1 ? 'hRevealMany' : 'hRevealOne'));
    if (S.picked.filter((c) => !c.revealed).length > 1) btnRevealAll.hidden = false;
  }
}

{
  const saved = loadSession();
  if (saved) restoreSession(saved);
  else introIn();
}
