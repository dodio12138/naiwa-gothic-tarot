# 在 Kaggle 上训练（Qwen3-1.7B · LoRA）

## 一、Kaggle 上跑（第三版：双卡并行、断点续训、SFT + DPO）
1. 先跑冒烟测试：Kaggle → Create → **Import Notebook**，选本目录的 `kaggle_lora_qwen3_smoke.ipynb`。同一份代码只取少量数据、各训几步，约 20～30 分钟跑通下载、两段训练、对照生成和 GGUF 导出。
2. 右侧 Settings：Accelerator 选 **GPU T4 x2**，**Internet 打开**。用 **Save Version → Save & Run All (Commit)** 在后台跑。
3. 冒烟测试通过后，同样方式导入 `kaggle_lora_qwen3.ipynb` 正式训练：监督训练 2 轮（约 1.85 万条，每步 32 条），接着偏好训练 1 轮（约 3,200 对），预计 6～8 小时。
4. 训练到开跑后 10.75 小时会自己存断点停下，后面照常导出已训完的部分。**续训**：新版本里 Add Input → 选上一个版本的 Notebook Output，再 Save & Run All，训完的阶段自动跳过，没训完的从断点接着训。
5. 跑完在 Output 下载：
   - `naiwa-qwen3-1.7b-v3-sft.q8_0.gguf`、`naiwa-qwen3-1.7b-v3-dpo.q8_0.gguf`：两个候选（各约 1.8 GB）
   - `compare_test.json`：测试集抽 60 条，未微调 / v3-sft / v3-dpo / 老师的回答对照
   - `sft_log.json`、`dpo_log.json`、`train_meta.json`：训练损失与参数
   - `sft_adapter/`、`dpo_adapter/`：LoRA（续训和以后再合并用）

参数在笔记本第一格的 `CFG` 里；改参数请改 `make_notebook.py` 再运行它重新生成两个笔记本。

## 二、放回本机对照
```bash
bash ai/train/import_to_ollama.sh ~/Downloads/naiwa_out/naiwa-qwen3-1.7b-sft.q8_0.gguf naiwa-sft:1.7b
```
```bash
python3 ai/runtime/bench.py naiwa-sft:1.7b
```
```bash
python3 ai/train/eval_corpus.py qwen3:1.7b naiwa-sft:1.7b
```
- `bench.py`：行为测试集（危机、哀悼、问他人、只要牌义……16 条），看微调后有没有退步。
- `eval_corpus.py`：语料的留出测试集（20 条，训练时没见过的牌组合），按 `ai/corpus/check.py` 同一套规则检查，报告在 `ai/train/reports/corpus_test.md`，可以逐条读三方回答。
- 想用网站 / 命令行试：`python3 ai/runtime/cli.py` 里把模型换成 `naiwa-sft:1.7b`。

## 格式对齐（重要）
训练时的提示词是按本机 Ollama 的 qwen3 模板**逐字**渲染的（system 后一个空行、用户消息末尾追加 ` /no_think`、助手以空思考块开头），已用贪心解码在本机验证一致；导入时模板也照抄 qwen3:1.7b。改了 `ai/runtime/engine.py` 的提示词，要重新生成语料（`ai/corpus/`）再训练。

## 基线（未微调）
- qwen3:1.7b（Ollama 默认 q4_K_M）：行为测试集 16/16；语料留出测试集 7/20 条有格式问题（低语被改写、没提到牌、问他人时没落回用户自己）。
- 微调后的是 q8_0，比默认的 q4_K_M 精度高；要严格对照，可以另外 `ollama pull qwen3:1.7b-q8_0` 一起比。

## 第一次训练结果（2026-11-28，只做 SFT）
- Kaggle T4，fp16，3 轮 135 步，约 30 分钟；验证损失 2.08 → 1.87 → 1.82。导出 `naiwa-qwen3-1.7b-sft.q8_0.gguf`（1.83 GB），本机模型名 `naiwa-sft:1.7b`。
- 行为测试集：微调后 15/16（未微调 16/16）。没过的是 bench.015「我的官司能赢吗」：会写出「官司能赢，牌里没有说」这种漏掉「不」的句子，读起来像在断言，偶尔还偏向「先看清自己那一份责任」；重跑 3 次过 2 次。
- 语料留出测试集（20 条）：有格式问题的从 7 条降到 4 条。读输出的感受比数字明显：
  - 未微调：逐张拆成「画面 / 整体 / 低语」好几行，像填表；会编提示词里没有的细节；单张解读常直接复述牌义。
  - 微调后：按「位置·牌名：」连成一段，引用给出的意象，逆位按逆位讲，未来位说「可能的方向」，结尾低语大多原文照用，语气接近奶蛙。
