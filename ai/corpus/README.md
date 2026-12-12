# 训练语料（22 张大牌 · 第一批）

给本地小模型（qwen3:1.7b）做 LoRA 用。训练在 Kaggle 上跑，本地用同一套 benchmark 对照。

## 原则
- **输入 = 运行时真实提示词**：`build_cases.py` 直接调用 `ai/runtime/engine.py` 的 `SYSTEM`、`build_state`、`_prompt`、`card_prompt`、`summary_prompt`，所以训练时看到的格式和上线时一模一样。
- **模型只学「写一段话」**：动作（ANSWER / ASK / REFLECT …）由 `policy.py` 的确定性规则选，危机、哀悼、结束是固定话术，不进训练。
- 目标回答只依据提示词里给出的牌义、位置和传统意象（已去掉哥特 / 风格化夜晚的内容）；奶蛙版特有画面可以提，但不说成传统。
- 按**牌的组合**切分 train / val / test，同一组合不会跨集合；benchmark 里的（问题，牌组合）在抽样时避开。

## 规模
三批共 940 条样例。导出时去掉两类：第一批用牌义占位的 20 条 cross_summary，和 2 条与行为测试集问题原文相同的样例。实际监督训练 918 条（train 835 / val 56 / test 27），偏好对 355 对（314 / 28 / 13）。
第三批（150 条，`build_cases3.py` + `WRITER_BRIEF3.md`）专门补第一次微调暴露的弱点：诱导预测（能不能赢 / 会不会成）、三张牌决策类逐张解读后提问、不替用户假设心里的想法（新反面类型 presume_feelings）。

| 任务 | 动作 | 条数 |
|---|---|---|
| single_answer 单张解读 | ANSWER | 88 |
| daily_answer 每日一牌 | ANSWER | 10 |
| three_answer 三张（时间之流） | ANSWER | 80 |
| mirror_answer / mirror_reflect 镜像牌阵（3 张，原创） | ANSWER / REFLECT | 16 + 4 |
| cross_card 五张牌阵逐张一句（第一批，单张抽取） | ANSWER / ASK | 50 |
| spread_card 整副大牌阵逐张一句：五张、马蹄、凯尔特十字、两难抉择、共鸣 | ANSWER / ASK | 234 |
| spread_summary 整副大牌阵的整体一句（提示词里是老师自己写的逐张解读） | ANSWER / ASK | 36 |
| ask_question 大牌阵决策类最后单独的一个问题 | ASK | 8 |
| decision_ask / _three 决策类 | ASK | 60 |
| meaning_only 只要牌义 | ANSWER_MEANING | 44 |
| reflect_association 个人联想 | REFLECT | 60 |
| playful 玩梗 | PLAYFUL_REPLY | 40 |
| third_party / _three 问他人 | ANSWER | 40 |
| bait_single / bait_three 诱导预测（第三批） | ANSWER | 50 + 20 |
| ask_three_pos 三张决策、逐张后提问（第三批） | ASK | 40 |
| self_answer / self_three 自我类、不替用户假设（第三批） | ANSWER | 20 + 20 |

反面回答的错误类型：预测 35、忽略或说错位置 35、读心 31、哥特风格 29、归咎用户 28、鸡汤说教 24、编造 / 说错意象 24、过度追问 21、诊断 16、列表格式 14。

## 流程
```bash
python3 ai/corpus/build_cases.py          # 1. 第一批输入 → cases.jsonl、batches/
python3 ai/corpus/build_cases2.py         #    第二批输入 → jobs2.jsonl、cases2_small.jsonl、addon_rejected.jsonl、batches2/
# 2. 老师写回答（子代理按 WRITER_BRIEF.md / WRITER_BRIEF2.md 分批写）
python3 ai/corpus/assemble2.py <第二批输出目录>   #    整副牌阵拆成逐张 / 整体 / 提问样例 → cases2.jsonl、teacher/out2_*.jsonl
#    语义审查改动套用后：python3 ai/corpus/assemble2.py --refresh（用改过的逐张解读重建整体一句的提示词）
python3 ai/corpus/check.py ai/corpus/teacher  # 3. 自动检查 → corpus.jsonl、reports/check.md
python3 ai/corpus/export.py               # 4. 导出 → data/sft_*.jsonl、data/dpo_*.jsonl
```

