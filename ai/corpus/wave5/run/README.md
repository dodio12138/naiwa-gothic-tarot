# 阶段 3 第一波：续跑说明

- `workflow_wave_a.js`：工作流脚本。每批先写作，再独立审查；写手和审查都用 Opus 5.5、低推理强度（2026-11-29 起）。`args.done` 里列出的批次跳过写作，只做审查。
- `args.json`：参数。`batches` 是 159 批，普通批和大牌阵批交错排列；`done` 是已经写完整的批次。
- 输入在 `ai/corpus/batches5/`，不进 git，用 `python3 ai/corpus/build_cases5.py 1141` 重新生成（结果固定，与原来一致）。
- 写作输出在 `wave5/out/`，审查改动在 `wave5/review/`。全部完成后运行 `python3 ai/corpus/merge5.py`，再运行 `check.py` 和 `export.py`。

## 结果（2026-12-08 完成）
- 159 批全部写完并审查：写作 13,626 行（普通 13,326 条 + 300 副大牌阵），审查改动 289 处，37 批因抽审不合格率超过 5% 扩为全审。
- 审查发现最多的问题：逆位被写成画面本身走样、给牌面补资料里没有的动作或细节；知识问答在「资料没有提到」后又补资料外的说法。
- 合并后的 `ai/corpus/corpus.jsonl` 约 70 MB，只提交压缩版 `corpus.jsonl.gz`。
- 已运行 `merge5.py`、`check.py teacher`、`export.py`：语料 16,619 条，自动检查标出 41 条（多为「轮盘 / 轮子」这类同义误报，导出时去掉）；导出监督 16,556 条（训练 14,959 / 验证 1,213 / 测试 384），偏好对照 2,264 对。
- 续跑时的调整：写手和审查都用 Opus 5.5 低推理强度；审查与写作交替排队；`presume_feelings` 统一按 WRITER_BRIEF4 的定义。
