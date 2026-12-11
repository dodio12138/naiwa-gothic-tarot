"""生成第四版（v4，大小牌 78 张全量重训）的 Kaggle 笔记本：在第三版笔记本（make_notebook.py）的基础上改几处。

- 数据：ai/corpus/data/v4_*.jsonl（export_v4.py 导出：大牌主语料 + 小牌试写与全量 + 第八批三张 / 压缩 + 第四批纠错对照）。
- 偏好训练按第四次训练验证过的做法：学习率 2e-5、rpo_alpha 0.5（在 chosen 上加监督损失，防止风格漂移）、LoRA r8 只训注意力。
- 候选命名 v4-sft、v4-dpo；其余（双卡、断点续训、对照生成、GGUF 导出）不变。
用法：python3 ai/train/make_notebook_v4.py → kaggle_lora_qwen3_v4.ipynb、kaggle_lora_qwen3_v4_smoke.ipynb
"""
import json
import os

from make_notebook import HERE, build

SUBS = [
    ('（第三版）', '（第四版 · 大小牌 78 张）'),
    ('v3-sft', 'v4-sft'),
    ('v3-dpo', 'v4-dpo'),
    ('DPO_LR=5e-6,', 'DPO_LR=2e-5, RPO_ALPHA=0.5,'),
    ('全量 1456 条太慢', '全量约 1600 条太慢'),
    ('glob.glob(f"/kaggle/input/**/{name}.jsonl", recursive=True)', 'glob.glob(f"/kaggle/input/**/v4_{name}.jsonl", recursive=True)'),
    ("f\"{CFG['REPO_RAW']}/{name}.jsonl\"", "f\"{CFG['REPO_RAW']}/v4_{name}.jsonl\""),
    ('beta=CFG["DPO_BETA"], learning_rate=CFG["DPO_LR"]', 'beta=CFG["DPO_BETA"], rpo_alpha=CFG["RPO_ALPHA"], learning_rate=CFG["DPO_LR"]'),
]


def build_v4(smoke):
    nb = build(smoke)
    text = json.dumps(nb, ensure_ascii=False)
    for a, b in SUBS:
        ja, jb = json.dumps(a, ensure_ascii=False)[1:-1], json.dumps(b, ensure_ascii=False)[1:-1]
        assert ja in text, a
        text = text.replace(ja, jb)
    assert 'v3-' not in text
    return json.loads(text)


if __name__ == '__main__':
    for smoke, name in ((False, 'kaggle_lora_qwen3_v4.ipynb'), (True, 'kaggle_lora_qwen3_v4_smoke.ipynb')):
        json.dump(build_v4(smoke), open(os.path.join(HERE, name), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
        print('写好', name)
