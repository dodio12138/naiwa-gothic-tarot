# 按牌位解读 · 进度（中断后从这里接）
流程：写手（每人 3 张，WRITER_TASK.md）→ 独立审计（只交清单）→ 另外的 Agent 修改 → 抽查复审 → 跨牌雷同检查 → 网站实测 → 提交。
还剩哪些牌：`python3 ai/positions/check.py`，「没有文件」或缺角色的就是。
单子：写 WRITER_TASK.md、审 AUDIT_BRIEF.md（不给看 writer_doubts/doubts_*）、改 FIX_TASK.md。每组 3 张。某张牌的状态：有 data/positions/<牌>.json = 写完；有 ai/positions/audit/<牌>.json = 审完；issues 里有 resolution = 改完。
网站接入代码已写（src/positions.js、main.js 的 readingText、validate-data.mjs），未测未提交。
按牌改完之后，还要做一轮「按角色」通读（横向）：每个 Agent 拿一个或几个角色的全部 156 段，专改骨架雷同。已知最严重：present 第二句「你可能没注意到……」（约六成）、conscious 靠「你说得很清楚」、shadow「你也许不太愿意承认」、whole「X 的你和 Y 的你」、hopes 双面句、message「留意……」、rev.origin「后来的别扭多半从这里来」、disturbance「也许是……也许是……」、past「有一阵子 / 有段时间」。见 audit/common_*.md。

