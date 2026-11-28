# 阶段 3 第一波：续跑说明

- `workflow_wave_a.js`：工作流脚本。每批先写作，再独立审查；审查用 Opus、低推理强度。`args.done` 里列出的批次跳过写作，只做审查。
- `args.json`：参数。`batches` 是 159 批，普通批和大牌阵批交错排列；`done` 是已经写完整的批次。
- 输入在 `ai/corpus/batches5/`，不进 git，用 `python3 ai/corpus/build_cases5.py 1141` 重新生成（结果固定，与原来一致）。
- 写作输出在 `wave5/out/`，审查改动在 `wave5/review/`。全部完成后运行 `python3 ai/corpus/merge5.py`，再运行 `check.py` 和 `export.py`。

## 进度（2026-11-28 收工时）
- 写作：已完成 50 / 159 批（cases_001–040、jobs_001–010），约 4,000 条普通样例加 120 副大牌阵。
- 审查：0 / 159。
- 续跑前要把 `args.json` 里的 `done` 更新成 `wave5/out/` 下所有写完整的批次（输出的 id 与输入一一对应）。
- 额度：第一次运行写一批约 40 万 token。5 小时窗口是瓶颈，每个窗口大约能跑 25～35 批。
