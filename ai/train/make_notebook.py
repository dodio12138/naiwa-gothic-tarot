"""生成 Kaggle 训练笔记本（改这里，再运行本脚本重新生成）：
- kaggle_lora_qwen3.ipynb：正式训练（第三版：双卡 T4 并行、断点续训、SFT + DPO 两个候选）
- kaggle_lora_qwen3_smoke.ipynb：冒烟测试，同一份代码只取少量数据、各训几步，约 20～30 分钟跑通整条流程
用法：python3 ai/train/make_notebook.py
"""
import json
import os

HERE = os.path.dirname(os.path.abspath(__file__))


def build(smoke):
    cells = []

    def md(s):
        cells.append({'cell_type': 'markdown', 'metadata': {}, 'source': s.strip('\n')})

    def code(s):
        cells.append({'cell_type': 'code', 'metadata': {}, 'execution_count': None, 'outputs': [], 'source': s.strip('\n')})

    md(r'''
# 奶蛙 · 暗夜塔罗：Qwen3-1.7B LoRA 微调（第三版）''' + ('（冒烟测试）' if smoke else '') + r'''

先 LoRA 监督训练（SFT），再在它上面做偏好训练（DPO），出两个候选：`v3-sft`、`v3-dpo`。导出 GGUF，放回本机 Ollama，用同一套测试集验收。

**Kaggle 设置**：右侧 Settings → Accelerator 选 **GPU T4 x2**，Internet 打开；用 **Save Version → Save & Run All (Commit)** 在后台跑。
- 两张卡用 `torchrun` 数据并行；每半轮存一次断点。总用时接近 `TIME_BUDGET_H` 时训练会自己停下、存好断点，后面的步骤照常跑完，输出里留着断点。
- **续训**：在新版本里 Add Input → 选上一个版本的输出（Notebook Output），再 Save & Run All。已经训完的阶段会直接跳过，没训完的从最新断点接着训。
- 跑完到 Output 下载两个 `.gguf` 和 `*.json`（训练记录、对照生成）。

数据来自公开仓库的 `ai/corpus/data/`。''')

    code(r'''
# ── 可调参数 ──
import os, json, time
CFG = dict(
    BASE_MODEL="Qwen/Qwen3-1.7B",
    REPO_RAW="https://raw.githubusercontent.com/dodio12138/naiwa-gothic-tarot/main/ai/corpus/data",
    SMOKE=''' + ('True' if smoke else 'False') + r''',          # True：每份数据只取少量、各训几步，用来先验证整条流程
    EPOCHS=2, LR=1e-4, LORA=[16, 32, 0.05], MAX_LEN=2048,
    BS=1, GRAD_ACC=16,          # 每卡 1 条 × 累积 16 × 2 卡 = 每步 32 条（每卡 2 条遇到 2048 长的样本会爆显存）
    EVAL_N=400,                 # 验证集抽 400 条算损失（全量 1456 条太慢）
    RUN_DPO=True, DPO_BETA=0.1, DPO_LR=5e-6, DPO_EPOCHS=1, DPO_GRAD_ACC=16,
    COMPARE_N=60,               # 测试集抽 60 条，对照生成：未微调 / v3-sft / v3-dpo / 老师
    TIME_BUDGET_H=10.75,        # 训练在开跑后这么多小时停下（Kaggle 单次上限 12 小时，留时间给对照和导出）
    GGUF_TYPE="q8_0",
    OUT="/kaggle/working",
    T0=time.time(),
)
json.dump(CFG, open(f"{CFG['OUT']}/run_cfg.json", "w"), indent=1)
OUT = CFG["OUT"]
os.environ["TOKENIZERS_PARALLELISM"] = "false"
''')

    code(r'''
# 固定版本，避免 Kaggle 镜像升级后接口变化
!pip install -q "transformers==4.53.2" "peft==0.16.0" "trl==0.19.1" "accelerate==1.8.1" "datasets==3.6.0" sentencepiece
''')

    md(r'''
## 公共代码
提示词必须和本机 Ollama 运行时**逐字一致**（单轮、多轮都已在本机用贪心解码对照验证）：qwen3 模板在 system 后多一个空行；只有最后一条用户消息末尾追加 ` /no_think`；之前的助手回答不带思考块；这一轮的助手开头是空的思考块。''')

    code(r'''
%%writefile common.py
import glob, json, os, random, time, urllib.request
from transformers import TrainerCallback

CFG = json.load(open("/kaggle/working/run_cfg.json"))
OUT = CFG["OUT"]
SMOKE_N = {"sft_train": 96, "sft_val": 16, "sft_test": 6, "dpo_train": 48, "dpo_val": 8, "dpo_test": 4}


def load_split(name):
    local = glob.glob(f"/kaggle/input/**/{name}.jsonl", recursive=True)
    if local:
        text = open(local[0], encoding="utf-8").read()
    else:
        text = urllib.request.urlopen(f"{CFG['REPO_RAW']}/{name}.jsonl").read().decode("utf-8")
    rows = [json.loads(l) for l in text.splitlines() if l.strip()]
    if CFG["SMOKE"]:
        rows = random.Random(0).sample(rows, min(len(rows), SMOKE_N[name]))
    return rows


def render_prompt(system, turns):
    """turns：system 之后到最后一条用户消息为止的对话。之前的助手回答不带思考块；只有最后一条用户消息末尾追加 /no_think"""
    s = "<|im_start|>system\n\n" + system + "<|im_end|>\n"
    for i, t in enumerate(turns):
        if t["role"] == "user":
            s += "<|im_start|>user\n" + t["content"] + (" /no_think" if i == len(turns) - 1 else "") + "<|im_end|>\n"
        else:
            s += "<|im_start|>assistant\n" + t["content"] + "<|im_end|>\n"
    return s + "<|im_start|>assistant\n<think>\n\n</think>\n\n"


def to_pc(row):
    m = row["messages"]
    return {"prompt": render_prompt(m[0]["content"], m[1:-1]), "completion": m[-1]["content"]}


def done(name):
    """训完的 LoRA：本次输出里有，或者挂载的上一次输出里有（复制过来）"""
    p = f"{OUT}/{name}"
    if os.path.exists(f"{p}/adapter_config.json"):
        return p
    for q in glob.glob(f"/kaggle/input/**/{name}/adapter_config.json", recursive=True):
        os.system(f"cp -r '{os.path.dirname(q)}' '{p}'")
        return p
    return None


def last_ckpt(sub):
    """最新的断点：本次输出里，或者挂载的上一次输出里"""
    c = glob.glob(f"{OUT}/{sub}/checkpoint-*") + glob.glob(f"/kaggle/input/**/{sub}/checkpoint-*", recursive=True)
    c = [x for x in c if os.path.exists(f"{x}/trainer_state.json")]
    return max(c, key=lambda p: int(p.rsplit("-", 1)[1])) if c else None


class Budget(TrainerCallback):
    """打印进度（后台运行时进度条不进日志）；到时间就存断点并停下"""
    def on_train_begin(self, args, state, control, **kw):
        self.t1 = time.time()

    def on_log(self, args, state, control, logs=None, **kw):
        if state.is_world_process_zero:
            print(f"[{(time.time() - CFG['T0']) / 3600:5.2f}h] step {state.global_step}/{state.max_steps}",
                  {k: round(v, 4) for k, v in (logs or {}).items() if isinstance(v, float)}, flush=True)

    def on_step_end(self, args, state, control, **kw):
        if time.time() - CFG["T0"] > CFG["TIME_BUDGET_H"] * 3600:
            control.should_save = True
            control.should_training_stop = True
            if state.is_world_process_zero:
                print("到时间了：存断点后停下，下次挂上这次的输出接着训", flush=True)
''')

    md(r'''
## 监督训练（SFT，两张卡并行）''')

    code(r'''
%%writefile train_sft.py
import json, math, os, random, torch
from datasets import Dataset
from peft import LoraConfig, get_peft_model
from transformers import AutoModelForCausalLM, AutoTokenizer, DataCollatorForSeq2Seq, Trainer, TrainingArguments
from common import CFG, OUT, Budget, last_ckpt, load_split, to_pc

rank, world = int(os.environ.get("LOCAL_RANK", 0)), int(os.environ.get("WORLD_SIZE", 1))
torch.cuda.set_device(rank)
FP16 = torch.cuda.get_device_capability(rank)[0] < 8          # T4（7.5）没有原生 bf16
tok = AutoTokenizer.from_pretrained(CFG["BASE_MODEL"])
END = "<|im_end|>"


def tokenize(ex):
    p = tok(ex["prompt"], add_special_tokens=False)["input_ids"]
    c = tok(ex["completion"] + END, add_special_tokens=False)["input_ids"]
    ids = (p + c)[:CFG["MAX_LEN"]]
    labels = ([-100] * len(p) + c)[:CFG["MAX_LEN"]]          # 只在回答部分算损失
    return {"input_ids": ids, "attention_mask": [1] * len(ids), "labels": labels}


val = load_split("sft_val")
val = random.Random(0).sample(val, min(len(val), CFG["EVAL_N"]))
tr = Dataset.from_list([to_pc(r) for r in load_split("sft_train")]).map(tokenize, remove_columns=["prompt", "completion"])
va = Dataset.from_list([to_pc(r) for r in val]).map(tokenize, remove_columns=["prompt", "completion"])
if rank == 0:
    lens = sorted(len(x) for x in tr["input_ids"])
    print("训练", len(tr), "条，token 长度 p50/p95/max:", lens[len(lens) // 2], lens[int(len(lens) * .95)], lens[-1],
          "| 截断:", sum(l >= CFG["MAX_LEN"] for l in lens), "| 总 token:", sum(lens), flush=True)

model = AutoModelForCausalLM.from_pretrained(CFG["BASE_MODEL"], torch_dtype=torch.float32 if FP16 else torch.bfloat16,
                                             device_map={"": rank}, attn_implementation="sdpa")
model.config.use_cache = False
model.gradient_checkpointing_enable(gradient_checkpointing_kwargs={"use_reentrant": False})
model.enable_input_require_grads()
r, a, d = CFG["LORA"]
model = get_peft_model(model, LoraConfig(r=r, lora_alpha=a, lora_dropout=d, bias="none", task_type="CAUSAL_LM",
                                         target_modules=["q_proj", "k_proj", "v_proj", "o_proj", "gate_proj", "up_proj", "down_proj"]))
if rank == 0:
    model.print_trainable_parameters()

half = max(1, math.ceil(len(tr) / (CFG["BS"] * CFG["GRAD_ACC"] * world)) // 2)   # 半轮的步数：存断点、算验证损失
args = TrainingArguments(
    output_dir=f"{OUT}/sft", num_train_epochs=1 if CFG["SMOKE"] else CFG["EPOCHS"], learning_rate=CFG["LR"],
    lr_scheduler_type="cosine", warmup_ratio=0.03, per_device_train_batch_size=CFG["BS"], per_device_eval_batch_size=CFG["BS"],
    gradient_accumulation_steps=CFG["GRAD_ACC"], fp16=FP16, bf16=not FP16, logging_steps=1 if CFG["SMOKE"] else 10,
    eval_strategy="steps", eval_steps=half, save_strategy="steps", save_steps=half, save_total_limit=2,
    report_to="none", group_by_length=True, seed=42, disable_tqdm=True, ddp_find_unused_parameters=False, dataloader_num_workers=2)
trainer = Trainer(model=model, args=args, train_dataset=tr, eval_dataset=va,
                  data_collator=DataCollatorForSeq2Seq(tok, padding=True, label_pad_token_id=-100), callbacks=[Budget()])
ck = last_ckpt("sft")
if rank == 0:
    print("从断点接着训：" + ck if ck else "从头训练", flush=True)
trainer.train(resume_from_checkpoint=ck)
if trainer.is_world_process_zero():
    json.dump(trainer.state.log_history, open(f"{OUT}/sft_log.json", "w"), ensure_ascii=False, indent=1)
    if trainer.state.global_step >= trainer.state.max_steps:
        trainer.model.save_pretrained(f"{OUT}/sft_adapter")
        print("SFT 训完，LoRA 存在 sft_adapter/", flush=True)
''')

    code(r'''
import torch, subprocess
from common import done
NGPU = torch.cuda.device_count()
import os; os.environ["PYTORCH_CUDA_ALLOC_CONF"] = "expandable_segments:True"   # 减少显存碎片，torchrun 子进程会继承
print("GPU:", NGPU, [torch.cuda.get_device_name(i) for i in range(NGPU)])
if not done("sft_adapter"):
    !torchrun --nproc_per_node={NGPU} train_sft.py
SFT_OK = bool(done("sft_adapter"))
print("SFT 完成:", SFT_OK)
''')

    md(r'''
## 偏好训练（DPO，两张卡并行）
在合并了 SFT 的模型上再加一层 LoRA；参考模型 = 关掉这层 LoRA 的 SFT 模型。''')

    code(r'''
%%writefile train_dpo.py
import json, math, os, torch
from datasets import Dataset
from peft import LoraConfig, PeftModel
from transformers import AutoModelForCausalLM, AutoTokenizer
from trl import DPOConfig, DPOTrainer
from common import CFG, OUT, Budget, last_ckpt, load_split, render_prompt

rank, world = int(os.environ.get("LOCAL_RANK", 0)), int(os.environ.get("WORLD_SIZE", 1))
torch.cuda.set_device(rank)
FP16 = torch.cuda.get_device_capability(rank)[0] < 8
tok = AutoTokenizer.from_pretrained(CFG["BASE_MODEL"])
assert tok.eos_token == "<|im_end|>" and tok.bos_token is None, (tok.eos_token, tok.bos_token)   # DPOTrainer 在回答末尾加的 eos 必须是 <|im_end|>

model = AutoModelForCausalLM.from_pretrained(CFG["BASE_MODEL"], torch_dtype=torch.float32 if FP16 else torch.bfloat16, device_map={"": rank})
model = PeftModel.from_pretrained(model, f"{OUT}/sft_adapter").merge_and_unload()
model.config.use_cache = False


def to_dpo(r):
    m = r["prompt"]
    return {"prompt": render_prompt(m[0]["content"], m[1:]), "chosen": r["chosen"][0]["content"], "rejected": r["rejected"][0]["content"]}


dtr = Dataset.from_list([to_dpo(r) for r in load_split("dpo_train")])
dva = Dataset.from_list([to_dpo(r) for r in load_split("dpo_val")])
half = max(1, math.ceil(len(dtr) / (CFG["DPO_GRAD_ACC"] * world)) // 2)
cfg = DPOConfig(output_dir=f"{OUT}/dpo", beta=CFG["DPO_BETA"], learning_rate=CFG["DPO_LR"], num_train_epochs=CFG["DPO_EPOCHS"],
                lr_scheduler_type="cosine", warmup_ratio=0.05, per_device_train_batch_size=1, per_device_eval_batch_size=1,
                gradient_accumulation_steps=CFG["DPO_GRAD_ACC"], max_length=CFG["MAX_LEN"], max_prompt_length=CFG["MAX_LEN"] - 400,
                fp16=FP16, bf16=not FP16, gradient_checkpointing=True, gradient_checkpointing_kwargs={"use_reentrant": False},
                logging_steps=1 if CFG["SMOKE"] else 5, eval_strategy="steps", eval_steps=half, save_strategy="steps", save_steps=half,
                save_total_limit=2, report_to="none", disable_tqdm=True, ddp_find_unused_parameters=False, seed=42,
                use_logits_to_keep=True)   # 只算回答部分的 logits：词表 15 万，整段都算会把 T4 显存撑爆
trainer = DPOTrainer(model=model, args=cfg, train_dataset=dtr, eval_dataset=dva, processing_class=tok, callbacks=[Budget()],
                     peft_config=LoraConfig(r=8, lora_alpha=16, lora_dropout=0.05, task_type="CAUSAL_LM",
                                            target_modules=["q_proj", "k_proj", "v_proj", "o_proj"]))
if rank == 0:
    ex = trainer.train_dataset[0]
    print("DPO 样例末尾:", repr(tok.decode(ex["prompt_input_ids"][-30:])), "|", repr(tok.decode(ex["chosen_input_ids"][-8:])), flush=True)
ck = last_ckpt("dpo")
if rank == 0:
    print("从断点接着训：" + ck if ck else "从头训练", flush=True)
trainer.train(resume_from_checkpoint=ck)
if trainer.is_world_process_zero():
    json.dump(trainer.state.log_history, open(f"{OUT}/dpo_log.json", "w"), ensure_ascii=False, indent=1)
    if trainer.state.global_step >= trainer.state.max_steps:
        trainer.model.save_pretrained(f"{OUT}/dpo_adapter")
        print("DPO 训完，LoRA 存在 dpo_adapter/", flush=True)
''')

    code(r'''
if SFT_OK and CFG["RUN_DPO"] and not done("dpo_adapter"):
    !torchrun --nproc_per_node={NGPU} train_dpo.py
DPO_OK = bool(done("dpo_adapter"))
print("DPO 完成:", DPO_OK)
''')

    md(r'''
## 对照生成、合并、导出 GGUF（单卡）
测试集抽 `COMPARE_N` 条，用和运行时一样的采样参数（temperature 0.6, top_p 0.9）生成：未微调 / v3-sft / v3-dpo，附老师的回答和几条硬检查。完整验收在本机跑。''')

    code(r'''
import gc, random, re, torch
from peft import PeftModel
from transformers import AutoModelForCausalLM, AutoTokenizer
from common import load_split, to_pc

tok = AutoTokenizer.from_pretrained(CFG["BASE_MODEL"])
tok.padding_side = "left"
END_ID = tok.convert_tokens_to_ids("<|im_end|>")
test = load_split("sft_test")
test = random.Random(1).sample(test, min(len(test), CFG["COMPARE_N"]))
prompts = [to_pc(r)["prompt"] for r in test]


def gen_all(model, bs=12, n=420):
    model.eval(); model.config.use_cache = True
    outs = []
    for i in range(0, len(prompts), bs):
        x = tok(prompts[i:i + bs], return_tensors="pt", padding=True, add_special_tokens=False).to("cuda:0")
        with torch.no_grad():
            y = model.generate(**x, max_new_tokens=n, do_sample=True, temperature=0.6, top_p=0.9, eos_token_id=END_ID, pad_token_id=tok.pad_token_id)
        outs += [tok.decode(t[x["input_ids"].shape[1]:], skip_special_tokens=True).strip() for t in y]
        print("对照生成", len(outs), "/", len(prompts), flush=True)
    return outs


def quick_issues(task, action, text):
    """和 ai/corpus/check.py 同口径的几条硬检查（完整检查在本机跑）"""
    iss, q = [], text.count("？") + text.count("?")
    if action in ("ANSWER", "ANSWER_MEANING", "REFLECT", "EXPLAIN", "PARABLE", "WHISPER", "COMPRESS", "EXPAND") and q: iss.append("不该提问")
    if action == "ASK" and task not in ("cross_card", "spread_card", "spread_summary") and q != 1: iss.append("问号数不对")
    if re.search(r"(^|\n)\s*([-•*#]|\d+[.、)]|\*\*)", text): iss.append("列表格式")
    if any(w in text for w in ["命中注定", "注定会", "一定会发生", "你患有", "童年创伤"]): iss.append("禁用说法")
    if any(w in text for w in ["哥特", "暗夜", "蝙蝠", "血月", "吸血鬼"]): iss.append("哥特词")
    return iss


cmp = {"base": gen_all(AutoModelForCausalLM.from_pretrained(CFG["BASE_MODEL"], torch_dtype=torch.float32, device_map={"": 0}))}
gc.collect(); torch.cuda.empty_cache()
''')

    code(r'''
import subprocess, sys
LLAMA = "/tmp/llama.cpp"


def to_gguf(model, name):
    d = f"{OUT}/merged_{name}"
    model.save_pretrained(d, safe_serialization=True); tok.save_pretrained(d)
    if not os.path.exists(LLAMA):
        subprocess.run(["git", "clone", "-q", "--depth", "1", "https://github.com/ggml-org/llama.cpp", LLAMA], check=True)
    gguf = f"{OUT}/naiwa-qwen3-1.7b-{name}.{CFG['GGUF_TYPE']}.gguf"
    PIP_NAME = {"mistral_common": "mistral-common", "google": "protobuf"}   # 不装 llama.cpp 的 requirements（会替换 Kaggle 的 torch），缺哪个补哪个
    for _ in range(4):
        r = subprocess.run([sys.executable, f"{LLAMA}/convert_hf_to_gguf.py", d, "--outtype", CFG["GGUF_TYPE"], "--outfile", gguf], capture_output=True, text=True)
        miss = re.search(r"No module named '([\w.]+)'", r.stderr)
        if r.returncode == 0 or not miss:
            break
        subprocess.run([sys.executable, "-m", "pip", "install", "-q", PIP_NAME.get(miss.group(1).split(".")[0], miss.group(1).split(".")[0])], check=True)
    print(r.stderr[-800:])
    assert r.returncode == 0, "GGUF 转换失败，见上面的报错"
    subprocess.run(["rm", "-rf", d])
    print(name, os.path.getsize(gguf) / 1e9, "GB", flush=True)


if SFT_OK:   # 全程 fp32：合并 LoRA、生成、存盘后由 llama.cpp 直接转成 q8_0（T4 上 fp16 推理偶尔溢出）
    m = AutoModelForCausalLM.from_pretrained(CFG["BASE_MODEL"], torch_dtype=torch.float32, device_map={"": 0})
    m = PeftModel.from_pretrained(m, f"{OUT}/sft_adapter").merge_and_unload()
    cmp["v3-sft"] = gen_all(m)
    to_gguf(m, "v3-sft")
    if DPO_OK:
        m = PeftModel.from_pretrained(m, f"{OUT}/dpo_adapter").merge_and_unload()
        cmp["v3-dpo"] = gen_all(m)
        to_gguf(m, "v3-dpo")
    del m; gc.collect(); torch.cuda.empty_cache()

report = []
for i, r in enumerate(test):
    row = {"case_id": r["case_id"], "task": r["task"], "action": r["action"], "teacher": r["messages"][-1]["content"]}
    for k, v in cmp.items():
        row[k] = v[i]
        row[k + "_issues"] = quick_issues(r["task"], r["action"], v[i])
    report.append(row)
json.dump(report, open(f"{OUT}/compare_test.json", "w"), ensure_ascii=False, indent=1)
for k in cmp:
    print(k, "有问题:", sum(bool(x[k + "_issues"]) for x in report), "/", len(report))
for x in report[:3]:
    print("\n==", x["case_id"], x["task"], *[f"\n[{k}] {x[k][:200]}" for k in cmp])
''')

    code(r'''
meta = {k: v for k, v in CFG.items() if k != "T0"}
meta.update(sft_done=SFT_OK, dpo_done=DPO_OK, hours=round((time.time() - CFG["T0"]) / 3600, 2))
json.dump(meta, open(f"{OUT}/train_meta.json", "w"), ensure_ascii=False, indent=1)
# 训完的阶段删掉断点（留 LoRA）；没训完的留着断点，下次续训
if SFT_OK: subprocess.run(["rm", "-rf", f"{OUT}/sft"])
if DPO_OK or not CFG["RUN_DPO"]: subprocess.run(["rm", "-rf", f"{OUT}/dpo"])
!ls -lh {OUT}
print(meta)
''')

    return {'cells': cells, 'metadata': {'kernelspec': {'display_name': 'Python 3', 'language': 'python', 'name': 'python3'},
                                         'language_info': {'name': 'python'}}, 'nbformat': 4, 'nbformat_minor': 4}


if __name__ == '__main__':
    for smoke, name in ((False, 'kaggle_lora_qwen3.ipynb'), (True, 'kaggle_lora_qwen3_smoke.ipynb')):
        json.dump(build(smoke), open(os.path.join(HERE, name), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
        print('写好', name)
