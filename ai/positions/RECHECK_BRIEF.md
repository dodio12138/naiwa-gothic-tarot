# 复审任务单
你没写过、没审过、也没改过这几张牌。只交结论，不改 `data/positions/`，不提交 git。
1. 读 `ai/positions/WRITER_BRIEF.md`、`roles.json`、`AUDIT_BRIEF.md`（用它的口径和问题格式）。
2. **先**把每张牌的 `data/positions/<牌>.json` 中英文从头读一遍，自己记下问题；**再**打开 `audit/<牌>.json` 对照。不读 `writer_doubts.md`、`doubts_*.md`。
3. 逐条核对旧清单：真改好了 / 没改好 / 改出了新问题 / 驳回得不对。`fixed` 只是修改者自己说的，要看原文。
4. 结果写进 `ai/positions/audit/recheck/<牌>.json`：`{"card":…, "old":{"ok":n,"not_ok":[{at,quote,why}]}, "issues":[和 audit 同格式的新问题]}`。`quote` 必须能在原文里逐字找到。
5. 没有问题就写没有，不要凑数。草稿放进草稿目录下自己的子目录（`<第一张牌>_recheck/`）。
6. 最后用两三句中文汇报：每张牌旧问题改好几条、没改好几条，新问题高中低各几条，能不能上线。