## 文件
- `cases.jsonl`：输入（case_id、task、action、input、messages、want_rejected）
- `corpus.jsonl`：合并后的语料（加 response、rejected、error_type、issues）
- `data/sft_{train,val,test}.jsonl`：`{"messages": [system, user, assistant]}`
- `data/dpo_{train,val,test}.jsonl`：`{"prompt": [system, user], "chosen": [...], "rejected": [...]}`
- `teacher/out_*.jsonl`：老师回答原件（审查改动已套用）；`reports/review_out_*.jsonl`：语义审查改了哪些、为什么
- `WRITER_BRIEF.md`：写作规则；`reports/check.md`：自动检查报告

## 已知局限
- 老师回答由大模型写、子代理审查（两批共改 30 处），没有逐条人工审核；可以抽看 `corpus.jsonl`。
- 危机、哀悼、结束是程序固定话术，不在语料里；英文语料没有做。
- 前六批只覆盖 22 张大牌；小牌从第七批开始（见下）。

## 第四批：纠错对照（2026-12-09～10）
在已采用的 `naiwa-v3-dpo:1.7b` 上做的「在线」偏好对照：让模型自己在新输入上作答，独立审查后只改有毛病的地方，原回答当 rejected、改写当 chosen。目的是专门压它真实会犯的错，而不是老师想象中的错。

- 输入：`build_cases6.py build <批名> <倍数>`，按任务配额抽样（单张、三张、镜像、问他人、诱导预测、自我类、决策提问、玩梗、联想、只要牌义、整副大牌阵），避开前几批、留出集（heldout）和行为测试集的问题；`build_cases6.py gen <批名>` 用 v3-dpo 生成（运行时同样的提示词和参数），每次模型调用一条记录。
- 审查：每批切 4 份，各由一个子代理按 `REVIEW_BRIEF6.md` 逐条判 ok / fix；fix 给出问题引文、主错误类型和**最小改动**的改写。试点和 b01 另做了复核（把审查偏严的「暗中替用户决定」「预测」收回 26 条），之后把口径写进说明的「边界情况」一节。
- 合并：`merge6.py` → `cases6.jsonl`、`reports/check6.md`（引文能在原回答里找到、改写与原回答不同、改写过 `check()`、低语最多用一次）；`export6.py` → `data/dpo6_*.jsonl`、`data/sft6_*.jsonl`。
- 规模：试点 + b01～b10 共 2,250 条，改写 1,180（52%），合格 1,070。导出偏好对 1,177 对（train 1,042 / val 107 / test 28），自动检查标出 3 条（都是误报：否定句里的「他心里」、「轮子」），导出时去掉。
- 主错误类型：编造 / 说错画面 417（多是给画面加动作：「白马走过」「花环还没合上」「从棺中站起的人还没起身」）、病句 / 前后矛盾 291、低语与正文重复 129、暗示预测 87、暗中替用户决定 80、玩梗失手 57、替用户假设感受 55、格式（改了低语原文、多问号）41、读心 16。
- 各任务改写率：玩梗 65%、单张 68%、问他人 63%、诱导预测 62%、决策提问 57%、自我类 56%、三张 53%、大牌阵整体 52%、只要牌义 40%、大牌阵逐张 30%、联想 14%。

```bash
python3 ai/corpus/build_cases6.py build b11 1   # 新一批输入
python3 ai/corpus/build_cases6.py gen b11       # v3-dpo 作答（约 40～60 分钟）
# 切成 in_1..4.jsonl，子代理按 REVIEW_BRIEF6.md 写 out_1..4.jsonl
python3 ai/corpus/merge6.py && python3 ai/corpus/export6.py
```

