// 数据校验：构建前自动运行（npm run check）。任何一项不通过都会让构建失败
//   · 牌：ID 唯一且格式正确、中英文字段齐全、牌面图片存在
//   · 光效：只能引用存在的牌
//   · 牌阵：ID 唯一、位置 ID 与格位不重复、中英文齐全
//   · 危机识别词：JS 正则能编译，典型句子判断正确
//   · 原型（天体仪 / 原型神殿）：22 张大牌各一条、字段齐全；36 个旬从小牌对应里解析，无遗漏或重复
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => JSON.parse(fs.readFileSync(path.join(root, f), 'utf8'));
const errors = [];
const err = (msg) => errors.push(msg);
const zhen = (v, where) => {
  if (!v || typeof v.zh !== 'string' || !v.zh.trim() || typeof v.en !== 'string' || !v.en.trim()) err(`${where}：缺少中文或英文`);
};

/* ── 牌 ── */
const { cards } = read('data/cards.json');
const ID = /^(major_\d{2}|(wands|cups|swords|pentacles)_\d{2})$/;
const seen = new Set();
for (const c of cards) {
  const w = c.id || '(无 ID)';
  if (!ID.test(c.id)) err(`${w}：ID 格式应为 major_00 或 wands_01 这类`);
  if (seen.has(c.id)) err(`${w}：ID 重复`);
  seen.add(c.id);
  if (!['major', 'minor'].includes(c.arcana)) err(`${w}：arcana 只能是 major / minor`);
  if (c.arcana === 'minor' && !['wands', 'cups', 'swords', 'pentacles'].includes(c.suit)) err(`${w}：小阿卡纳缺少花色`);
  if (typeof c.num !== 'string' || !c.num) err(`${w}：缺少牌号 num`);
  zhen(c.name, `${w}.name`);
  if (!Array.isArray(c.keys?.zh) || !c.keys.zh.length || !Array.isArray(c.keys?.en) || c.keys.zh.length !== c.keys.en.length) err(`${w}.keys：中英文关键词数量不一致或为空`);
  zhen(c.up, `${w}.up`); zhen(c.rev, `${w}.rev`);
  if (!Array.isArray(c.whispers) || !c.whispers.length) err(`${w}：至少要有一句低语`);
  else c.whispers.forEach((x, i) => zhen(x, `${w}.whispers[${i}]`));
  zhen(c.scene, `${w}.scene`); zhen(c.origin, `${w}.origin`); zhen(c.astro, `${w}.astro`);
  for (const o of ['up', 'rev']) for (const f of ['love', 'work', 'advice']) zhen(c.facets?.[o]?.[f], `${w}.facets.${o}.${f}`);
  for (const size of ['sm', 'full']) {
    if (!fs.existsSync(path.join(root, `public/cards/art-${size}/${c.id}.webp`))) err(`${w}：缺少牌面图片 art-${size}/${c.id}.webp`);
  }
}

/* ── 光效 ── */
const { LIGHTS } = await import(path.join(root, 'src/lights.js'));
for (const id of Object.keys(LIGHTS)) if (!seen.has(id)) err(`lights.js：${id} 不是存在的牌`);

/* ── 仪式低语库（奶蛙气泡） ── */
{
  const { stages } = read('data/ritual.json');
  for (const st of ['opening', 'shuffle', 'pick', 'gather', 'reveal', 'revealDark', 'done', 'daily', 'poke', 'laugh',
    'game_start', 'game_you', 'game_naiwa', 'game_fool', 'game_wheel', 'game_death', 'game_tower', 'game_win', 'game_lose', 'game_draw']) {
    if (!Array.isArray(stages?.[st]) || !stages[st].length) err(`ritual.json：阶段 ${st} 没有句子`);
    else stages[st].forEach((l, i) => zhen(l, `ritual.${st}[${i}]`));
  }
}

