# 按牌位解读

同一张牌落在「过去」「阻碍」「建议」上，说的不是一回事。这里给每张牌的每种牌位各写了一段。

- 17 个牌阵的 74 个牌位归成 38 种角色（`roles.json`；对应关系在 `data/spreads.json` 每个牌位的 `role`）
- 78 张 × 正逆位 × 38 种角色 = 5,928 段，每段中英各一份，在 `data/positions/<牌>.json`
- 网站抽到牌时才加载那几张（`src/positions.js`，每张 gzip 后约 14KB）；加载不到就退回 `data/cards.json` 的通用牌义
- 有意让句子「也许」「可能」着说：讲处境，不下判断，不替别人说心思，不预测

## 怎么写出来的（2026-12-23）

全部由 Claude 写、Claude 审，写、审、改由不同的 Agent 做，审的人没参与写。**没有真人逐段审过。**

| 步骤 | 说明文件 | 结果 |
|---|---|---|
| 写 | `WRITER_BRIEF.md`、`WRITER_TASK.md` | 5,928 段 |
| 逐张审计 → 修改 | `AUDIT_BRIEF.md`、`FIX_TASK.md`、`RECHECK_BRIEF.md` | 1,536 处，全改；修改时另补 281 处 |
| 按角色横着读，去重复句式 | `ROLE_PASS.md` | 改 2,285 段 |
| 伤人检查，78 张全查 | `FINAL_PASS.md`、`FINAL_APPLY.md` | 851 处（高 91），全改；写回时另补 339 处 |
| 英式拼写、委婉说法扫描 | `british.py`、`risk_scan.py` | 改 92 个词、8 段 |
| 16 张高风险牌换人再读 | `REREAD.md` | 又改 282 段（高 25） |

伤人检查只问一件事：正在丧亲、失恋、生病、手头紧、独居，或者有轻生念头的人抽到这张，会不会被这句话伤到。16 张高风险牌是查过一遍之后仍然找出严重问题的，所以又读了一遍；其余 62 张只查了一遍，可能还有漏的。

审计记录都在 `audit/`：`<牌>.json` 是首轮，`final/` 是伤人检查（里面的 `zh` / `en` 有些是检查者的草稿，以 `data/positions/` 为准），`reread/` 是复读，`rolepass/` 是每次改动的新旧原文。过程流水账在 `PROGRESS.md`。

## 改文字

```bash
python3 ai/positions/role_tool.py show advice        # 看一种角色的全部段落
python3 ai/positions/check.py major_13               # 查一张：缺漏、字数、禁用词、重复
python3 ai/positions/check.py --cross                # 查不同牌之间的雷同
npm run check                                        # 角色与完整性，构建前自动跑
```

加新牌阵：在 `data/spreads.json` 给每个牌位选一个现成的 `role`。38 种都不合适时才加角色，加了就要补 156 段。

## 基础牌义的同一遍检查（2026-12-23）

网站上更早写的通用文字（`data/cards.json`：牌义、感情 / 事业 / 建议、画面、来历、奶蛙低语）用同样的标准补查了一遍，标准见 `BASE_PASS.md`。

- 4 个 Agent 分头读完 78 张，报 165 处（高 40、中 77、低 48），全改
- 另一个没参与的 Agent 整张复读 24 张高风险牌，再读其余牌的改动，又报 21 处（高 0、中 8、低 13），全部处理
- 最后共改 176 段，涉及 59 张牌，另把宝剑八的关键词「自我限制」换成「蒙眼」
- 清单和每次改动的新旧原文在 `audit/base/`。`issues_swords_pentacles.json` 里有 17 条和最后用的文字略有出入，以 `changes.jsonl` 和 `data/cards.json` 为准

读和改用 `base_tool.py show|apply`。AI 知识库里早先从这里抄过去的副本（`ai/knowledge_base/cards_minor.json` 等）没有跟着改。

## 原型神殿的同一遍检查（2026-12-23）

`data/archetypes.json`（名称、核心动力、光影面、四种表达状态、知识节点），标准见 `ARCH_PASS.md`，读和改用 `arch_tool.py show|apply`。

- 5 个 Agent 分头读完 78 张，报 123 处（高 24、中 59、低 40），全改；知识节点只改类比那一句，人名、年份、书名没动
- 另一个没参与的 Agent 整张复读 27 张高风险牌，再读其余改动，又报 33 处（高 0、中 7、低 26），全改
- 最后共改 137 段，涉及 52 张牌
- 改了名称的：圣杯八「离去者 / The Departing」→「寻路者 / The Wayfinder」；宝剑十英文 The Fallen → The Collapsed。改了核心动力的：圣杯八、宝剑八、死神。`docs/design-cosmos.md` 是当初的设计稿，保留原文
- 清单和新旧原文在 `audit/arch/`；个别条目写回时又调过，以 `changes.jsonl` 和 `data/archetypes.json` 为准

知识星座 `data/graph.json` 的 4 条主题说明（`themes[0]`、`[6]`、`[7]`、`[8]`）也一起改了，新文字的来源在 `audit/arch/issues_pentacles.json` 末尾。