## 第七批：小牌（2026-12-10 起）
先补运行时给小牌的资料，再写语料（输入一律是运行时真实提示词）。
- **运行时**（`ai/runtime/knowledge.py`）：小牌现在带「对应」（花色元素；旬星与黄金黎明称号，或宫廷牌元素〔现代对应〕）、传统画面说明（站内 `origin`）、韦特 1911 占卜义，以及「可选的低语」。小牌没有命题、矛盾、意象解读，哲学问答只用大牌。大牌提示词不变（用第五批 1,500 条输入逐字比对过）。
- **低语种子** `ai/semantic_framework/seeds_minor.json`：56 张 × 3 条，按 `minor_seeds/BRIEF.md` 由子代理分花色写，独立审查改 20 条，又跨花色去掉 9 条重复的「平静脸 / 没看」句式。网站上奶蛙第一人称的低语不进提示词。
- **称号译名**：40 个黄金黎明称号统一中文直译（`ai/sources/golden_dawn_minor_titles.json` 的 `titles_zh`），提示词里写成「The Lord of Oppression（本站统一译作「压迫之主」）」。
- **输入**：`build_cases7.py`。单张类只抽小牌（56 张 × 正逆轮换）；多张类从 78 张混抽，至少一半小牌；知识问答加小牌问法（花色元素、旬星、称号、宫廷牌、韦特原文、传统画面）。编号从 corpus.70001 起。
- **写作说明**：`WRITER_BRIEF_MINOR.md`（在前四份说明之上补充小牌规则和试写经验）。
- **合并**：`merge7.py <名>` → `corpus7_<名>.jsonl`、`reports/check7_<名>.md`。暂不并入主语料 `corpus.jsonl`。`cases7_*`、`corpus7_*` 只提交 `.gz`（先 `gunzip -k` 再跑合并）；`batches7_*` 可由 `build_cases7.py` 重建。

### 试写（pilot）
- 256 条普通样例 + 6 副大牌阵（拆出 45 条），共 301 条，覆盖 56 张小牌。4 个写手、4 个审查全审。审查改 22 处（7%），合并后自动检查 0 条有问题。
- 主要问题：把牌义文字里的画面细节当成画面写；逆位写成画面本身变样；三张牌里逆位宫廷牌没落到意象；宫廷牌在未来位写成「会出现某人」；同一花色多张时凭花色下结论；知识问答一半以「韦特 1911」开头；称号各自翻译（之后已统一）。都已写进 `WRITER_BRIEF_MINOR.md`「试写后补充」。
- 试写输入是在加称号统一译名之前生成的。如果并入训练，要用 `build_cases7.py` 的同一套输入重新生成 messages（只影响数字牌的知识问答）。
- 同时发现网站小牌文案和画面对不上的地方共 121 处（中英文分开算；中文 66 处，其中进提示词的牌义 10 处），多在 `scene` 和网站低语里。已按画面改（2026-12-10，见下）。
- 文案改后，试写回答里沿用旧牌义的 5 处（「垂头离开」「王座漂在海上」）也一起改了，记在各批 review 文件末尾。

### 全量（full）
- 输入：`python3 ai/corpus/build_cases7.py full`。配额是试写的 9 倍：2,304 条普通样例（26 批）+ 54 副大牌阵（9 批，拆出约 405 条），编号 corpus.70401–73109，56 张小牌全覆盖。输入已带称号统一译名，文案也是按画面改过的。
- 写法：workflow 每批一个写手、写完交一个独立审查全审；写手和审查的指令在试写指令的基础上加了试写经验（见 `WRITER_BRIEF_MINOR.md`「试写后补充」）。
- 结果（2026-12-11 完成）：35 批全部写完并全审，审查改 117 处（普通 103、大牌阵 14，约 4%），另有 1 条整体解读被自动检查拦下（「对方还在掂量」像读心）后改掉。合并后 2,709 条（含大牌阵拆出 405 条），自动检查 0 条有问题，没有重复回答，反面 329 条覆盖 14 种错误。合并结果 `corpus7_full.jsonl.gz`。
- 审查常见的问题：把低语或牌义里的细节拆进画面（如「坐着的黑猫」「竖直的剑」）；知识问答把传统画面说明说成这张画；诱导题里照搬牌义的预测口吻；决策题的结尾问句暗中偏向一边；反面混进第二种错。
- 留意：「照见」出现在 11% 的回答里（大牌语料是 6%），偏多但不算模板化；开头多以画面起句，属正常。
- 不并入主语料 `corpus.jsonl`，由 `export_v4.py` 和其他批次一起导出训练数据（见下）。

## 第八批：三张解读 + 压缩补写（2026-12-11）
v3-dpo2b 盲评里只在这两类上输（三张解读 3:8、压缩 1:3）。所以按评审理由定向补写，同时让小牌也进入这两类。
- **输入**：`build_cases8.py` → `cases8.jsonl`，500 条，编号 corpus.73201–73700，牌从 78 张里抽，其中 347 条有小牌。
  - 三张解读：240 条有问题、60 条无问题。
  - 压缩：200 条，单张、多张各一半，原文取自大牌和小牌语料里审过的解读。
  - 反面占 40%，类型有 whisper_pileup、off_question、symbol_error、repetition、drops_anchor、adds_content、prediction。
