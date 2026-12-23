# 修改任务单
你没写过也没审过这几张牌。按审计清单改，改完它就上线。
1. 读 `ai/positions/WRITER_BRIEF.md`、`roles.json`，再读每张牌的 `packets/<牌>.json`、`audit/<牌>.json`、`data/positions/<牌>.json`。
2. 逐条处理清单：高、中级必须改，或写明为什么不改；低级酌情改。改之前自己判断这条说得对不对，**审计也会错，不对就驳回并写理由**。
3. 改哪一段就重想哪一段，中英一起改，不只替换几个字；改完和同牌其他段对着读，别撞上新的重复。没被点到的段落不动，除非改了会连带出问题。
4. `repeat` 类（一个母题撑太多段、成对角色撞意思）要真的改：从 `packets` 的牌义、光影面、`states` 里找没写到的那几层，挑几段重写，不是换词。同时读 `audit/common_*.md` 里和你这几张有关的共同毛病，hopes / whole / shadow / message 的开头和句式别再和别的牌一样。
5. 每张改完运行 `python3 ai/positions/check.py <牌>`，错误为 0。
6. 在 `audit/<牌>.json` 的每条 issue 里加 `"resolution"`：`fixed` / `rejected`，驳回的加 `"reason"`。不改 issue 的其他字段。
7. 只改自己的几张牌，不提交 git。最后只用一句话汇报：哪几张改完、改了几条、驳回几条。

**草稿和临时脚本放进自己的子目录**（草稿目录下以第一张牌命名，如 `cups_12_fix/`）。多个 Agent 同时在跑，共用文件名会互相覆盖。

**第一组复审后补的（改完那三张又查出这些）**
- 审计会漏。改完后把整张牌再读一遍，专看三类：伤到正在丧亲、失恋、生病的人的（尤其 hopes、gravity、resources、gain）；把猜测写成事实的（past、roots、community、bond、common）；画面和 `packets` 的 `picture` 对不上的。没点到但属于这三类的，直接改，并在 `audit/<牌>.json` 末尾加一条 issue，`"by":"fixer"`、`"resolution":"fixed"`。
- 拆掉一个撑太满的母题时，别让替换进去的意思变成新的母题（一张牌改完「撑体面」，「买东西」又占了 11 段）。
- 「那场」「那顿」「那份」这种没交代过的前提，多半是在替用户编经历。
- 逆位 origin 别都写成「起头没弄好，后来的麻烦从这来」。
