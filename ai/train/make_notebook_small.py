"""生成小模型（Qwen3-0.6B，目标是在浏览器里跑）的 Kaggle 笔记本：在第三版笔记本（make_notebook.py）的基础上改几处。

和 1.7B 的 v4 相比：
- 底模换成 Qwen3-0.6B（同一套分词器和提示词格式，运行时不用改）。模型小，LoRA 秩加大到 64、监督训练 3 轮。
- 数据 = v4 全量 + 第四批、第九批纠错改写。纠错对照在偏好训练里加了份量：v4 那次只占四分之一、只过一遍，被冲淡了。
- 训练集里和验证 / 测试集提示词完全相同的条目先剔掉（多是大牌阵逐张解读，同牌同位置同问题就会撞）。
- 一次出两个候选 s1-sft、s1-dpo，各导出 q8_0（验收用）和 q4_k_m（上网页用）。
用法：python3 ai/train/make_notebook_small.py → kaggle_small_qwen3_06b.ipynb、kaggle_small_qwen3_06b_smoke.ipynb
"""
import json
import os

from make_notebook import HERE, build

OLD_LOAD = '''def load_split(name):
    local = glob.glob(f"/kaggle/input/**/{name}.jsonl", recursive=True)
    if local:
        text = open(local[0], encoding="utf-8").read()
    else:
        text = urllib.request.urlopen(f"{CFG['REPO_RAW']}/{name}.jsonl").read().decode("utf-8")
    rows = [json.loads(l) for l in text.splitlines() if l.strip()]
    if CFG["SMOKE"]:
'''
NEW_LOAD = '''FILES = {   # 每份数据由哪些文件拼成、各过几遍
    "sft_train": [("v4_sft_train", 1), ("sft6_train", 1), ("sft9_train", 1)],
    "sft_val": [("v4_sft_val", 1)], "sft_test": [("v4_sft_test", 1)],
    "dpo_train": [("v4_dpo_train", 1), ("dpo6_train", 1), ("dpo9_train", 3)],   # v4_dpo_train 里已含一遍 dpo6
    "dpo_val": [("v4_dpo_val", 1), ("dpo9_val", 1)],
}
HELD = {"sft_train": ["sft_val", "sft_test"], "dpo_train": ["dpo_val", "sft_test"]}   # 训练集里要剔掉和这些提示词相同的


def read_file(name):
    local = glob.glob(f"/kaggle/input/**/{name}.jsonl", recursive=True)
    if local:
        text = open(local[0], encoding="utf-8").read()
    else:
        text = urllib.request.urlopen(f"{CFG['REPO_RAW']}/{name}.jsonl").read().decode("utf-8")
    return [json.loads(l) for l in text.splitlines() if l.strip()]


def prompt_key(r):
    return json.dumps(r["messages"][:-1] if "messages" in r else r["prompt"], ensure_ascii=False, sort_keys=True)


def load_split(name):
    rows = [r for f, k in FILES[name] for r in read_file(f) * k]
    if name in HELD:
        held = {prompt_key(r) for s in HELD[name] for f, _ in FILES[s] for r in read_file(f)}
        n = len(rows)
        rows = [r for r in rows if prompt_key(r) not in held]
        if os.environ.get("LOCAL_RANK", "0") == "0":
            print(f"{name}: {n} 条，剔掉和验证 / 测试集重合的 {n - len(rows)} 条，剩 {len(rows)}", flush=True)
    if CFG["SMOKE"]:
'''

OLD_GGUF = '''    subprocess.run(["rm", "-rf", d])
    print(name, os.path.getsize(gguf) / 1e9, "GB", flush=True)
'''
NEW_GGUF = '''    print(name, os.path.getsize(gguf) / 1e9, "GB", flush=True)
    try:   # 上网页用的 q4_k_m：先转 f16 再量化。这一步失败不影响 q8_0 和后面的候选
        q = f"{LLAMA}/build/bin/llama-quantize"
        if not os.path.exists(q):
            subprocess.run(["cmake", "-S", LLAMA, "-B", f"{LLAMA}/build", "-DCMAKE_BUILD_TYPE=Release", "-DGGML_CUDA=OFF",
                            "-DLLAMA_CURL=OFF", "-DLLAMA_BUILD_TESTS=OFF"], check=True, capture_output=True, text=True)
            subprocess.run(["cmake", "--build", f"{LLAMA}/build", "--target", "llama-quantize", "-j", "4"], check=True, capture_output=True, text=True)
        f16, q4 = f"/tmp/{name}.f16.gguf", f"{OUT}/naiwa-qwen3-0.6b-{name}.q4_k_m.gguf"
        subprocess.run([sys.executable, f"{LLAMA}/convert_hf_to_gguf.py", d, "--outtype", "f16", "--outfile", f16], check=True, capture_output=True, text=True)
        subprocess.run([q, f16, q4, "Q4_K_M"], check=True, capture_output=True, text=True)
        os.remove(f16)
        print(name, "q4_k_m", os.path.getsize(q4) / 1e9, "GB", flush=True)
    except Exception as e:
        print("q4_k_m 没做成（不影响 q8_0）：", e, (getattr(e, "stderr", "") or "")[-800:], flush=True)
    subprocess.run(["rm", "-rf", d])
'''

SUBS = [
    ('Qwen3-1.7B LoRA 微调（第三版）', 'Qwen3-0.6B LoRA 微调（小模型第一版）'),
    ('Qwen/Qwen3-1.7B', 'Qwen/Qwen3-0.6B'),
    ('naiwa-qwen3-1.7b-', 'naiwa-qwen3-0.6b-'),
    ('下载两个 `.gguf`', '下载 `.gguf`（每个候选各有 q8_0 和 q4_k_m）'),
    ('v3-sft', 's1-sft'),
    ('v3-dpo', 's1-dpo'),
    ('EPOCHS=2, LR=1e-4, LORA=[16, 32, 0.05]', 'EPOCHS=3, LR=2e-4, LORA=[64, 64, 0.05]'),
    ('DPO_LR=5e-6,', 'DPO_LR=2e-5, RPO_ALPHA=0.5,'),
    ('全量 1456 条太慢', '全量约 1600 条太慢'),
    ('beta=CFG["DPO_BETA"], learning_rate=CFG["DPO_LR"]', 'beta=CFG["DPO_BETA"], rpo_alpha=CFG["RPO_ALPHA"], learning_rate=CFG["DPO_LR"]'),
    ('LoraConfig(r=8, lora_alpha=16,', 'LoraConfig(r=16, lora_alpha=32,'),
    (OLD_LOAD, NEW_LOAD),
    (OLD_GGUF, NEW_GGUF),
]


def build_small(smoke):
    nb = build(smoke)
    for a, b in SUBS:
        n = 0
        for c in nb['cells']:
            n += c['source'].count(a)
            c['source'] = c['source'].replace(a, b)
        assert n, f'没找到要替换的：{a[:60]}'
    text = json.dumps(nb, ensure_ascii=False)
    assert 'v3-' not in text and '1.7' not in text.replace('10.75', ''), '还有旧版本的名字没换掉'
    return nb


if __name__ == '__main__':
    for smoke, name in ((False, 'kaggle_small_qwen3_06b.ipynb'), (True, 'kaggle_small_qwen3_06b_smoke.ipynb')):
        json.dump(build_small(smoke), open(os.path.join(HERE, name), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
        print('写好', name)