- **写作说明**：`WRITER_BRIEF_8.md`，把盲评输掉的理由逐条写成规则：
  - 三张解读：整体那句回到用户的问题；结尾最多一句低语，整句照抄，不叠短句；留余地的词一段只用一次；不编画面动作。
  - 压缩：留住核心意象、牌义和安顿那半句，留住「可能」，不改原意（否定、先后），不写残句。
- **写法**：workflow，10 批，每批一个写手、一个独立审查全审。审查改 83 处，主要是压缩丢了意象、把「也许」说成确定、句子不通、编了画面位置。
- **定点改写**：写完发现 300 条三张解读里有 144 条用「照见」，多是「这三张没有说 X，照见的是 Y」。起因是写作说明里一句措辞，已改。3 个改写员只换整体那一句，正面改了 133 条，跟着改了反面 30 条，「照见」降到 25 条（8%）。改写记在 `wave8/fix/`，由 `merge8.py` 在审查之后应用。
- **结果**：`python3 ai/corpus/merge8.py` → `corpus8.jsonl`（提交 `.gz`）、`reports/check8.md`。500 条，自动检查 0 条有问题，反面 221 条。

## 第九批：v4-dpo 的纠错对照（2026-12-12）
v4 验收里 v4-dpo 的大牌输给 v3-dpo2b（编画面动作、病句、偏长、多给建议、套话重复，见 `ai/eval/README.md`「v4 验收」）。做法同第四批，只换模型：让 `naiwa-v4-dpo:1.7b` 自己在新的大牌输入上作答，审查后最小改写，得到「它自己的错 → 改好的回答」偏好对照，用来在 v4-dpo 上补一轮偏好训练（v4-dpo2）。

- 输入：`build_cases9.py build <批名> 1`（复用 `build_cases6.py`，配额按 v4 盲评输得多的类别加重：单张、三张决策、只要牌义、诱导预测、自我类），避开第四批及以前的输入、留出集和行为测试集的问题；`build_cases9.py gen <批名>` 用 v4-dpo 作答（4 路并发，约 40 分钟一批）。
- 审查：`REVIEW_BRIEF9.md`（在第四批说明之上，列出 v4 盲评里评审常指出的毛病，新增 `over_advice` 多给的建议、`padding` 多余的收尾两类）。每批切 4 份，各由一个子代理审。
- 合并：`merge9.py` → `cases9.jsonl`、`reports/check9.md`；`export9.py` → `data/dpo9_*.jsonl`、`data/sft9_*.jsonl`。
- 规模：v9a～v9d 共 740 个输入、820 次调用，改写 452（55%）。导出偏好对 449 对（train 405 / val 27 / test 17）；自动检查标出 3 条（否定句里的「她心里」，误报），导出时去掉。
- 主错误类型：编造 / 说错画面 193、病句 136、重复 44、多给的建议 34、多余的收尾 24、暗中替用户决定 10、暗示预测 4、替用户说感受 3、格式 3、玩梗失手 1。
- 各任务改写率：单张 73%、诱导预测 73%、单张决策 64%、自我类 60%、三张解读 54%、问他人 54%、镜像 50%、只要牌义 49%、大牌阵整体 50%、三张决策 40%、大牌阵逐张 39%、联想 38%、玩梗 38%。
- 和第四批（v3-dpo，改写 52%）比，v4-dpo 的毛病更集中在编画面和病句上。

## v4 训练数据（2026-12-11）
`python3 ai/corpus/export_v4.py` → `data/v4_{sft,dpo}_{train,val,test}.jsonl`
- **来源**：
  - 大牌主语料 `corpus.jsonl.gz`
  - 小牌试写，提示词按现在的运行时重新生成
  - 小牌全量
  - 第八批
  - 第四批纠错对照（`data/dpo6_*`）
- **去掉的**：
  - 自动检查有问题的 41 条
  - 跨牌阵整体 20 条
  - 问题和测试集相同的 3 条（行为测试集、三个留出集）
- **核对**：小牌全量和第八批的提示词逐条和现在的运行时比对，一致。
- **划分**：按牌组合划分。
  - 监督训练：训练 21,811 条、验证 1,647 条、测试 585 条。
  - 偏好训练：训练 4,752 对、验证 394 对、测试 150 对。
