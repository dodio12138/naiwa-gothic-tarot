// 真实天空（设计稿 V4 的二维版）：按设备的日期、时间与时区，算出太阳、月亮与五颗肉眼行星的真实黄经，
// 画在回归黄道的十二宫与 36 旬上，标出各自落在哪个旬、对应哪张小牌。
// 和天体仪的象征性星图分开：天体仪里七曜的位置是装饰性的排法，这里才是这一刻天上的方位。
// 算法见 src/ephem.js（本地计算，不联网）。由 cosmos.js 传入共用的表与工具，避免循环引用。
import { skyAt } from './ephem.js';

export function makeSky(ctx) {
  const { SIGNS, PLANET, DECANS, BY_ID, R, pt, seg, f, SVG_DEFS, UI, esc, nameOf, cardBtn, en, reduced } = ctx;
  const T = {
    zh: {
      tab: '真实天空', now: '现在', prevM: '前一月', prevD: '前一天', nextD: '后一天', nextM: '后一月', when: '时间',
      tz: (z) => `你的时区 ${z}`, retro: '逆行', station: '留', moon: '月相', lit: (p) => `照亮 ${p}%`,
      phases: ['新月', '娥眉月', '上弦月', '盈凸月', '满月', '亏凸月', '下弦月', '残月'],
      nth: ['第一旬', '第二旬', '第三旬'], sign: (s) => `${s}座`, inDecan: '所在的旬',
      note: '这是按你设备上的日期、时间与时区算出的真实位置：从地球看去、回归黄道（从春分点起算），误差在几角分以内。回归黄道的十二宫是从春分点起每 30° 一段；因为岁差，它们已和天上同名的星座错开将近一个星座。天体落在哪个旬，只说明这一刻它在天上的方位；旬与牌的对应是黄金黎明的象征传统，不是预测。',
      retroNote: '逆行：从地球看去，行星暂时往回走的视运动；「留」是快要转向、几乎不动的时候。',
      hint: '点盘上的天体或列表里的一行，看它此刻落在哪个旬。',
    },
    en: {
      tab: 'Real Sky', tabShort: 'Sky', now: 'Now', prevM: 'Previous month', prevD: 'Previous day', nextD: 'Next day', nextM: 'Next month', when: 'Time',
      tz: (z) => `your time zone, ${z}`, retro: 'Retrograde', station: 'Stationary', moon: 'Moon phase', lit: (p) => `${p}% lit`,
      phases: ['New moon', 'Waxing crescent', 'First quarter', 'Waxing gibbous', 'Full moon', 'Waning gibbous', 'Last quarter', 'Waning crescent'],
      nth: ['1st decan', '2nd decan', '3rd decan'], sign: (s) => s, inDecan: 'Decan',
      note: "Real positions computed from your device's date, time and time zone: geocentric, on the tropical zodiac (counted from the March equinox), accurate to a few arcminutes. Tropical signs are 30° slices measured from the equinox; because of precession they now sit almost a whole sign away from the constellations of the same name. Which decan a body is in only says where it stands in the sky right now — linking decans to cards is the Golden Dawn's symbolic tradition, not a forecast.",
      retroNote: 'Retrograde: seen from Earth, a planet appears to move backwards for a while. Stationary: it is about to turn and barely moves.',
      hint: 'Tap a body on the wheel or a row in the list to see which decan it is in right now.',
    },
  };
  const t = (k) => T[en() ? 'en' : 'zh'][k];
  const st = { date: new Date(), sel: null };
  const DEC = (lon) => { const s = Math.floor(lon / 30), n = Math.floor((lon % 30) / 10); return DECANS.find((d) => d.sign === SIGNS[s].key && d.n === n); };
  const dm = (lon) => { const x = lon % 30, d = Math.floor(x), m = Math.floor((x - d) * 60); return `${d}°${String(m).padStart(2, '0')}′`; };
  const pad2 = (n) => String(n).padStart(2, '0');
  const localValue = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  const tzName = (d) => { const o = -d.getTimezoneOffset(), s = o >= 0 ? '+' : '-', a = Math.abs(o); return `UTC${s}${Math.floor(a / 60)}${a % 60 ? `:${pad2(a % 60)}` : ''}`; };

  // 月相小图：右亮为盈、左亮为亏（北半球看法）
  function moonIcon(elong, r = 15) {
    const w = elong > 180 ? 360 - elong : elong;
    const rx = Math.abs(r * Math.cos((w * Math.PI) / 180));
    const sweep = w < 90 ? 0 : 1;
    const lit = `M0 ${-r}A${r} ${r} 0 0 1 0 ${r}A${f(rx)} ${r} 0 0 ${sweep} 0 ${-r}Z`;
    return `<svg class="sk-moon" viewBox="${-r - 2} ${-r - 2} ${2 * r + 4} ${2 * r + 4}" aria-hidden="true">
      <circle r="${r}" class="dark"/><path d="${lit}" class="lit" ${elong > 180 ? 'transform="scale(-1 1)"' : ''}/></svg>`;
  }

  // 盘面：外环 36 旬、中环十二宫、内圈按真实黄经放天体（挤在一起时错开半径）
  function wheel(sky) {
    const occ = new Set(sky.bodies.map((b) => DEC(b.lon).key));
    const decans = DECANS.map((d) => {
      const l = d.i * 10, c = BY_ID[d.card];
      const [x, y] = pt(l + 5, (R.dOut + R.dIn) / 2);
      return `<g class="sk-dec s-${c.suit} ${occ.has(d.key) ? 'occ' : ''}"><path d="${seg(l, l + 10, R.dIn, R.dOut)}"/><text x="${f(x)}" y="${f(y)}">${c.num}</text></g>`;
    }).join('');
    const signs = SIGNS.map((s) => {
      const l = s.i * 30, [x, y] = pt(l + 15, (R.sIn + R.sOut) / 2);
      return `<g class="sk-sign e-${s.el}"><path d="${seg(l, l + 30, R.sIn, R.sOut)}"/>
        <text class="g" x="${f(x)}" y="${f(y - 15)}">${s.g}&#xFE0E;</text><text class="n" x="${f(x)}" y="${f(y + 24)}">${esc(nameOf(s))}</text></g>`;
    }).join('');
    const ticks = Array.from({ length: 360 }, (_, i) => {
      const len = i % 10 === 0 ? 14 : i % 5 === 0 ? 9 : 4;
      const [a, b] = pt(i, R.scale), [c, d] = pt(i, R.scale - len);
      return `<line x1="${f(a)}" y1="${f(b)}" x2="${f(c)}" y2="${f(d)}"${i % 10 ? '' : ' class="l"'}/>`;
    }).join('');
    // 错开：按黄经排序，和前面已放的天体相距不到 13° 就换到下一层半径
    const LEVELS = [262, 196, 136];
    const placed = [];
    const bodies = sky.bodies.slice().sort((a, b) => a.lon - b.lon).map((b) => {
      let lv = 0;
      while (lv < LEVELS.length - 1 && placed.some((p) => p.lv === lv && Math.abs(((b.lon - p.lon + 540) % 360) - 180) < 13)) lv++;
      placed.push({ lon: b.lon, lv });
      const p = PLANET[b.key], [x, y] = pt(b.lon, LEVELS[lv]);
      const [x1, y1] = pt(b.lon, R.sIn - 2), [x2, y2] = pt(b.lon, LEVELS[lv] + 30);
      return `<line class="sk-ray ${st.sel === b.key ? 'on' : ''}" x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}"/>
        <g class="sk-body ${st.sel === b.key ? 'on' : ''} ${b.retro ? 'retro' : ''}" data-body="${b.key}" tabindex="0" role="button" aria-label="${esc(nameOf(p))}" transform="translate(${f(x)} ${f(y)})">
          <circle class="o" r="30"/><text class="g" y="2">${p.g}&#xFE0E;</text>${b.retro ? `<text class="r" x="24" y="-20">℞</text>` : ''}</g>`;
    }).join('');
    const marks = sky.bodies.map((b) => { const [x, y] = pt(b.lon, R.sIn - 9); return `<circle class="sk-mark" cx="${f(x)}" cy="${f(y)}" r="5"/>`; }).join('');
    return `
    <svg class="cz-svg sk-svg" viewBox="-540 -540 1080 1080" role="group" aria-label="${esc(t('tab'))}">
      <defs>${SVG_DEFS}<clipPath id="sk-core"><circle r="${R.core - 12}"/></clipPath></defs>
      <circle r="${R.limb + 30}" fill="url(#czhalo)" class="cz-aura"/>
      <circle class="cz-line" r="${R.limb}"/><circle class="cz-line thin" r="${R.limb - 5}"/>
      <circle class="cz-line" r="${R.scale}"/><g class="cz-ticks">${ticks}</g>
      <g>${decans}</g><g>${signs}</g>
      <circle class="cz-line" r="${R.dOut}"/><circle class="cz-line" r="${R.sIn}"/><circle class="cz-line thin" r="${R.sIn - 7}"/>
      <circle class="cz-line orbit" r="${LEVELS[0]}"/>
      <g>${marks}</g><g>${bodies}</g>
      <circle r="${R.core + 30}" fill="url(#czhalo)"/>
      <circle class="cz-line core" r="${R.core}"/><circle class="cz-line thin" r="${R.core - 7}"/>
      <image href="${UI('naidan-avatar.webp')}" x="${-R.core + 12}" y="${-R.core + 12}" width="${(R.core - 12) * 2}" height="${(R.core - 12) * 2}" clip-path="url(#sk-core)" class="cz-naiwa"/>
    </svg>`;
  }

  function listHTML(sky) {
    return sky.bodies.map((b) => {
      const p = PLANET[b.key], d = DEC(b.lon), g = SIGNS[Math.floor(b.lon / 30)];
      const flag = b.station ? `<em class="sk-flag">${t('station')}</em>` : b.retro ? `<em class="sk-flag">℞ ${t('retro')}</em>` : '';
      return `<div class="sk-row ${st.sel === b.key ? 'on' : ''}" data-row="${b.key}">
        <button type="button" class="sk-head" data-body="${b.key}" aria-pressed="${st.sel === b.key}">
          <span class="sk-g">${p.g}&#xFE0E;</span>
          <span class="sk-txt"><b>${esc(nameOf(p))}${flag}</b><small>${g.g}&#xFE0E; ${esc(nameOf(g))} ${dm(b.lon)} · ${t('nth')[d.n]}</small></span>
        </button>
        ${cardBtn(d.card, true)}
      </div>`;
    }).join('');
  }

  function bodyHTML() {
    const sky = skyAt(st.date);
    const pct = Math.round(sky.moon.illum * 100);
    const when = st.date.toLocaleString(en() ? 'en-GB' : 'zh-CN', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'short', hour: '2-digit', minute: '2-digit' });
    return `
      <div class="cz-wheel sk-wheel">${wheel(sky)}</div>
      <aside class="cz-info sk-info">
        <div class="sk-ctl" role="group" aria-label="${t('when')}">
          <button type="button" class="sk-step" data-sk="-30" aria-label="${t('prevM')}" title="${t('prevM')}">«</button>
          <button type="button" class="sk-step" data-sk="-1" aria-label="${t('prevD')}" title="${t('prevD')}">‹</button>
          <input class="sk-dt" type="datetime-local" min="1900-01-01T00:00" max="2100-12-31T23:59" value="${localValue(st.date)}" aria-label="${t('when')}">
          <button type="button" class="sk-step" data-sk="1" aria-label="${t('nextD')}" title="${t('nextD')}">›</button>
          <button type="button" class="sk-step" data-sk="30" aria-label="${t('nextM')}" title="${t('nextM')}">»</button>
        </div>
        <p class="sk-when">${esc(when)} <small>（${t('tz')(tzName(st.date))}）</small><button type="button" class="sk-now" data-sk="now">${t('now')}</button></p>
        <div class="sk-moonrow">${moonIcon(sky.moon.elong)}<span><b>${t('moon')}</b>${t('phases')[sky.moon.phase]} · ${t('lit')(pct)}</span></div>
        <p class="cz-hint">${t('hint')}</p>
        <div class="sk-list">${listHTML(sky)}</div>
        <p class="cz-note">${t('retroNote')}</p>
        <p class="cz-note">${t('note')}</p>
      </aside>`;
  }

  let root = null;
  const box = () => root?.querySelector('.sk');
  // 只换盘面、时间、月相和列表；日期输入框正在编辑时不动它
  function refresh() {
    const b = box();
    if (!b) return;
    const tmp = document.createElement('div');
    tmp.innerHTML = bodyHTML();
    for (const sel of ['.sk-wheel', '.sk-when', '.sk-moonrow', '.sk-list']) b.querySelector(sel).replaceWith(tmp.querySelector(sel));
    const dt = b.querySelector('.sk-dt');
    if (document.activeElement !== dt) dt.value = tmp.querySelector('.sk-dt').value;
  }
  function select(key) {
    st.sel = st.sel === key ? null : key;
    ctx.audio()?.click();
    refresh();
    if (st.sel && innerWidth < 900) box().querySelector(`[data-row="${key}"]`)?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'nearest' });
  }

  return {
    label: () => t('tabShort') || t('tab'),   // 标签栏放四个标签，英文用短名
    html: () => `<div class="cz-astro sk">${bodyHTML()}</div>`,
    mount(r) { root = r; },
    now() { st.date = new Date(); },
    onClick(e) {
      const s = e.target.closest('[data-sk]');
      if (s) {
        const v = s.dataset.sk;
        if (v === 'now') st.date = new Date();
        else { const d = new Date(st.date); d.setDate(d.getDate() + +v); st.date = d; }
        ctx.audio()?.click();
        refresh();
        return true;
      }
      const b = e.target.closest('[data-body]');
      if (b) { select(b.dataset.body); return true; }
      return false;
    },
    onKey(e) {
      if ((e.key === 'Enter' || e.key === ' ') && e.target.closest('.sk-body')) { e.preventDefault(); select(e.target.closest('.sk-body').dataset.body); return true; }
      return false;
    },
    onInput(e) {
      if (!e.target.matches('.sk-dt') || !e.target.value) return;
      const d = new Date(e.target.value);   // datetime-local 按本地时间解析
      if (Number.isNaN(d.getTime()) || d.getFullYear() < 1900 || d.getFullYear() > 2100) return;
      st.date = d;
      refresh();
    },
  };
}
