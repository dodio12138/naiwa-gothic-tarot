# 小牌画面标注：独立审查

全程简体中文。另一位标注员已按 `ai/knowledge_base/MINOR_ANNOT_BRIEF.md` 标好了这几张牌（先读这份说明，口径以它为准）。你的工作是**对着原图独立核对**，把错的改对。

## 怎么核
对每张牌：
1. **先看图，自己数**：用 Read 看 `assets-src/chatgpt_art/<card_id>.png`，在读标注之前先自己数花色物件（权杖 / 圣杯 / 宝剑 / 星币）。数量多或有遮挡的，用 Python（PIL）把局部裁出来放大，保存到 `/private/tmp/claude-501/s/698565971506/scratchpad/` 下再看。
2. 再读标注（输入文件里这张牌的那一行），逐条核对：
   - `suit_objects`：数量和你数的是否一致；不一致再仔细数一遍，以你确认的为准，detail 写清每件在哪。
   - `visual_symbols`：每条是否真的在画面里、位置颜色姿态是否写对；有没有漏掉重要元素（尤其是能拿来解读的：动物、植物、水、道具、奶蛙的姿态和视线）。
   - 奶蛙的表情、视线、动作是否按图写（不是按 scene 或传统写）。
   - `compare.traditional`：status 判断是否对；`smith_image` 那几条，是否真的是 Smith 原画上的意象（你没有把握说它对，就在 review_notes 里写「存疑」，不要硬改）；有没有漏掉韦特原文 `waite_1911.picture` 里写到的意象。
   - `style_removed` / `naiwa_kept` 分得对不对（按说明里的口径）。
   - `notes` 里和 scene 不一致的地方是否属实。
3. 引用要对得上：`rws_ref` ↔ `traditional.rws`，`symbol_ref` ↔ `visual_symbols.id`，absent 的条目 `symbol_ref` 为 null，`rws_absent` 等于所有 absent 的 `rws`。

## 输出
- 每张牌输出**改好后的完整一行**（格式和输入完全相同），并多加一个字段 `review`：`{"changed": true/false, "changes": ["改了什么、为什么，一条一句"], "doubts": ["仍拿不准的地方"]}`。没改也要输出原行，`changed` 为 false。
- 只写你被指定的输出文件（JSONL，用 Python `json.dumps(ensure_ascii=False)` 写），不要改其它文件。
- 最后只回复一行：输出路径、张数、改了几张、花色物件数和牌号对不上的牌（列出 card_id 和你数到的数）。
