// 本地 AI 解读（可选）：本机跑着 ai/runtime/server.py（npm run ai）时，解读面板多一段奶蛙的 AI 解读。
// 接口经 Vite 的 /api 代理访问；探测不到、出错或超时都静默退回静态牌义，线上 GitHub Pages 和 B 站版不探测。
import { BILI } from './bili.js';

const API = '/api';
const PROBE_TTL = 30_000;   // 探测结果缓存 30 秒：中途启动 / 关掉接口后，下一次解读就能跟上
let probe = null, probedAt = 0;

const enabled = () => !BILI && !/\.github\.io$/.test(location.hostname);

async function getJSON(url, opts = {}, ms = 2000) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(url, { ...opts, signal: ctl.signal });
    if (!r.ok) return null;
    return await r.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** 接口能用（Ollama 在、模型已导入）时返回 true */
export function aiAvailable() {
  if (!enabled()) return Promise.resolve(false);
  if (!probe || Date.now() - probedAt > PROBE_TTL) {
    probedAt = Date.now();
    probe = getJSON(`${API}/health`).then((d) => !!d?.ok);
  }
  return probe;
}

/**
 * @param req { spread_id, cards: [{ card_id, orientation, position_id }], question, lang }
 * @returns  解读文字；失败返回 null
 */
export async function aiReading(req) {
  // 小模型在 CPU 上跑多张牌阵要分步生成，给足时间
  const d = await getJSON(`${API}/reading`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(req),
  }, 240_000);
  return d?.output || null;
}
