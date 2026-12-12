"""生成「在 v4-dpo 上补一轮纠错偏好训练」（v4-dpo2）的 Kaggle 笔记本，由 make_notebook_dpo2.py（v3-dpo2b 那一轮）改来：
- kaggle_v4dpo2_qwen3.ipynb：正式训练，出候选 v4-dpo2
- kaggle_v4dpo2_qwen3_smoke.ipynb：冒烟测试，同一份代码只取少量数据、训几步

数据：第九批纠错对照 dpo9_*（v4-dpo 自己的回答 vs 审查改写，在线数据）重复 NEW_REPEAT 次
+ 第四批纠错对照 dpo6_train（v3-dpo 的同类毛病）FIX4_REPEAT 次
+ v4 偏好训练里的小牌和三张 / 压缩对照（保住小牌的提升）全部 1 次
+ v4 偏好训练里的大牌旧对照抽 OLD_N 对。
起点和参考模型都是 v4-dpo（Qwen3-1.7B + v4 的 sft_adapter + dpo_adapter 依次合并），在它上面加一层新 LoRA。
用法：python3 ai/train/make_notebook_v4dpo2.py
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
# 奶蛙 · 暗夜塔罗：在 v4-dpo 上补一轮纠错偏好训练（v4-dpo2）''' + ('（冒烟测试）' if smoke else '') + r'''

v4 验收里 v4-dpo 的小牌大幅变好，大牌却输给 v3-dpo2b（编画面动作、偏长、多给建议、套话重复）。
第九批纠错对照：v4-dpo 在 740 个新的大牌输入上作答，审查按最小改动改写有毛病的回答。
这本笔记本以 v4-dpo 为起点和参考模型，用第九批 ×3 + 第四批纠错对照 + v4 的小牌偏好对照 + 一部分大牌旧对照做 DPO，出候选 `v4-dpo2`。

**Kaggle 设置**
1. 右侧 **Add Input → Notebook Output**，选第四版训练笔记本（`kaggle-lora-qwen3-v4`）**跑完的那个版本**，里面要有 `sft_adapter/` 和 `dpo_adapter/`。
2. Settings → Accelerator 选 **GPU T4 x2**，Internet 打开；用 **Save Version → Save & Run All (Commit)** 在后台跑。
3. 跑完到 Output 下载 `naiwa-qwen3-1.7b-v4-dpo2.q8_0.gguf` 和 `*.json`（训练记录、对照生成）。
- 每半轮存一次断点；到 `TIME_BUDGET_H` 会自己存断点停下。续训：再挂上这次的输出，Save & Run All。

数据来自公开仓库的 `ai/corpus/data/`。''')

    code(r'''
# ── 可调参数 ──
import os, json, time
CFG = dict(
    BASE_MODEL="Qwen/Qwen3-1.7B",
    REPO_RAW="https://raw.githubusercontent.com/dodio12138/naiwa-gothic-tarot/main/ai/corpus/data",
    SMOKE=''' + ('True' if smoke else 'False') + r''',
    NAME="v4-dpo2",
    NEW_REPEAT=3,               # 第九批（dpo9_train，v4-dpo 自己的错）重复 3 次
    FIX4_REPEAT=1,              # 第四批（dpo6_train，1,042 对，v3-dpo 的同类错）过 1 次
    OLD_N=600,                  # v4 偏好训练里的大牌旧对照（3,169 对）抽 600 对；小牌和三张 / 压缩对照（541 对）全部过 1 次
    MAX_LEN=2048,
    DPO_BETA=0.1, DPO_LR=2e-5, DPO_EPOCHS=1, DPO_GRAD_ACC=16,   # 每卡 1 对 × 累积 16 × 2 卡 = 每步 32 对
    RPO_ALPHA=0.5,              # 在改写（chosen）上加一项监督损失，防止整体风格漂移；设 None 关掉
    LORA=[8, 16, 0.05],
    COMPARE_SFT_N=40,           # 对照生成：第九批测试集全部 + v4 测试集抽 40 条（大小牌都有），v4-dpo vs v4-dpo2
    TIME_BUDGET_H=10.75,
    GGUF_TYPE="q8_0",
    OUT="/kaggle/working",
    T0=time.time(),
)
json.dump(CFG, open(f"{CFG['OUT']}/run_cfg.json", "w"), indent=1)
OUT = CFG["OUT"]
os.environ["TOKENIZERS_PARALLELISM"] = "false"
''')

    code(r'''
# 固定版本，和第三、四版训练一致
!pip install -q "transformers==4.53.2" "peft==0.16.0" "trl==0.19.1" "accelerate==1.8.1" "datasets==3.6.0" sentencepiece
''')

    md(r'''
## 公共代码
提示词和本机 Ollama 运行时逐字一致（同第三、四版笔记本）。''')

    code(r'''
%%writefile common.py
import glob, json, os, random, time, urllib.request
from transformers import TrainerCallback

CFG = json.load(open("/kaggle/working/run_cfg.json"))
OUT = CFG["OUT"]
SMOKE_N = {"dpo9_train": 48, "dpo9_val": 8, "dpo9_test": 6, "dpo6_train": 24, "v4_dpo_train": 400, "v4_sft_test": 12}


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
    s = "<|im_start|>system\n\n" + system + "<|im_end|>\n"
    for i, t in enumerate(turns):
        if t["role"] == "user":
            s += "<|im_start|>user\n" + t["content"] + (" /no_think" if i == len(turns) - 1 else "") + "<|im_end|>\n"
        else:
            s += "<|im_start|>assistant\n" + t["content"] + "<|im_end|>\n"
    return s + "<|im_start|>assistant\n<think>\n\n</think>\n\n"


def v4_adapter(name):
    """第四版的 LoRA（sft_adapter / dpo_adapter），来自挂载的第四版训练输出"""
    for q in sorted(glob.glob(f"/kaggle/input/**/{name}/adapter_config.json", recursive=True)):
        return os.path.dirname(q)
    return None


def done(name):
    p = f"{OUT}/{name}"
    if os.path.exists(f"{p}/adapter_config.json"):
        return p
    for q in glob.glob(f"/kaggle/input/**/{name}/adapter_config.json", recursive=True):
        os.system(f"cp -r '{os.path.dirname(q)}' '{p}'")
        return p
    return None


def last_ckpt(sub):
    c = glob.glob(f"{OUT}/{sub}/checkpoint-*") + glob.glob(f"/kaggle/input/**/{sub}/checkpoint-*", recursive=True)
    c = [x for x in c if os.path.exists(f"{x}/trainer_state.json")]
    return max(c, key=lambda p: int(p.rsplit("-", 1)[1])) if c else None


def load_v4(dtype, device):
    """Qwen3-1.7B + v4 sft_adapter + v4 dpo_adapter 依次合并 = 本机的 naiwa-v4-dpo"""
    from peft import PeftModel
    from transformers import AutoModelForCausalLM
    m = AutoModelForCausalLM.from_pretrained(CFG["BASE_MODEL"], torch_dtype=dtype, device_map={"": device})
    m = PeftModel.from_pretrained(m, v4_adapter("sft_adapter")).merge_and_unload()
    m = PeftModel.from_pretrained(m, v4_adapter("dpo_adapter")).merge_and_unload()
    return m


class Budget(TrainerCallback):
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

    code(r'''
from common import v4_adapter
SFT_A, DPO_A = v4_adapter("sft_adapter"), v4_adapter("dpo_adapter")
print("v4 sft_adapter:", SFT_A, "\nv4 dpo_adapter:", DPO_A)
assert SFT_A and DPO_A, "没找到第四版的 LoRA：右侧 Add Input → Notebook Output，选第四版训练笔记本跑完的版本"
''')

    md(r'''
## 偏好训练（DPO，两张卡并行）
起点 = v4-dpo（两层 LoRA 都合并进去），在它上面加一层新 LoRA；参考模型 = 关掉这层新 LoRA 的 v4-dpo。''')

    code(r'''
%%writefile train_dpo2.py
import json, math, os, random, torch
from datasets import Dataset
from peft import LoraConfig
from transformers import AutoTokenizer
from trl import DPOConfig, DPOTrainer
from common import CFG, OUT, Budget, last_ckpt, load_split, load_v4, render_prompt

rank, world = int(os.environ.get("LOCAL_RANK", 0)), int(os.environ.get("WORLD_SIZE", 1))
torch.cuda.set_device(rank)
FP16 = torch.cuda.get_device_capability(rank)[0] < 8
tok = AutoTokenizer.from_pretrained(CFG["BASE_MODEL"])
assert tok.eos_token == "<|im_end|>" and tok.bos_token is None, (tok.eos_token, tok.bos_token)

model = load_v4(torch.float32 if FP16 else torch.bfloat16, rank)
model.config.use_cache = False


def to_dpo(r):
    m = r["prompt"]
    return {"prompt": render_prompt(m[0]["content"], m[1:]), "chosen": r["chosen"][0]["content"], "rejected": r["rejected"][0]["content"]}


new = load_split("dpo9_train")
fix4 = load_split("dpo6_train")
v4 = load_split("v4_dpo_train")
keep = [r for r in v4 if r["source"] in ("minor_full", "minor_pilot", "three_compress")]
old = [r for r in v4 if r["source"] == "major"]
old = random.Random(0).sample(old, min(len(old), CFG["OLD_N"]))
train = new * CFG["NEW_REPEAT"] + fix4 * CFG["FIX4_REPEAT"] + keep + old
random.Random(1).shuffle(train)
if rank == 0:
    print("训练", len(train), "对：第九批", len(new), "×", CFG["NEW_REPEAT"], "+ 第四批", len(fix4), "×", CFG["FIX4_REPEAT"],
          "+ 小牌与三张 / 压缩", len(keep), "+ 大牌旧对照", len(old), flush=True)
dtr = Dataset.from_list([to_dpo(r) for r in train])
dva = Dataset.from_list([to_dpo(r) for r in load_split("dpo9_val")])
half = max(1, math.ceil(len(dtr) / (CFG["DPO_GRAD_ACC"] * world)) // 2)
r_, a_, d_ = CFG["LORA"]
cfg = DPOConfig(output_dir=f"{OUT}/dpo2", beta=CFG["DPO_BETA"], rpo_alpha=CFG["RPO_ALPHA"], learning_rate=CFG["DPO_LR"],
                num_train_epochs=CFG["DPO_EPOCHS"], lr_scheduler_type="cosine", warmup_ratio=0.05,
                per_device_train_batch_size=1, per_device_eval_batch_size=1, gradient_accumulation_steps=CFG["DPO_GRAD_ACC"],
                max_length=CFG["MAX_LEN"], max_prompt_length=CFG["MAX_LEN"] - 400, fp16=FP16, bf16=not FP16,
                gradient_checkpointing=True, gradient_checkpointing_kwargs={"use_reentrant": False},
                logging_steps=1 if CFG["SMOKE"] else 5, eval_strategy="steps", eval_steps=half, save_strategy="steps", save_steps=half,
                save_total_limit=2, report_to="none", disable_tqdm=True, ddp_find_unused_parameters=False, seed=42,
                use_logits_to_keep=True)
trainer = DPOTrainer(model=model, args=cfg, train_dataset=dtr, eval_dataset=dva, processing_class=tok, callbacks=[Budget()],
                     peft_config=LoraConfig(r=r_, lora_alpha=a_, lora_dropout=d_, task_type="CAUSAL_LM",
                                            target_modules=["q_proj", "k_proj", "v_proj", "o_proj"]))
if rank == 0:
    ex = trainer.train_dataset[0]
    print("DPO 样例末尾:", repr(tok.decode(ex["prompt_input_ids"][-30:])), "|", repr(tok.decode(ex["chosen_input_ids"][-8:])), flush=True)
ck = last_ckpt("dpo2")
if rank == 0:
    print("从断点接着训：" + ck if ck else "从头训练", flush=True)
trainer.train(resume_from_checkpoint=ck)
if trainer.is_world_process_zero():
    json.dump(trainer.state.log_history, open(f"{OUT}/dpo2_log.json", "w"), ensure_ascii=False, indent=1)
    if trainer.state.global_step >= trainer.state.max_steps:
        trainer.model.save_pretrained(f"{OUT}/dpo2_adapter")
        print("训完，LoRA 存在 dpo2_adapter/", flush=True)
''')

    code(r'''
import torch, subprocess
from common import done
NGPU = torch.cuda.device_count()
os.environ["PYTORCH_CUDA_ALLOC_CONF"] = "expandable_segments:True"
print("GPU:", NGPU, [torch.cuda.get_device_name(i) for i in range(NGPU)])
if not done("dpo2_adapter"):
    !torchrun --nproc_per_node={NGPU} train_dpo2.py
DPO2_OK = bool(done("dpo2_adapter"))
print("DPO2 完成:", DPO2_OK)
''')

    md(r'''
## 对照生成、导出 GGUF（单卡）
第九批测试集全部 + v4 测试集抽 `COMPARE_SFT_N` 条，用运行时的采样参数（temperature 0.6, top_p 0.9）生成 v4-dpo / v4-dpo2；第九批的附上审查前后两个版本。完整验收在本机跑。''')

    code(r'''
import gc, random, re, sys
from peft import PeftModel
from transformers import AutoTokenizer
from common import load_split, load_v4, render_prompt

tok = AutoTokenizer.from_pretrained(CFG["BASE_MODEL"])
tok.padding_side = "left"
END_ID = tok.convert_tokens_to_ids("<|im_end|>")
items = []
for r in load_split("dpo9_test"):
    m = r["prompt"]
    items.append({"case_id": r["case_id"], "task": r["task"], "action": r["action"], "prompt": render_prompt(m[0]["content"], m[1:]),
                  "fixed": r["chosen"][0]["content"], "v4_before_review": r["rejected"][0]["content"]})
old = load_split("v4_sft_test")
for r in random.Random(1).sample(old, min(len(old), CFG["COMPARE_SFT_N"])):
    m = r["messages"]
    items.append({"case_id": r["case_id"], "task": r["task"], "action": r["action"], "prompt": render_prompt(m[0]["content"], m[1:-1]),
                  "teacher": m[-1]["content"]})
prompts = [x["prompt"] for x in items]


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


LLAMA = "/tmp/llama.cpp"


def to_gguf(model, name):
    d = f"{OUT}/merged_{name}"
    model.save_pretrained(d, safe_serialization=True); tok.save_pretrained(d)
    if not os.path.exists(LLAMA):
        subprocess.run(["git", "clone", "-q", "--depth", "1", "https://github.com/ggml-org/llama.cpp", LLAMA], check=True)
    gguf = f"{OUT}/naiwa-qwen3-1.7b-{name}.{CFG['GGUF_TYPE']}.gguf"
    PIP_NAME = {"mistral_common": "mistral-common", "google": "protobuf"}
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


cmp = {}
m = load_v4(torch.float32, 0)          # 全程 fp32（T4 上 fp16 推理偶尔溢出）
cmp["v4-dpo"] = gen_all(m)
if DPO2_OK:
    m = PeftModel.from_pretrained(m, f"{OUT}/dpo2_adapter").merge_and_unload()
    cmp[CFG["NAME"]] = gen_all(m)
    to_gguf(m, CFG["NAME"])
del m; gc.collect(); torch.cuda.empty_cache()

report = []
for i, x in enumerate(items):
    row = {k: v for k, v in x.items() if k != "prompt"}
    for k, v in cmp.items():
        row[k] = v[i]
        row[k + "_issues"] = quick_issues(x["task"], x["action"], v[i])
    report.append(row)
json.dump(report, open(f"{OUT}/compare_dpo2.json", "w"), ensure_ascii=False, indent=1)
for k in cmp:
    print(k, "有问题:", sum(bool(x[k + "_issues"]) for x in report), "/", len(report))
for x in report[:3]:
    print("\n==", x["case_id"], x["task"], *[f"\n[{k}] {x[k][:200]}" for k in cmp])
''')

    code(r'''
meta = {k: v for k, v in CFG.items() if k != "T0"}
meta.update(dpo2_done=DPO2_OK, hours=round((time.time() - CFG["T0"]) / 3600, 2))
json.dump(meta, open(f"{OUT}/train_meta.json", "w"), ensure_ascii=False, indent=1)
if DPO2_OK: subprocess.run(["rm", "-rf", f"{OUT}/dpo2"])   # 训完删断点（留 LoRA）；没训完的留着续训
!ls -lh {OUT}
print(meta)
''')

    return {'cells': cells, 'metadata': {'kernelspec': {'display_name': 'Python 3', 'language': 'python', 'name': 'python3'},
                                         'language_info': {'name': 'python'}}, 'nbformat': 4, 'nbformat_minor': 4}


if __name__ == '__main__':
    for smoke, name in ((False, 'kaggle_v4dpo2_qwen3.ipynb'), (True, 'kaggle_v4dpo2_qwen3_smoke.ipynb')):
        json.dump(build(smoke), open(os.path.join(HERE, name), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
        print('写好', name)
