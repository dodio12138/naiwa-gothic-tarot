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