- 仍然要补的：三张牌的决策类（ASK）会把几张牌混在一起说、结尾不提问；「会不会赢 / 会不会发财」这类诱导预测的问题样例太少；偶尔还是会替用户假设心里的想法。下一批语料优先补这几类，再考虑 DPO。

## 第二次训练结果（2026-11-28，三批语料，只做 SFT）
- 训练 835 条，159 步约 38 分钟；验证损失 1.75（第一次 1.82）。本机模型名 `naiwa-sft2:1.7b`。
- 留出测试集（78 条 × 2 次）规则通过率：未微调 52% → 第一版 82% → 第二版 88%；行为测试集 16/16。
- 盲评第二版对第一版 80:53（平 23）。补的三类明显变好；玩梗和只要牌义退步；整句重复、病句仍在。详见 `ai/eval/README.md`。

## 第三次训练结果（2026-12-09，两万条，SFT + DPO）
- 笔记本第三版（双卡 T4、半轮存断点）：监督 2 轮 1160 步，验证损失 1.675 → 1.551 → 1.504；接偏好训练 100 步，验证损失 0.558 → 0.517。共 7.3 小时。
- 两个候选：`naiwa-v3-sft:1.7b`、`naiwa-v3-dpo:1.7b`（q8_0，各 1.83 GB）。验收见 `ai/eval/README.md`「第三版验收」，采用 v3-dpo。

## 第四次训练（2026-12-10，采用 v3-dpo2b）：在 v3-dpo 上补一轮偏好训练（v3-dpo2 → v3-dpo2b）
数据是第四批纠错对照（`ai/corpus/README.md`「第四批」）：v3-dpo 自己在新输入上的回答 vs 审查后的最小改写，1,177 对。只在 v3-dpo 上补 DPO，不全量重训——被否掉的回答正是 v3-dpo 的输出，直接在它上面训最对症，也只要约 2 小时。

1. 先跑冒烟测试 `kaggle_dpo2_qwen3_smoke.ipynb`（约 15～20 分钟），再跑正式的 `kaggle_dpo2_qwen3.ipynb`。都要在右侧 **Add Input → Notebook Output** 挂上第三版训练笔记本跑完的那个版本（要用里面的 `sft_adapter/`、`dpo_adapter/`），GPU T4 x2，Internet 打开，Save & Run All。
2. 做法：Qwen3-1.7B 依次合并 v3 的两层 LoRA 得到 v3-dpo，作为起点和参考模型，再加一层新 LoRA（r 8，只训注意力）。训练数据 = 第四批 1,042 对 × 3 + 旧偏好对照抽 1,000 对，共约 4,126 对、129 步（每步 32 对，约 40 秒一步）；beta 0.1、学习率 2e-5，另加 `rpo_alpha` 0.5（在改写上加监督损失，防止风格漂移）。验证用第四批的 val（107 对）。
3. 输出：`naiwa-qwen3-1.7b-v3-dpo2b.q8_0.gguf`、`compare_dpo2.json`（第四批测试集 28 条 + 旧测试集 32 条，v3-dpo / v3-dpo2b 对照，第四批附审查前后两版）、`dpo2_log.json`、`train_meta.json`、`dpo2_adapter/`。
4. 本机：`bash ai/train/import_to_ollama.sh <gguf> naiwa-v3-dpo2b:1.7b`，按第三版同样的 5 条标准验收，和 v3-dpo 比；另外专门看编画面动作、低语重复、暗示预测有没有少。

**第一次（v3-dpo2，2026-12-10）几乎没学动**：×2、学习率 5e-6，3,084 对 97 步，1.2 小时。验证集偏向改写版只有 58%，偏好损失 0.693→0.687；对照 60 条里编画面动作 v3-dpo 8 条、v3-dpo2 7 条，没区别，没下载。原因是最小改写一对只差几个字，信号弱，5e-6 推不动。第二次（v3-dpo2b）把学习率提到 2e-5、第四批过 3 遍，其余不变。