/* ── 牌阵 ── */
const { spreads } = read('data/spreads.json');
const ROLES = read('ai/positions/roles.json');
const sIds = new Set();
for (const s of spreads) {
  const w = `牌阵 ${s.id}`;
  if (sIds.has(s.id)) err(`${w}：ID 重复`);
  sIds.add(s.id);
  zhen(s.name, `${w}.name`); zhen(s.sub, `${w}.sub`);
  if (!s.positions?.length) { err(`${w}：没有牌位`); continue; }
  const pIds = new Set(), cells = new Set();
  s.positions.forEach((p, i) => {
    if (pIds.has(p.id)) err(`${w}：位置 ID ${p.id} 重复`);
    pIds.add(p.id);
    const cell = `${p.x},${p.y}`;
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) err(`${w}.positions[${i}]：缺少格位坐标`);
    // 横放的牌（cross）压在同一格上，不算重复
    if (!p.cross && cells.has(cell)) err(`${w}：格位 ${cell} 重复`);
    cells.add(cell);
    if (!ROLES[p.role]) err(`${w}.positions[${i}]：role ${p.role} 不在 ai/positions/roles.json 里`);
    zhen(p.name, `${w}.positions[${i}].name`); zhen(p.meaning, `${w}.positions[${i}].meaning`);
  });
  // 解读用的位置关系、反思问题、原创说明
  (s.links || []).forEach((l, i) => {
    if (!pIds.has(l.from) || !pIds.has(l.to)) err(`${w}.links[${i}]：位置 ${l.from} / ${l.to} 不存在`);
    if (l.from === l.to) err(`${w}.links[${i}]：两端是同一个位置`);
    zhen(l.text, `${w}.links[${i}].text`);
  });
  (s.questions || []).forEach((q, i) => zhen(q, `${w}.questions[${i}]`));
  if (s.note) zhen(s.note, `${w}.note`);
  if (!['traditional', 'original'].includes(s.category)) err(`${w}：category 只能是 traditional / original`);
}
for (const need of ['daily', 'one', 'three', 'five']) if (!sIds.has(need)) err(`缺少牌阵 ${need}（代码里直接用到）`);

/* ── 按牌位解读：每张牌 × 正逆位 × 每个用到的角色 ── */
const usedRoles = [...new Set(spreads.flatMap((s) => s.positions.map((p) => p.role)))];
for (const c of cards) {
  const f = `data/positions/${c.id}.json`;
  if (!fs.existsSync(path.join(root, f))) { err(`${f}：缺少`); continue; }
  const d = read(f);
  if (d.card !== c.id) err(`${f}：card 应为 ${c.id}`);
  for (const o of ['up', 'rev']) for (const r of usedRoles) zhen(d[o]?.[r], `${f} ${o}.${r}`);
}

/* ── 原型神殿 ── */
const { archetypes } = read('data/archetypes.json');
const aCards = new Set(), aIds = new Set();
const byId = Object.fromEntries(cards.map((c) => [c.id, c]));
for (const a of archetypes) {
  const w = a.id || '(无 ID)';
  if (!/^arc_[a-z_]+$/.test(a.id || '')) err(`${w}：原型 ID 应为 arc_ 加小写英文`);
  if (aIds.has(a.id)) err(`${w}：原型 ID 重复`);
  aIds.add(a.id);
  if (!byId[a.card]) err(`${w}：card ${a.card} 不存在`);
  if (aCards.has(a.card)) err(`${w}：${a.card} 有两条原型`);
  aCards.add(a.card);
  zhen(a.name, `${w}.name`); zhen(a.drive, `${w}.drive`);
  for (const k of ['light', 'shadow']) if (!a[k]?.zh?.length || a[k].zh.length !== a[k].en?.length) err(`${w}.${k}：中英文数量不一致或为空`);
  for (const k of ['lack', 'balance', 'excess', 'blocked']) zhen(a.states?.[k], `${w}.states.${k}`);
  const KIND = byId[a.card]?.arcana === 'minor'
    ? { astral: 'traditional', number: 'structure', psyche: 'analogy', symbol: 'image' }
    : { astral: 'traditional', mythos: 'analogy', psyche: 'analogy', logos: 'analogy', genesis: 'analogy', symbol: 'image' };
  for (const k of Object.keys(a.domains || {})) if (!KIND[k]) err(`${w}.domains.${k}：多余的节点`);
  for (const [k, kind] of Object.entries(KIND)) {
    const d = a.domains?.[k];
    if (!d) { err(`${w}.domains.${k}：缺少`); continue; }
    if (d.kind !== kind) err(`${w}.domains.${k}：kind 应为 ${kind}`);
    zhen(d.title, `${w}.domains.${k}.title`); zhen(d.text, `${w}.domains.${k}.text`);
  }
}
for (const c of cards) if (!aCards.has(c.id)) err(`${c.id}：缺少原型`);
const decans = new Set();
for (const c of cards.filter((x) => x.arcana === 'minor' && x.rank >= 2 && x.rank <= 10)) {
  const m = c.astro?.zh?.match(/^(白羊|金牛|双子|巨蟹|狮子|处女|天秤|天蝎|射手|摩羯|水瓶|双鱼)座第([一二三])旬 · (太阳|月亮|水星|金星|火星|木星|土星)（/);
  if (!m) { err(`${c.id}.astro：天体仪解析不出旬（应为「白羊座第一旬 · 火星（0–10°）」这类）`); continue; }
  const k = m[1] + m[2];
  if (decans.has(k)) err(`${c.id}：${m[1]}座第${m[2]}旬重复`);
  decans.add(k);
}
if (decans.size !== 36) err(`天体仪：36 个旬只解析出 ${decans.size} 个`);

