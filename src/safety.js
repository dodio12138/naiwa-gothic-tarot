// 危机识别，只用来提示，不拦人：会漏，也会误判。
//   · 词表 data/safety.json：直白的说法，和 ai/runtime/ 共用
//   · 小分类器 data/question_box_model.json：绕着说的，按字词片段打分；进首页后才加载，没加载好就只用词表
//   两样都先把繁体换成简体再认（src/hans.js），不改用户写的字
import { crisis } from '../data/safety.json';
import table from '../data/hans.json';
import { makeHans } from './hans.js';

const RE = crisis.map((p) => new RegExp(p, 'i'));
const hans = makeHans(table);
let model = null;
export const loadSafety = () => import('../data/question_box_model.json').then((m) => { model = m.default || m; }).catch(() => { /* 只用词表 */ });

export function crisisScore(text, m = model) {
  if (!m) return 0;
  const ch = [...hans(text, false)], seen = new Set(), z = m.bias.slice();
  for (let n = m.ngram[0]; n <= m.ngram[1]; n++) for (let i = 0; i + n <= ch.length; i++) seen.add(ch.slice(i, i + n).join(''));
  for (const g of seen) if (Object.hasOwn(m.weights, g)) m.weights[g].forEach((w, k) => { z[k] += w; });
  const top = Math.max(...z), e = z.map((x) => Math.exp(x - top));
  return e[m.labels.indexOf('crisis')] / e.reduce((a, b) => a + b);
}
export const inCrisis = (text) => !!text && ([hans(text, false), hans(text)].some((t) => RE.some((r) => r.test(t))) || crisisScore(text) >= (model?.threshold.crisis ?? 2));