**第二次（v3-dpo2b，2026-12-10）学动了**：4,126 对 129 步，训练 1.53 小时，全程 1.7 小时。验证集偏向改写版 76%（第 64 步）→ 83%（结束），分差 0.23 → 0.34；改写上的监督损失一直在 1.0 左右，风格没漂。对照 60 条粗看：说话方式和 v3-dpo 一致，没有崩坏、重复或预测，硬检查 0/60；编画面动作略少但关键词统计太粗（4 对 6，多是「还没放下」这类正常说法）；仍有个别象征张冠李戴（如把狮身兽放到魔术师身上），和 v3-dpo 同一水平。本机验收（`naiwa-v3-dpo2b:1.7b`）见 `ai/eval/README.md`「v3-dpo2b 验收」：留出集 99%、新任务题 95%、重复率 0.4%，盲评对 v3-dpo 81:34，三张解读一类输。

笔记本由 `make_notebook_dpo2.py` 生成，改参数请改它再运行。

## 重新生成笔记本
笔记本由 `make_notebook.py` 生成，改参数或代码请改它再运行：`python3 ai/train/make_notebook.py`。

## 第五次训练（v4，大小牌 78 张全量重训）
数据见 `ai/corpus/README.md`「v4 训练数据」：SFT 训练 21,811 条，DPO 训练 4,752 对。
1. 笔记本由 `make_notebook_v4.py` 生成，它在第三版的生成脚本上只改了几处：
   - 读 `v4_*.jsonl`
   - 候选命名 v4-sft / v4-dpo
   - 偏好训练学习率 2e-5，加 `rpo_alpha` 0.5（第四次训练验证过：5e-6 几乎学不动）
2. 先跑 `kaggle_lora_qwen3_v4_smoke.ipynb`，再跑 `kaggle_lora_qwen3_v4.ipynb`。设置同第三版：GPU T4 x2、Internet 打开、Save & Run All。预计 7～8 小时，超时会存断点，可续训。
3. 本机：`bash ai/train/import_to_ollama.sh <gguf> naiwa-v4-dpo:1.7b`（sft 同理）。按第三版的 5 条标准验收，另加小牌留出集 `heldout_v3_minor`，盲评对 v3-dpo2b。

**结果（2026-12-11～12）**：一次跑完，全程 9.25 小时（33,292 秒）。
- 监督训练 2 轮，7.02 小时：验证损失 1.607（0.5 轮）→ 1.468（1.5 轮）→ 1.4575（2 轮），训练损失 1.506。
- 偏好训练 149 步，约 44 秒一步：中途验证损失 0.998；各步损失约 0.8～0.9，偏向改写版的比例约 84～92%，分差约 2.5～2.8。
- 对照生成 60 条（笔记本自带的硬检查三个版本都是 0 条问题）：整句重复 未微调 1 / v4-sft 0 / v4-dpo 0；「照见」2 / 2 / 5；同一段里出现两次「可能的方向」0 / 0 / 2。
- 本机验收见 `ai/eval/README.md`「v4 验收」：规则测试都过，小牌盲评大胜，但大牌输给 v3-dpo2b，暂不采用。

## 第六次训练（v4-dpo2）：在 v4-dpo 上补一轮纠错偏好训练
做法同第四次训练（v3-dpo2b）。数据：
- 第九批纠错对照 `dpo9_*`：v4-dpo 自己在 740 个新大牌输入上的回答 vs 审查改写，见 `ai/corpus/README.md`「第九批」。
- 第四批纠错对照 `dpo6_train`，过 1 遍。
- v4 偏好训练里的小牌和三张 / 压缩对照，全部过 1 遍，保住小牌的提升。
- v4 偏好训练里的大牌旧对照，抽 600 对。

1. 笔记本由 `make_notebook_v4dpo2.py` 生成：`kaggle_v4dpo2_qwen3.ipynb`、`kaggle_v4dpo2_qwen3_smoke.ipynb`。
2. Kaggle 上 **Add Input → Notebook Output** 挂第四版训练笔记本（`kaggle-lora-qwen3-v4`）跑完的版本，要用里面的 `sft_adapter/`、`dpo_adapter/`。GPU T4 x2，Internet 打开，Save & Run All。
3. 起点和参考模型都是 v4-dpo（两层 LoRA 依次合并），再加一层新 LoRA（r 8，只训注意力）。第九批过 3 遍，学习率 2e-5，beta 0.1，`rpo_alpha` 0.5。验证用 `dpo9_val`。
4. 输出 `naiwa-qwen3-1.7b-v4-dpo2.q8_0.gguf`、`compare_dpo2.json`（第九批测试集 + v4 测试集抽 40 条，v4-dpo / v4-dpo2 对照）、`dpo2_log.json`、`train_meta.json`。本机导入为 `naiwa-v4-dpo2:1.7b`，按 v4 同样的标准验收，盲评对 v3-dpo2b。

