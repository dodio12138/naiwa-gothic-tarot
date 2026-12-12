// 命运手记（设计稿 docs/design-cosmos.md · V5 私人宇宙）
//   用户主动把一次解读收进手记：牌阵、问题、牌（含正逆与牌位）、写下的感想。
//   只存在本机浏览器的 IndexedDB，不上传；可以回放、导出 JSON、导入、删除。
//   浏览器不支持 IndexedDB（或被禁用）时退回到本次会话内存，界面上会说明。
import { gsap } from 'gsap';
import CARDS_DATA from '../data/cards.json';
import SPREADS_DATA from '../data/spreads.json';
import { artSrc } from './cards.js';
import { getLang, titleCase } from './i18n.js';
import './chronicle.css';

const BY_ID = Object.fromEntries(CARDS_DATA.cards.map((c) => [c.id, c]));
const SPREAD = Object.fromEntries(SPREADS_DATA.spreads.map((s) => [s.id, s]));
const UI = (f) => `${import.meta.env.BASE_URL}ui/${f}`;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const NOTE_MAX = 4000;

/* ════════ 存储 ════════ */
const DB_NAME = 'naiwa-tarot', STORE = 'chronicle';
let dbP = null, mem = null;
const req = (r) => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
function openDB() {
  dbP ??= new Promise((res, rej) => {
    if (!('indexedDB' in window)) return rej(new Error('no indexedDB'));
    const r = indexedDB.open(DB_NAME, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'id' });
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  }).catch(() => { mem = new Map(); return null; });
  return dbP;
}
async function store(mode) {
  const db = await openDB();
  return db ? db.transaction(STORE, mode).objectStore(STORE) : null;
}
const newId = () => `c_${Date.now().toString(36)}${Array.from(crypto.getRandomValues(new Uint8Array(3)), (n) => n.toString(36).padStart(2, '0')).join('')}`;

/** 是否真的存在了设备上（false 表示只在本次打开期间有效） */
export const isPersistent = async () => (await openDB(), !mem);

export async function listEntries() {
  const s = await store('readonly');
  const all = s ? await req(s.getAll()) : [...mem.values()];
  return all.sort((a, b) => (b.created > a.created ? 1 : -1));
}
export async function getEntry(id) {
  const s = await store('readonly');
  return (s ? await req(s.get(id)) : mem.get(id)) || null;
}
/** 新建或更新一条（带 id 即更新，保留创建时间） */
export async function saveEntry(e) {
  const now = new Date().toISOString();
  const old = e.id ? await getEntry(e.id) : null;
  const entry = {
    v: 1, id: e.id || newId(), created: old?.created || e.created || now, updated: now,
    key: e.key, question: String(e.question || '').slice(0, 500), note: String(e.note || '').slice(0, NOTE_MAX),
    // wi：奶蛙低语用的是哪一句，回放时保持一致
    cards: e.cards.map((c) => ({ id: c.id, reversed: !!c.reversed, slot: c.slot, ...(Number.isInteger(c.wi) && c.wi >= 0 && c.wi < 16 ? { wi: c.wi } : {}) })),
  };
  const s = await store('readwrite');
  if (s) await req(s.put(entry)); else mem.set(entry.id, entry);
  return entry;
}
export async function deleteEntry(id) {
  const s = await store('readwrite');
  if (s) await req(s.delete(id)); else mem.delete(id);
}
async function clearEntries() {
  const s = await store('readwrite');
  if (s) await req(s.clear()); else mem.clear();
}
/** 校验导入或回放的记录：牌阵存在、张数对、牌都认识 */
export function validEntry(e) {
  const sp = e && SPREAD[e.key];
  return !!(sp && Array.isArray(e.cards) && e.cards.length === sp.positions.length
    && e.cards.every((c) => BY_ID[c.id] && Number.isInteger(c.slot) && c.slot >= 0 && c.slot < sp.positions.length)
    && new Set(e.cards.map((c) => c.slot)).size === e.cards.length);
}

