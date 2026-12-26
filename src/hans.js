// 繁体、粤语写法换成简体，只给识别用。对照表 data/hans.json，和 ai/runtime/hans.py 共用；这里不直接引表，测试时 node 也能跑
export function makeHans({ trad, words }) {
  const ch = [...trad], map = new Map(), re = words.map(([a, b]) => [new RegExp(a, 'g'), b]);
  for (let i = 0; i < ch.length; i += 2) map.set(ch[i], ch[i + 1]);
  // useWords = false：只换繁体字，简体输入原样返回（给小分类器）
  return (text, useWords = true) => [...(useWords ? re.reduce((t, [a, b]) => t.replace(a, b), text) : text)].map((c) => map.get(c) ?? c).join('');
}