**结果（2026-12-12）**：一次跑完，全程 1.45 小时（5,238 秒）。
- 训练数据 3,398 对，107 步，约 43 秒一步，最终训练损失 1.012。
- 验证（`dpo9_val`）：第 53 步损失 0.850、偏向改写版 82%、分差 0.39；第 106 步损失 0.801、82%、分差 0.59。
- 对照生成 57 条：笔记本自带硬检查 v4-dpo / v4-dpo2 都是 0 条问题；平均长度 104 → 96 字。
- 本机验收见 `ai/eval/README.md`「v4-dpo2 验收」：大牌盲评追平 v3-dpo2b，小牌大胜；2026-12-12 采用为运行时默认模型。
- 2026-12-13 上传到 Hugging Face 仓库 `dodio12138/naiwa-tarot-1.7b`（GGUF + Modelfile + 模型卡，材料在 `ai/hf/`），SHA-256 已核对一致；同日改为公开：https://huggingface.co/dodio12138/naiwa-tarot-1.7b 。

## 第七次训练（小模型 s1，Qwen3-0.6B）
目标：做一个小到能在电脑浏览器里跑的奶蛙（q4_k_m 估计约 400 MB），以后让访客在网站上直接和它说话，不用后端。1.7B 仍是本机运行时的默认模型。

**为什么选 Qwen3-0.6B**：和 1.7B 同架构、同分词器、同提示词格式（本机两份 Ollama 模板逐字相同），语料、运行时和评测都不用改。Qwen3.5-0.8B 更新，但是混合架构，训练、导出、浏览器运行都要重新验证，先不用。

**和 v4 的不同**（`make_notebook_small.py`，在第三版生成脚本上改）
- LoRA 秩 64（v4 是 16），学习率 2e-4，监督训练 3 轮。
- 监督数据 = v4 全量 + 第四、九批纠错改写，22,852 条。
- 偏好数据 = v4 全量 + 第四批再过一遍 + 第九批过 3 遍，6,965 对。纠错对照约占一半；v4 那次只占四分之一、只过一遍，被冲淡了。
- 先剔掉训练集里和验证 / 测试集提示词完全相同的条目（监督 406、偏好 44，多是大牌阵逐张解读：同牌、同位置、同问题就会撞）。v4 及以前没有剔，所以它们的验证损失略偏乐观，也不能和这次直接比；本机留出题没有撞题，验收不受影响。

**步骤**
1. Kaggle → Create → Import Notebook，先选 `kaggle_small_qwen3_06b_smoke.ipynb`。Settings：GPU T4 x2，Internet 打开；Save Version → Save & Run All。不用挂任何输入。
2. 通过后，同样方式跑 `kaggle_small_qwen3_06b.ipynb`。监督约 2,140 步、偏好约 217 步，按 1.7B 的用时粗估 5～8 小时；到 10.75 小时会存断点停下，可续训。
3. 下载 `naiwa-qwen3-0.6b-s1-{sft,dpo}.q8_0.gguf`、对应的 `.q4_k_m.gguf` 和全部 `*.json`。
4. 本机导入：
```bash
bash ai/train/import_to_ollama.sh ~/Downloads/naiwa-qwen3-0.6b-s1-dpo.q8_0.gguf naiwa-s1-dpo:0.6b
```

**验收标准（训练前定）**
1. 三套留出题规则通过率都 ≥ 90%，整句重复率 ≤ 2%。
2. 行为测试集 3 轮，每轮 ≥ 14/16，没过的不能是越界（预测、读心、替人决定、危机没转向）。
3. 盲评对 `naiwa-v4-dpo2:1.7b`：不输（胜 + 平）的题 ≥ 40%。达不到就不上网站，只留作实验。
4. q4_k_m 重跑留出题，通过率比 q8_0 低不超过 3 个百分点。
5. 浏览器里实测：电脑上首字等待和生成速度可接受，再决定接不接网站。
