# 写手任务单
项目是一个中英双语塔罗网站。你负责任务里点名的几张牌：38 个角色 × 正逆位 × 中英，全部写完。

1. 完整读 `ai/positions/WRITER_BRIEF.md`、`ai/positions/roles.json`，再各读几段 `data/positions/cups_12.json`、`major_13.json`、`pentacles_09.json` 找语感（只学分寸，不学句子）。
2. 一张一张来：读 `ai/positions/packets/<牌>.json` → 写 `data/positions/<牌>.json` → 运行 `python3 ai/positions/check.py <牌>`，错误改到 0，提醒逐条看 → 再写下一张。
3. 文字必须逐条想，不能用模板或脚本拼句子。同一张牌 76 段之间、几张牌之间，都不要重复用同一句话、同一个例子、同一种收尾。
4. 每张牌写完从头读一遍：遮住位置名能不能猜出是哪个位置；有没有别扭、半通不通的中文；画面有没有写错；英文是否自然。
5. 只写自己的几个文件，不改别的文件，不提交 git。
6. 没把握的段落（牌.正逆.角色 + 一句原因）写进 `ai/positions/audit/doubts_<第一张牌>.md`。最后只用一句话汇报：哪几张完成、检查结果。

**草稿和临时脚本放进自己的子目录**（草稿目录下以第一张牌命名，如 `cups_12_fix/`）。多个 Agent 同时在跑，共用文件名会互相覆盖。
