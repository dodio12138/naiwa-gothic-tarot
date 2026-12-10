# 小牌低语种子：写作说明

给 56 张小牌各写 **3 条低语种子**。它们会出现在运行时提示词里，标题是「可选的低语（原文照用，或不用）」。模型在解读结尾可以原样引用一句。另一个用处是写低语任务时，作为「已有的低语（看风格，不要照抄）」。

大牌已经有 88 条种子（`ai/semantic_framework/seeds_pilot.json`），写之前先读 15 条左右找口吻，例如：
- 锁是开着的，只是还没人伸手。（恶魔）
- 星光要走很久才到这里，修复也是。（星星）
- 包袱越小，脚越轻；可也装不下太多退路。（愚者）

## 输入
`in_<花色>.json`：每张牌一条，包含以下字段：
- `upright` / `reversed`：站内牌义。
- `scene`：我们画面的描述。
- `visual_symbols`：画面里实际有的东西，每个都有 `id`。
- `traditional_imagery`：传统意象，以及它们在我们画面里的状态（present 一致、altered 改动、absent 没有）。
- `naiwa_specific`：奶蛙版特有的画面。
- `style_do_not_use`：风格元素，不能用。
- `origin`：传统画面。
- `waite_1911`：韦特原文。
- `correspondence`：星象对应。
- `site_whispers_do_not_copy`：网站上已有的低语，不要抄，也不要换几个字改写。

## 每条的要求
1. **一句话，中文 ≤ 24 字**（含标点），可以用一个逗号或分号断成两半。第三人称或无人称，**不用「我」「你」**，不用问号，不用感叹号。
2. **有画面依据**：意象必须是我们画面里看得见的（`visual_symbols`，或 status 不是 absent 的传统意象），用画面里的说法。不要写 absent 的东西，也不要写我们画面里被改掉的传统细节。例如宝剑九的新图里没有蜡烛，星币六撒的是光点不是金币。不要给画面补动作或细节。
3. **不能用风格元素**：哥特建筑、黑玫瑰、暗红玫瑰、荆棘、乌鸦、风格化的夜色和月光，以及 `style_do_not_use` 里列的东西，一律不用。
4. **口吻**：克制、留白、带一点象征。不说教，不喊口号，不预测（「会成功」「终将」「一定」），不替人下结论，不评判，不写「要……才……」式的劝告，不写成鸡汤。
5. **三条要不同**：各用不同的意象，角度也要分开。尽量一条偏这张牌的核心处境，一条偏代价、反面或逆位也能用，一条偏奶蛙式的冷幽默或安静的观察，但仍然是第三人称。
6. **和牌义一致**：可以从传统读法里取义（韦特原文、通行读法），但不要和站内牌义矛盾。宫廷牌写人物的状态和姿态，不要写成星座性格。
7. **英文**：自然的短句，意思一致，不必逐字对应。

## 每条的字段（输出 JSONL，一行一条）
```json
{"seed_id": "seed.wands_10.01", "card_refs": ["wands_10"], "symbol_refs": ["wand_bundle"], "proposition_ref": "none",
 "framework": "naiwa_original", "aphorism": {"zh": "……", "en": "……"}, "expansion_topics": ["负担", "分担"],
 "counterexamples": ["……"], "source_kind": "original_interpretation", "review_status": "draft"}
```
- `symbol_refs`：引用的 `visual_symbols` 的 id，必须是这张牌里有的，可以多个。
- `framework`：只能从下面几种里选。
  - `naiwa_original`：最常用。
  - `traditional_rws`：直接取韦特或通行读法的义。这时要加两个字段：`tradition_basis`（`waite_divinatory` / `waite_symbolism` / `modern_convention` 之一），以及 `tradition_evidence`（韦特原文里的关键短语，英文，≤20 词；没有原文依据的通行读法写空字符串）。
  - 其余可选：`existential_extension`、`dialectical_extension`、`stoic_extension`、`jungian_extension`、`daoist_extension`。
- `source_kind`：一般是 `original_interpretation`；`traditional_rws` 用 `traditional`。
- `expansion_topics`：1～3 个中文主题词。
- `counterexamples`：至少一条「什么情况下不要用这句」。例如：「用户处在无法离开的困境时，不暗示是他背得太多」，或「逆位且用户已经被压垮时不用」。
- `proposition_ref` 固定写 `"none"`（小牌没有命题层）。`review_status` 写 `"draft"`。

## 交付
写到 `out_<花色>.jsonl`，14 张 × 3 条 = 42 行。最后用一两句话报告：哪几张牌的画面意象最难用，或者你拿不准的地方。