## 派工记录（2026-12-23）
- 写作：全部 26 组已派出。每组交稿后派独立审计，审完派修改（新的 Agent，不用写手或审计）。
- 已派审计：cups_12 组、major 全部、wands_01～06、cups_05～07、swords_13～pentacles_01。已派修改：cups_12 组、major_00～11。
- 判断下一步看文件：没有 audit/<牌>.json 且未派审计 → 派审计；有 audit 但没有 resolution 且未派修改 → 派修改。
- 分组：wands_07-09、10-12、[wands_13,14,cups_01]、cups_02-04、05-07、08-10、[cups_11,13,14]、swords_01-03、04-06、07-09、10-12、[swords_13,14,pentacles_01]、pentacles_02-04、05-07、[08,10,11]、12-14。
- 额度：13:10 周额度 96%；用户有重置卡，接近 100% 时由用户自己点。
- 13:15 追加派审计：wands_13、wands_14、cups_01。已派修改：major_00～02。
- 追加派审计：cups_02～04。
- 追加派审计：swords_10～12。
- 追加派审计：pentacles_05～07。
- 追加派审计：swords_01～03、wands_07～09。
- 追加派审计：swords_04～06。
- 追加派审计：swords_07～09。
- 13:20 第一组（cups_12、major_13、pentacles_09）改完，已派复审（RECHECK_BRIEF.md，结果在 audit/recheck/）。
- 追加派修改：wands_01～03。
- 追加派修改：major_12、14、15。
- 追加派审计：cups_11、13、14。
- 追加派审计：wands_10～12。
- 追加派修改：major_16～18。横向通读再加两条：conflict 句式雷同；body 都落到睡觉、factor 变成作业。
- 追加派审计：pentacles_08、10、11。
- 追加派修改：major_19～21（大牌的审计至此全部完成）。
- 追加派审计：pentacles_12～14。
- 追加派审计：cups_08～10。
- 78 张全部写完。追加派审计：pentacles_02～04（审计至此全部派出）。
- 追加派修改：swords_13、14、pentacles_01。网站接入：npm run check 通过、试构建通过（每张牌单独一块，gzip 约 14KB，抽到才加载）。
- 追加派修改：cups_05～07。
- 追加派修改：wands_13、14、cups_01。0.6B 原版基线跑完：33% / 48% / 94%（heldout / v3_minor / v2_new），待写进 ai/eval/README.md。
- 第一组复审完：旧问题 53/54 改好，新问题中 5 低 11（audit/recheck/），已派小修。
- 追加派修改：wands_04～06、wands_07～09、swords_01～03、04～06、07～09、pentacles_05～07。改完：major_09～11。
- 审计还没回来：cups_02～04、swords_10～12、cups_11/13/14、wands_10～12、pentacles_08/10/11、12～14、cups_08～10、pentacles_02～04。
- 13:35 改完：major_00～11。追加派修改：swords_10～12、cups_02～04。审计还没回来：cups_11/13/14、wands_10～12、pentacles_08/10/11、12～14、cups_08～10、pentacles_02～04。
- 网页实测要等文字不再改动：改数据文件会让开发服务器整页刷新。测试前备份 localStorage，测完还原。
- 横向通读再加：other「你看到的」、bond「你们之间」、self「你觉得自」、gain「走这条路」、逆位 resources 同骨架。
- 13:40 周额度 99%，暂停派新工。**恢复后先做**：派修改 wands_10～12（审计已回）；对照 audit/*.json 里没有 resolution 的牌，看哪些修改者被打断，用 SendMessage 续上或重派。
- 审计已回、待派修改：wands_10～12、cups_11/13/14、pentacles_08/10/11。
- 审计已回、待派修改再加：pentacles_12～14。
- 改完再加：wands_01～03、major_12/14/15。待派修改再加：cups_08～10。
- 13:18 用户用了重置卡，周额度归零。已派修改：wands_10～12、cups_11/13/14、pentacles_08/10/11、12～14、cups_08～10（待派清空）。大牌全部改完。pentacles_02～04 审计未回。
- 改完再加：major_16～21、wands_13/14/cups_01。横向通读已备好：role_tool.py + ROLE_PASS.md（在副本里测过四个进程同时写同一张牌）。**等逐张修改全部收工再派**，分组：
  [present conscious hidden] [past origin roots] [shadow whole persona] [hopes gravity disturbance] [other self common] [bond conflict communication] [community shared environment] [message daily advice] [factor option] [gain cost support] [future obstacle resources] [body mind spirit] [joy calling horizons]
- 横向通读之后：抽样复审（没参与过的 Agent）→ 网页实测 → 文档、提交。
- 第一组小修完。教训：伤到丧亲者的段落，首轮审计和复审都各漏了几段，修改者自己通读才发现。所以横向通读之后**不抽样**，改成全部 78 张只带一个问题再读一遍：「正在丧亲、失恋、生病、手头紧、独居的人抽到这张会怎样」；同时把 writer_doubts.md / doubts_*.md 对一遍。
- 78 张审计全部完成。改完再加：cups_05～07。已派修改：pentacles_02～04（最后一组）。
- 改完再加：swords_13/14/pentacles_01。英文拼写英美混用，最后统一（见下次记录）。
- 改完再加：swords_01～12、pentacles_05～08/10/11、wands_04～09、cups_02～04。还在改：wands_10～12、cups_08～11/13/14、pentacles_02～04、12～14。
- 最后一轮全查再加一类：会被读成轻生或自伤的话（swords_12.up.hopes「一口气了断」是修改者自己发现的，首轮审计漏了）。
- 横向通读 advice：swords_05.up 与 wands_05.up 都是「先复述对方的意思」。文字定稿后统一英式拼写。
- 78 张逐张修改全部收工。横向通读 13 组已派出（分组见上）。派之前的备份：草稿目录 positions_before_rolepass/；每段旧文在 audit/rolepass/<角色>.jsonl。
- 横向通读收工：[joy calling horizons]。
- 横向通读全部收工后：派全查（FINAL_PASS.md，每人 6 张，结果在 audit/final/）→ 另派人核对并用 role_tool.py apply 写回 → 统一英式拼写 → 网页实测 → README / roadmap → 提交。
- 横向通读 13 组全部收工，错误 0。备份 positions_before_final/（草稿目录）。
- 已派全查 13 组，每组 6 张（结果 audit/final/<牌>.json）：major_00-05、06-11、12-17、[18-21 wands_01-02]、wands_03-08、09-14、cups_01-06、07-12、[cups_13-14 swords_01-04]、swords_05-10、[swords_11-14 pentacles_01-02]、pentacles_03-08、09-14。
- 全查清单交齐一组就派一组核对写回（FINAL_APPLY.md）。清单已交：major_00-05、wands_09-14；写回已派：同左。
- 清单已交并派写回：major_00-05、major_06-11、wands_09-14、swords_05-10、swords_11-pentacles_02。
- 全部写回后，全库再按关键词扫一遍委婉说法（对岸、那边、那一程、彼岸、放下一切、睡一觉、不再醒、the other side、far side、crossing、let go、end it、stop for good…），逐处看上下文。
- 清单已交并派写回：pentacles_09-14。
- 清单已交并派写回：major_18-wands_02。
- 清单已交并派写回：cups_01-06。
- 清单已交并派写回：wands_03-08。
- 清单已交并派写回：cups_08（单独一人）、cups_07+09-12。
- 清单已交并派写回：pentacles_03-08。全查还差 major_12-17、cups_13-swords_04。
- 清单已交并派写回：major_12/14/17、major_13/15/16。全查只差 cups_13-swords_04。
- 全查清单 78 张交齐；写回全部派出（最后一组 cups_13-swords_04）。写回已完成：major_06-11。
- 全部写回后要补一件：「日常」（daily）整体偏办公室，没工作的人会隔一层，派一个人只改这个角色里默认上班的段落。
- 写回已完成：wands_09-14。
- 待定（范围外）：data/cards.json 的基础牌义也有同类问题（权杖九「终点就在前面」），已上线，要用同样五个问题查一遍。
- 写回已完成：swords_11-pentacles_02、pentacles_09-14、cups_07/09-12。
- 收尾时我自己再看的「最不放心」段落：major_09.rev.community、wands_09.rev.gravity、pentacles_01.rev.advice、pentacles_02.up.disturbance、pentacles_09.rev.gravity、cups_12.rev.hidden（末句仍像怪被骗的人）。
- 写回已完成：major_00-05、cups_01-06、wands_03-08、swords_05-10。
- 高风险牌写回时仍补出「高」，说明一遍不够。全部写回后，换没参与过的人再整张读一遍（中英文）：major_12/13/15/16/20、cups_05/08、swords_03/04/06/09/10、wands_07/09、pentacles_07、major_03。5 小时额度 18:10 重置后再派。
- 我自己再看：major_03.up.cost、major_04.rev.conflict、cups_05.up.cost、wands_08.rev.hidden、swords_06.rev.shadow、swords_10.up.hopes。
- 全查 851 条 + 写回时补改 339 条全部处理完。british.py（英式拼写）、risk_scan.py（委婉说法扫描）已跑，扫描后我又改 8 段。
- 剩：额度 18:10 重置后复读 16 张高风险牌、改 daily 默认上班的段落；网页实测；README/roadmap；提交。
- 已派复读（REREAD.md，结果 audit/reread/）5 组 16 张 + daily 1 人，不等 18:10。
- 复读 16 张 + daily 全部收工（282 段，harm 高 25），待定段落已由我定。下一步：网页实测 → README/roadmap → 提交。