/* ════════ 文案 ════════ */
const TXT = {
  zh: {
    title: '命运手记', eyebrow: 'CHRONICLE', close: '关闭',
    count: (n) => `共 ${n} 条`, export: '导出', import: '导入', clearAll: '全部删除', confirmAll: '确认全部删除？',
    replay: '回放', del: '删除', confirmDel: '确认删除？', noQuestion: '没有写下问题', noNote: '没有写感想',
    empty: '还没有手记。读完一次牌，在解读面板下方写几句感想，点「收进手记」，它就会留在这里。',
    privacy: '手记只存在这台设备的浏览器里，不会上传。清除浏览器数据会一起清掉，换设备前记得导出。',
    memOnly: '这台设备的浏览器不允许本地保存，手记只在这次打开期间有效，关掉页面就没了。请记得导出。',
    imported: (a, b) => `导入了 ${a} 条${b ? `，跳过 ${b} 条无法识别的` : ''}`, importBad: '这个文件不是奶蛙的手记导出。',
    deleted: '已删除', cleared: '已全部删除', more: (n) => `+${n}`, rev: '逆',
    date: (d) => `${d.getFullYear()} 年 ${d.getMonth() + 1} 月 ${d.getDate()} 日 ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`,
  },
  en: {
    title: 'Chronicle', eyebrow: 'YOUR READINGS', close: 'Close',
    count: (n) => `${n} ${n === 1 ? 'entry' : 'entries'}`, export: 'Export', import: 'Import', clearAll: 'Delete all', confirmAll: 'Delete everything?',
    replay: 'Replay', del: 'Delete', confirmDel: 'Delete this?', noQuestion: 'No question written', noNote: 'No reflection written',
    empty: 'Nothing here yet. After a reading, write a few lines at the bottom of the reading panel and tap “Keep in Chronicle”.',
    privacy: 'Your chronicle stays in this browser on this device and is never uploaded. Clearing browser data clears it too — export before switching devices.',
    memOnly: "This browser won't let the page save locally, so entries last only until you close it. Remember to export.",
    imported: (a, b) => `Imported ${a}${b ? `, skipped ${b} unreadable` : ''}`, importBad: "This file isn't a Naiwa chronicle export.",
    deleted: 'Deleted', cleared: 'All deleted', more: (n) => `+${n}`, rev: 'R',
    date: (d) => d.toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }),
  },
};
const en = () => getLang() === 'en';
const tx = (k) => TXT[en() ? 'en' : 'zh'][k];
const L = (o) => (o ? o[en() ? 'en' : 'zh'] : '');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cardName = (id) => { const c = BY_ID[id]; return en() ? titleCase(c.name.en) : c.name.zh; };

/* ════════ 界面 ════════ */
let root, deps = {}, entries = [];
const $ = (s) => root.querySelector(s);

function build() {
  root = document.createElement('section');
  root.id = 'chronicle';
  root.hidden = true;
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-labelledby', 'ch-title');
  document.body.appendChild(root);
  root.addEventListener('click', onClick);
  root.addEventListener('change', onImport);
}

function entryHTML(e) {
  const sp = SPREAD[e.key];
  const cards = e.cards.slice().sort((a, b) => a.slot - b.slot);
  const show = cards.slice(0, cards.length > 8 ? 7 : 8);
  return `
    <article class="ch-entry" data-id="${esc(e.id)}">
      <header><time datetime="${esc(e.created)}">${esc(tx('date')(new Date(e.created)))}</time><b>${esc(L(sp.name))}</b></header>
      <p class="ch-q ${e.question ? '' : 'none'}">${e.question ? esc(e.question) : tx('noQuestion')}</p>
      <div class="ch-cards">${show.map((c) => `<span class="ch-thumb ${c.reversed ? 'rev' : ''}" title="${esc(`${L(sp.positions[c.slot].name)} · ${cardName(c.id)}`)}"><img src="${artSrc(c.id)}" alt="" loading="lazy">${c.reversed ? `<em>${tx('rev')}</em>` : ''}</span>`).join('')}
        ${cards.length > show.length ? `<span class="ch-more">${tx('more')(cards.length - show.length)}</span>` : ''}</div>
      <p class="ch-names">${cards.map((c) => esc(cardName(c.id)) + (c.reversed ? `<small>${tx('rev')}</small>` : '')).join('<i>·</i>')}</p>
      <p class="ch-note ${e.note ? '' : 'none'}">${e.note ? esc(e.note) : tx('noNote')}</p>
      <footer>
        <button class="plate sm" type="button" data-replay>${tx('replay')}</button>
        <button class="ch-del" type="button" data-del>${tx('del')}</button>
      </footer>
    </article>`;
}

async function render() {
  entries = (await listEntries()).filter(validEntry);
  const persistent = await isPersistent();
  root.innerHTML = `
    <div class="ch-inner">
      <header class="codex-head">
        <div class="r-eyebrow">${tx('eyebrow')}</div>
        <h2 id="ch-title">${tx('title')}</h2>
        <i class="rule"></i>
      </header>
      <div class="ch-bar">
        <span class="ch-count">${tx('count')(entries.length)}</span>
        <span class="ch-tools">
          <button type="button" data-export ${entries.length ? '' : 'disabled'}>${tx('export')}</button>
          <label class="ch-import">${tx('import')}<input type="file" accept="application/json,.json" hidden></label>
          <button type="button" class="ch-danger" data-clear ${entries.length ? '' : 'disabled'}>${tx('clearAll')}</button>
        </span>
      </div>
      <p class="ch-toast" role="status" aria-live="polite"></p>
      ${persistent ? '' : `<p class="ch-warn">${tx('memOnly')}</p>`}
      <div class="ch-list">${entries.length ? entries.map(entryHTML).join('') : `<p class="ch-empty">${tx('empty')}</p>`}</div>
      <p class="ch-privacy">${tx('privacy')}</p>
    </div>
    <button class="plate sm icon codex-close" type="button" data-close aria-label="${tx('close')}">✕</button>`;
}