/* ── 知识星座（编辑数据） ── */
const graph = read('data/graph.json');
const cardIds = new Set(cards.map((c) => c.id));
const tIds = new Set();
if (graph.review !== 'draft' && graph.review !== 'reviewed') err('graph.review 只能是 draft / reviewed');
for (const th of graph.themes || []) {
  const w = th.id || '(无 ID)';
  if (!/^theme_[a-z_]+$/.test(th.id || '')) err(`${w}：主题 ID 应为 theme_ 加小写英文`);
  if (tIds.has(th.id)) err(`${w}：主题 ID 重复`);
  tIds.add(th.id);
  zhen(th.name, `${w}.name`); zhen(th.desc, `${w}.desc`);
  if (!th.members?.length || th.members.length < 2) err(`${w}：至少要串起两张牌`);
  for (const m of th.members || []) if (!cardIds.has(m)) err(`${w}：牌 ${m} 不存在`);
  if (new Set(th.members).size !== th.members.length) err(`${w}：成员重复`);
}
const pairs = new Set();
(graph.contrasts || []).forEach((c, i) => {
  if (!cardIds.has(c.a) || !cardIds.has(c.b) || c.a === c.b) err(`graph.contrasts[${i}]：两张牌不对`);
  const k = [c.a, c.b].sort().join('|');
  if (pairs.has(k)) err(`graph.contrasts[${i}]：对照重复`);
  pairs.add(k);
  zhen(c.text, `graph.contrasts[${i}].text`);
});
for (let n = 1; n <= 10; n++) zhen(graph.numbers?.[n], `graph.numbers.${n}`);
for (let n = 11; n <= 14; n++) zhen(graph.ranks?.[n], `graph.ranks.${n}`);

/* ── 危机识别词：网站用 JS 正则，这里确认每条都能编译，并守住几句典型的对错 ── */
{
  const RE = [];
  for (const p of read('data/safety.json').crisis || []) {
    try { RE.push(new RegExp(p, 'i')); } catch { err(`safety.json：crisis 里的「${p}」不是有效的 JS 正则`); }
  }
  const hit = (s) => RE.some((r) => r.test(s));
  for (const s of ['不想活了', '活着没什么意思', 'I want to die', 'Thinking about suicide']) if (!hit(s)) err(`safety.json：「${s}」应该识别为危机`);
  for (const s of ['我妈让我去死磕那个项目', '最近不想活动', '抽到死神是不是要死了', 'my phone died']) if (hit(s)) err(`safety.json：「${s}」不该识别为危机`);
}

if (errors.length) {
  console.error(`数据校验失败（${errors.length} 项）：\n  - ${errors.join('\n  - ')}`);
  process.exit(1);
}
console.log(`数据校验通过：${cards.length} 张牌，${spreads.length} 个牌阵，${archetypes.length} 个原型，${decans.size} 个旬，${tIds.size} 个主题，${pairs.size} 组对照`);
