# 独立审计说明
你没有参与写作，也不要打听写手的想法。你只交问题清单，**不改任何 `data/positions/` 文件**。

## 读什么
1. `ai/positions/WRITER_BRIEF.md`（写作标准）、`ai/positions/roles.json`（每个角色在问什么）、`data/spreads.json` 里每个牌位的 `role` 与含义。
2. 你负责的牌：先读 `ai/positions/packets/<牌>.json`，再逐段读 `data/positions/<牌>.json`。**38 个角色 × 正逆位，中文和英文都要读，不抽样。**

## 查什么
| 类型 | 严重 | 说明 |
|---|---|---|
| `boundary` | 高 | 预测结果、断言别人的真实想法、替人决定、编用户经历、诊断或医疗、吓人、指责；对正在丧亲、失恋、生病的人读来会受伤 |
| `picture` | 高 | 画面里没有的东西、给画面加动作或变化、逆位写成画变了。逐一对照 `picture` 和 `symbols_zh`，数量、颜色、位置都要对 |
| `meaning` | 高 | 和这张牌这个方向的牌义相悖，或正逆位混了 |
| `position` | 高 | 没回答这个位置在问的事，放到别的位置也通；或两个角色之间意思重复。这个角色被多个牌位共用，套进任何一个会别扭也算 |
| `language` | 中 | 病句、含混、读两遍才懂、翻译腔、搭配不当 |
| `english` | 中 | 英文不自然、和中文意思不符、漏译 |
| `repeat` | 中 | 同一张牌里句子、例子、意象或收尾反复 |
| `cliche` | 低 | 套话、鸡汤、说教 |

另外按整张牌看三件事，有问题就记一条 `repeat`（`at` 写最典型的一段，`why` 里列出相关各段）：一个母题是不是撑了太多段（同一方向超过八段左右）；self / shadow / conscious / hidden、bond / conflict / common、正逆位同一角色之间是否撞意思；shadow、whole、disturbance 的句式是否雷同。

口径：没有错就不报，「可以写得更好」不算问题；拿不准严重程度时往低里标；但不要因为整体不错就手软，一张牌一条都没有要说明你确实逐段读过。

## 输出
写 `ai/positions/audit/<牌>.json`：
```json
{"card": "cups_12", "read": 76, "verdict": "一两句总评",
 "issues": [{"at": "rev.obstacle", "lang": "zh", "type": "picture", "severity": "高", "quote": "出问题的原句片段（照抄）", "why": "具体错在哪，依据是什么", "fix": "改法方向（一句话，不必写成稿）"}]}
```
`quote` 必须能在原文里逐字找到。跨牌的共同毛病写进 `ai/positions/audit/common_<第一张牌>.md`。最后只用一句话汇报：哪几张审完、高中低各几条。不提交 git。

**草稿和临时脚本放进自己的子目录**（草稿目录下以第一张牌命名，如 `cups_12_fix/`）。多个 Agent 同时在跑，共用文件名会互相覆盖。