let toastT = 0;
function toast(msg) {
  const el = $('.ch-toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('on');
  clearTimeout(toastT);
  toastT = setTimeout(() => el.classList.remove('on'), 2600);
}

// 危险操作点两下：第一下按钮变成「确认…？」，3 秒内再点才执行
function armed(btn, label) {
  if (btn.dataset.armed) return true;
  const old = btn.textContent;
  btn.dataset.armed = '1';
  btn.textContent = label;
  btn.classList.add('armed');
  setTimeout(() => { if (btn.isConnected) { delete btn.dataset.armed; btn.textContent = old; btn.classList.remove('armed'); } }, 3000);
  return false;
}

async function onClick(e) {
  const t = e.target;
  if (t.closest('[data-close]')) return closeChronicle();
  const item = t.closest('.ch-entry');
  const entry = item && entries.find((x) => x.id === item.dataset.id);
  if (entry && t.closest('[data-replay]')) {
    deps.audio?.click?.();
    closeChronicle(() => deps.onReplay?.(entry));
    return;
  }
  const del = t.closest('[data-del]');
  if (entry && del) {
    if (!armed(del, tx('confirmDel'))) return;
    await deleteEntry(entry.id);
    deps.onDelete?.(entry.id);
    const gone = () => { item.remove(); entries = entries.filter((x) => x.id !== entry.id); refreshBar(); toast(tx('deleted')); };
    if (reduced) gone(); else gsap.to(item, { opacity: 0, height: 0, marginBottom: 0, paddingTop: 0, paddingBottom: 0, duration: 0.35, ease: 'power2.in', onComplete: gone });
    return;
  }
  const clr = t.closest('[data-clear]');
  if (clr) {
    if (!armed(clr, tx('confirmAll'))) return;
    for (const x of entries) deps.onDelete?.(x.id);
    await clearEntries();
    await render();
    toast(tx('cleared'));
    return;
  }
  if (t.closest('[data-export]')) exportFile();
}

function refreshBar() {
  $('.ch-count').textContent = tx('count')(entries.length);
  $('[data-export]').disabled = !entries.length;
  $('[data-clear]').disabled = !entries.length;
  if (!entries.length) $('.ch-list').innerHTML = `<p class="ch-empty">${tx('empty')}</p>`;
}

function exportFile() {
  const d = new Date();
  const stamp = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  const blob = new Blob([JSON.stringify({ app: 'naiwa-tarot', kind: 'chronicle', v: 1, exported: d.toISOString(), entries }, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `naiwa-chronicle-${stamp}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

async function onImport(e) {
  const input = e.target.closest('.ch-import input');
  if (!input?.files?.length) return;
  const file = input.files[0];
  input.value = '';
  let data;
  try { data = JSON.parse(await file.text()); } catch { data = null; }
  if (!data || data.app !== 'naiwa-tarot' || data.kind !== 'chronicle' || !Array.isArray(data.entries)) return toast(tx('importBad'));
  let ok = 0, bad = 0;
  for (const x of data.entries) {
    if (!validEntry(x) || typeof x.id !== 'string' || !/^c_[a-z0-9]{6,24}$/.test(x.id) || Number.isNaN(Date.parse(x.created))) { bad++; continue; }
    await saveEntry({ ...x, created: new Date(x.created).toISOString() });
    ok++;
  }
  await render();
  toast(tx('imported')(ok, bad));
}

/**
 * @param o.onReplay(entry)  回放一条手记（由 main.js 把牌摆回桌面并打开解读）
 * @param o.onDelete(id)     删掉了某条（main.js 若正显示这条，就把「已收进」状态清掉）
 * @param o.audio
 */
export async function openChronicle(o = {}) {
  if (!root) build();
  deps = { ...deps, ...o };
  await render();
  root.hidden = false;
  document.body.classList.add('in-chronicle');
  root.scrollTop = 0;
  if (!reduced) {
    gsap.fromTo(root, { opacity: 0 }, { opacity: 1, duration: 0.35 });
    gsap.from(root.querySelectorAll('.ch-entry'), { y: 16, opacity: 0, duration: 0.5, ease: 'power3.out', stagger: 0.04, clearProps: 'all' });
  }
  $('[data-close]').focus({ preventScroll: true });
}
export function closeChronicle(then) {
  if (!root || root.hidden) return then?.();
  const done = () => { root.hidden = true; gsap.set(root, { clearProps: 'opacity' }); document.body.classList.remove('in-chronicle'); then?.(); };
  if (reduced) done(); else gsap.to(root, { opacity: 0, duration: 0.25, onComplete: done });
}
export const isChronicleOpen = () => !!root && !root.hidden;
export function relabelChronicle() { if (isChronicleOpen()) render(); }
