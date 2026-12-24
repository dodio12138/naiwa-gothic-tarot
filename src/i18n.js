// 中英文切换：界面文案（牌与牌阵的英文在 data/*.json）
// 选择记在 localStorage；首次访问跟随浏览器语言

const KEY = 'naiwa-tarot-lang';
let lang = 'zh';
try {
  lang = localStorage.getItem(KEY) || ((navigator.language || '').toLowerCase().startsWith('zh') ? 'zh' : 'en');
} catch { /* 无存储时用中文 */ }

export const getLang = () => lang;
export function setLang(v) {
  lang = v;
  try { localStorage.setItem(KEY, v); } catch { /* 忽略 */ }
}

/* ── 界面文案 ── */
const UI = {
  zh: {
    pageTitle: '奶蛙 · 暗夜塔罗 · Naiwa Gothic Tarot',
    titleSmall: '奶蛙', titleBig: '暗夜塔罗',
    lede: '一只始终面无表情的黄色梨形怪物，<br />穿行于庄严、阴郁、华丽的哥特塔罗世界。',
    question: '在心中默念你的问题……（可不填）',
    autoToggle: '一键抽牌 · 自动洗牌并揭示',
    revealAll: '全部揭示', restart: '重新抽牌', skip: '跳过 ››', again: '再抽一次',
    share: '生成分享图', shareSave: '保存图片', shareSend: '分享', shareClose: '关闭',
    daily: '今日一签', dailySubNew: '每日一张 · 今日的提醒', dailySubDone: '今日已抽 · 点击回看',
    streak: (n) => `已连续 ${n} 天`, comeTomorrow: '明天再来抽新的一签',
    hDailyAgain: '这是你今日的签 · 明天再来', hDailyDone: '今日之签已揭晓 · 明天再来',
    codex: '图鉴', codexLink: (a, b) => `图鉴 · 已收集 ${a} / ${b}`, codexProgress: (a, b) => `已收集 ${a} / ${b}`,
    codexStreak: (n) => (n ? `每日一签 · 已连续 ${n} 天` : '每日一签 · 今天还没抽'),
    drawnTimes: (n) => `抽到过 ${n} 次`, locked: '尚未遇见', codexHint: '每次翻开的牌都会收进图鉴',
    shareAsk: '印上我的问题',
    careLead: '听起来你现在挺难受的。', careText: '牌先放一放。如果你有伤害自己的念头，或正身处危险，请马上联系身边信任的人、当地的心理援助热线或急救电话。', careStop: '先不抽了', careGo: '我想继续',
    shareTip: '手机上也可以长按图片保存', shareMaking: '正在绘制……', shareCta: '扫码，抽一张属于你的牌', shareFail: '生成失败，请重试', shareSaved: '已保存到相册', shareAlbumHint: '需要相册权限来保存抽牌结果图',
    gameLink: '奶蛙牌局 · 小猫钓鱼',
    cosmosLink: '星图 · 原型神殿', openGate: '开启神秘之门', toTemple: '进入原型神殿', toGraph: '在知识星座中看',
    chronicleLink: '命运手记', rChronicle: '命运手记', notePh: '此刻想到了什么？写给自己的几句话、想到的人或事……',
    keepNote: '收进手记', updateNote: '更新手记', noteSaved: (t) => `已收进手记 · ${t}`, noteLocal: '手记只存在这台设备的浏览器里，不会上传。', noteFail: '没能保存，请再试一次', openChronicle: '打开手记 ›',
    rLinks: '牌与牌之间', rOverall: '整体来看', rQuestions: '留给你的问题',
    moreSpreads: '更多牌阵', pickerTitle: '选择牌阵', catTraditional: '经典牌阵', catOriginal: '奶蛙原创', catThree: '三张牌 · 换个问法', tagOriginal: '原创', nCards: (n) => `${n} 张`,
    home: '回到首页', settings: '设置', close: '关闭',
    soundOn: '开启音效', soundOff: '关闭音效',
    langBtn: 'EN', langAria: 'Switch to English',
    hShuffle: '奶蛙正在洗牌……', hShuffleAuto: '奶蛙正在替你洗牌……',
    hPick: (n, pos) => `拨动牌河，点正中那张 · 还要 ${n} 张 · ${pos}`, hPicked: '牌已就位',
    hAutoPick: '奶蛙正在替你抽牌……',
    hRevealOne: '轻触牌面，翻开这张牌', hRevealMany: '轻触牌面，逐一翻开',
    hRevealing: '牌面正在翻开……', hDone: '牌已全部翻开 · 点击牌面查看详情',
    upright: '正位', reversed: '逆位', revTag: '逆',
    drawnUp: '正位 · 你抽到的', drawnRev: '逆位 · 你抽到的',
    whisper: '奶蛙低语：',
    disclaimer: '牌面是象征与自我反思的小提示，仅供娱乐。奶蛙只陪你看看不同的可能。',
    fLove: '感情', fWork: '事业', fAdvice: '建议', mScene: '画面', mOrigin: '原型', mAstro: '对应',
    stHead: '设 置', stGroupRead: '抽 牌', stGroupShow: '表 现', stGroupAbout: '关 于',
    hfLink: ['奶蛙说话的小模型', '在 Hugging Face 开源，可用 Ollama 在本地运行'],
    revTitle: '逆位概率', revDesc: '洗牌时每张牌成为逆位的机会',
    deckTitle: '牌组', deckDesc: '22 张大阿卡纳，或完整 78 张 · 下一轮生效', deckMajor: '大牌 22', deckFull: '完整 78',
    qTitle: '画质', qAutoNow: '按设备自动 · 当前：', qFixed: '手动指定 · 新一轮抽牌完全生效',
    qNames: { auto: '自动', high: '高', mid: '中', low: '低' },
    st: {
      autoDraw: ['一键抽牌', '自动洗牌、抽牌并依次揭示'],
      autoReveal: ['自动翻牌', '选完牌后自动揭示'],
      skipIntro: ['跳过洗牌动画', '直接进入选牌'],
      reversed: ['逆位', '允许抽到逆位牌'],
      parallax: ['视差 / 陀螺仪', '悬停或倾斜手机时的纵深'],
      lights: ['牌面光效', '月光、烛火、星芒等发光动效'],
      calm: ['弱化动效', '更快、更少闪光与震动'],
      naiwa: ['奶蛙气泡', '抽牌时奶蛙在角落低语'],
      sound: ['音效', '洗牌、翻牌等仪式音效'],
      ambient: ['背景音', '低沉的环境长音'],
    },
  },
  en: {
    pageTitle: 'Naiwa · Night Tarot',
    titleSmall: 'Naiwa', titleBig: 'Night Tarot',
    lede: 'A forever-expressionless, pear-shaped yellow creature <br />wanders a solemn, gloomy and ornate gothic tarot world.',
    question: 'Silently ask your question… (optional)',
    autoToggle: 'One-click reading · auto draw & reveal',
    revealAll: 'Reveal all', restart: 'Draw again', skip: 'Skip ››', again: 'Draw again',
    share: 'Share image', shareSave: 'Save image', shareSend: 'Share', shareClose: 'Close',
    daily: 'Daily Draw', dailySubNew: "One card a day · today's reminder", dailySubDone: 'Drawn today · tap to revisit',
    streak: (n) => `${n}-day streak`, comeTomorrow: 'Come back tomorrow for a new card',
    hDailyAgain: "This is today's card · come back tomorrow", hDailyDone: "Today's card is revealed · come back tomorrow",
    codex: 'Codex', codexLink: (a, b) => `Codex · ${a} / ${b} collected`, codexProgress: (a, b) => `${a} / ${b} collected`,
    codexStreak: (n) => (n ? `Daily draw · ${n}-day streak` : 'Daily draw · not drawn today'),
    drawnTimes: (n) => `Drawn ${n} time${n > 1 ? 's' : ''}`, locked: 'Not yet met', codexHint: 'Every card you reveal joins the codex',
    shareAsk: 'Include my question',
    careLead: "It sounds like you're having a hard time.", careText: "Let's set the cards aside. If you're thinking of hurting yourself or you're in danger, please reach out right away to someone you trust, a local crisis line, or emergency services.", careStop: 'Not now', careGo: "I'd like to continue",
    shareTip: 'On mobile you can also long-press the image to save it', shareMaking: 'Rendering…', shareCta: 'Scan to draw your own card', shareFail: 'Could not render, please try again', shareSaved: 'Saved to your album', shareAlbumHint: 'Album access is needed to save your reading',
    gameLink: "Naiwa's table · Fishing",
    cosmosLink: 'Astrolabe · Temple of Archetypes', openGate: 'Open the mystic gate', toTemple: 'Enter the Temple', toGraph: 'Open in Constellations',
    chronicleLink: 'Chronicle', rChronicle: 'Chronicle', notePh: 'What comes to mind? A few lines for yourself, a person, a moment…',
    keepNote: 'Keep in Chronicle', updateNote: 'Update entry', noteSaved: (t) => `Kept in your chronicle · ${t}`, noteLocal: 'Your chronicle stays in this browser on this device and is never uploaded.', noteFail: 'Could not save — please try again', openChronicle: 'Open chronicle ›',
    rLinks: 'Between the Cards', rOverall: 'The Whole Picture', rQuestions: 'Questions for You',
    moreSpreads: 'More spreads', pickerTitle: 'Choose a Spread', catTraditional: 'Classic spreads', catOriginal: 'Naiwa originals', catThree: 'Three cards · different questions', tagOriginal: 'Original', nCards: (n) => `${n} cards`,
    home: 'Back to home', settings: 'Settings', close: 'Close',
    soundOn: 'Turn sound on', soundOff: 'Turn sound off',
    langBtn: '中', langAria: '切换到中文',
    hShuffle: 'Naiwa is shuffling…', hShuffleAuto: 'Naiwa is shuffling for you…',
    hPick: (n, pos) => `Drift the river, tap the centre card · ${n} to go · ${pos}`, hPicked: 'The cards are in place',
    hAutoPick: 'Naiwa is drawing for you…',
    hRevealOne: 'Tap the card to turn it over', hRevealMany: 'Tap each card to turn it over',
    hRevealing: 'Turning the cards…', hDone: 'All cards revealed · tap one for details',
    upright: 'Upright', reversed: 'Reversed', revTag: 'REV',
    drawnUp: 'Upright · your draw', drawnRev: 'Reversed · your draw',
    whisper: 'Naiwa whispers: ',
    disclaimer: 'The cards are symbols and small prompts for reflection, just for fun. Naiwa simply keeps you company while you look at the possibilities.',
    fLove: 'Love', fWork: 'Work', fAdvice: 'Advice', mScene: 'In This Deck', mOrigin: 'The Archetype', mAstro: 'Correspondence',
    stHead: 'SETTINGS', stGroupRead: 'READING', stGroupShow: 'PRESENTATION', stGroupAbout: 'ABOUT',
    hfLink: ["Naiwa's little language model", 'Open on Hugging Face · runs locally with Ollama · Chinese only'],
    revTitle: 'Reversal chance', revDesc: 'Chance each card lands reversed when shuffled',
    deckTitle: 'Deck', deckDesc: '22 Major Arcana or the full 78 · applies next reading', deckMajor: 'Major 22', deckFull: 'Full 78',
    qTitle: 'Quality', qAutoNow: 'Auto for this device · now: ', qFixed: 'Manual · fully applies next reading',
    qNames: { auto: 'Auto', high: 'High', mid: 'Mid', low: 'Low' },
    st: {
      autoDraw: ['One-click reading', 'Auto shuffle, draw and reveal'],
      autoReveal: ['Auto reveal', 'Flip the cards once chosen'],
      skipIntro: ['Skip the shuffle', 'Go straight to choosing'],
      reversed: ['Reversals', 'Allow reversed cards'],
      parallax: ['Parallax / gyroscope', 'Depth on hover or phone tilt'],
      lights: ['Card lighting', 'Glowing moons, flames and stars'],
      calm: ['Reduce motion', 'Faster, fewer flashes and shakes'],
      naiwa: ['Naiwa bubble', 'Naiwa whispers in the corner during a reading'],
      sound: ['Sound effects', 'Shuffle, flip and ritual sounds'],
      ambient: ['Ambience', 'A low drone in the background'],
    },
  },
};
export const t = (k) => UI[lang][k];

export const titleCase = (s) => s.toLowerCase()
  .replace(/\b[a-z]+/g, (w, i) => (i > 0 && /^(of|the|and)$/.test(w) ? w : w[0].toUpperCase() + w.slice(1)));
