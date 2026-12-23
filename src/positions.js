// 按牌位解读：同一张牌落在「过去」「阻碍」「建议」各有一段自己的话（data/positions/<牌>.json，中英同表）。
// 每张牌单独成块、抽到才加载；没加载到时由调用方退回通用牌义。写作与审计见 ai/positions/README.md
const FILES = import.meta.glob('../data/positions/*.json');
const cache = new Map();

/** 预先加载几张牌；全部有结果（成功或失败）后返回 */
export function loadPositions(ids) {
  return Promise.all([...new Set(ids)].map(async (id) => {
    if (cache.has(id)) return;
    const load = FILES[`../data/positions/${id}.json`];
    if (!load) return;
    try { cache.set(id, (await load()).default); } catch { /* 网络不好：用通用牌义，下次再试 */ }
  }));
}

/** 这张牌在这个角色上的解读；没有就返回 null */
export const positionText = (id, reversed, role, en) => cache.get(id)?.[reversed ? 'rev' : 'up']?.[role]?.[en ? 'en' : 'zh'] ?? null;
