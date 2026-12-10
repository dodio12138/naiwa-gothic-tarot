# 小牌画面标注说明（56 张）

全程简体中文（`en` 字段写英文）。目的：给 AI 解读准备「这张牌面上真实画着什么」，以及它和韦特传统画面的对照。模型只能说画面里有的东西，所以这份标注要**只写看得见的、写准**。

## 你要看的东西
- 牌面原图：`assets-src/chatgpt_art/<card_id>.png`（1024×1536，用 Read 工具直接看图）。网站用的 `public/cards/art-full/<card_id>.webp` 是同一张图。
- 站内的画面描述（生图时写的提示，和实际画面常有出入）：`data/cards.json` 里这张牌的 `scene.zh`。
- 韦特 1911 原文的画面描述：`ai/knowledge_base/cards_minor.json` 里这张牌的 `waite_1911.picture`（英文，很简短）。
- 大牌标注样例（格式照抄）：`data/visual_symbols.json`（画面）和 `ai/knowledge_base/imagery_compare_pilot.json`（对照）。

## 每张牌输出一行 JSON
```json
{"card_id": "cups_05",
 "artwork": {
   "artwork_id": "naiwa.classic.cups_05", "card_id": "cups_05", "artwork_version": 1,
   "image": "public/cards/art-full/cups_05.webp",
   "visual_description": {"zh": "一两句话概括整幅画", "en": "..."},
   "suit_objects": {"kind": "cup", "count": 5, "detail": "两只立在河边石上，三只倒在草地上往外流水"},
   "visual_symbols": [{"id": "fallen_cups", "region": "前景", "zh": "...", "en": "...", "rws_ref": "three_spilled_cups"}],
   "rws_absent": ["bridge_keep"],
   "naiwa_specific": ["白百合"],
   "lighting": {"zh": "...", "en": "..."},
   "notes": "和 scene 描述不一致的地方；数不清、看不准的地方",
   "review_status": "draft"},
 "compare": {
   "traditional": [{"rws": "three_spilled_cups", "zh": "倒在地上的三只杯", "status": "present", "symbol_ref": "fallen_cups", "basis": "waite_text", "note": ""}],
   "style_removed": [{"id": "gothic_castle", "zh": "远处山上的哥特城堡与废墟", "note": ""}],
   "naiwa_kept": [{"id": "white_lilies", "zh": "四周的白百合", "note": ""}]}}
```

### artwork 部分
- `visual_symbols`：画面里看得见的每个有意义的元素一条，`id` 用英文 snake_case，`region` 用「前景 / 中央 / 左侧 / 右上 / 背景 / 奶蛙手中 ……」。`zh` 写具体：颜色、姿态、数量、位置。对应韦特传统意象的，`rws_ref` 填 compare 里那条的 `rws` 键；没有对应的填 `null`。风格化元素（哥特城堡、满月等）也要列进来，`rws_ref` 为 `null`。
- `suit_objects`：**数清楚**花色物件（权杖 wand / 圣杯 cup / 宝剑 sword / 星币 pentacle）的数量，写清每件在哪、什么状态。数不清就如实写「约 N 根，可能被遮挡」并在 notes 说明。数量和牌号不一致要写出来。
- `rws_absent`：韦特传统画面里有、我们画面里没有的意象键（就是 compare 里 status 为 absent 的那些 `rws`）。
- `naiwa_specific`：画面里传统没有的元素的中文短名（风格化的和保留的都算，和大牌一样）。
- `notes`：和 `scene.zh` 不一致的地方（比如 scene 说「三只杯倒在地上」但画面是两只）；奶蛙的朝向、表情、动作要按图写，不要按 scene 写。

### compare 部分
- `traditional`：列出韦特（Smith-Waite 1909 画面）这张牌的主要意象，每条判断我们的画面：
  - `present`：一致；`altered`：有，但有改动（在 note 写清楚改了什么）；`absent`：画面里没有。
  - `basis`：`waite_text`（韦特 1911 原文 `waite_1911.picture` 里写到的）或 `smith_image`（原文没写、但 Smith 原画上有的通行意象）。`smith_image` 只写你有把握的，没把握的不要列。
  - 人物都由奶蛙代替：传统里的人物对应到奶蛙时算 `altered`，note 写「人物由奶蛙代替」，再写姿态、衣着的差别；传统里有好几个人而我们只有一个奶蛙，也写清楚。
- `style_removed`：哥特与风格化夜晚元素，**不进 AI 数据**。包括：哥特城堡 / 尖塔 / 拱门 / 废墟 / 彩窗 / 拱桥（哥特建筑）、满月 / 血月 / 夜空化 / 星云银河、黑玫瑰与暗红近黑的玫瑰、蜡烛与烛台、紫色云雾。传统本来就有的东西（比如传统画面里本来就有桥、城堡、夜色）不算风格化，按 traditional 处理，note 写「传统也有」。
- `naiwa_kept`：传统没有、也不属于上面风格化类的其它元素（白百合、溪流、某种花、奶蛙的特别姿态或道具……）。这些作为「奶蛙版特有画面」保留，可以被 AI 提到，但不能说成传统。
- 判断不准放哪一类，写进 note。
- 试标后定下的口径：
  - 和黑玫瑰成套的金色荆棘藤、哥特雕花家具和镂空纹饰，算 `style_removed`。
  - 传统本来就有、只是被画成哥特样式的东西（比如传统的小城楼被画成哥特城堡），本体放 traditional（`altered`），哥特样式另记一条 `style_removed`。
  - 衣着上的刺绣、花纹这类小装饰不必单列 `naiwa_kept`，写在对应 visual_symbol 的描述里就行。只有能拿来解读的东西（花、树、水、动物、道具、奶蛙的姿态）才进 `naiwa_kept`。
  - 奶蛙的表情和视线要按图写；和传统人物情绪不一样的（比如传统哀伤、我们在淡笑），一定写进 note。

## 规则
- **只写看得见的**。不要按牌义、按 scene、按传统去「补」画面。看不清就写看不清。
- 不要改任何仓库文件；只写你被指定的输出文件（JSONL，每行一张牌，用 Python `json.dumps(ensure_ascii=False)` 写）。
- 最后只回复一行：输出路径、张数、有疑问的牌和原因（一句话）。
