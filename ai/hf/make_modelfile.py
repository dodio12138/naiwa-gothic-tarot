"""生成 ai/hf/Modelfile：模板照抄本机 qwen3:1.7b（训练时按它对齐），系统提示词取自 ai/runtime/engine.py，参数同运行时。
用法：python3 ai/hf/make_modelfile.py"""
import os, subprocess, sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'runtime'))
from engine import GEN, SYSTEM  # noqa: E402

mf = subprocess.run(['ollama', 'show', 'qwen3:1.7b', '--modelfile'], capture_output=True, text=True, check=True).stdout
tpl = mf[mf.index('TEMPLATE """'):]
tpl = tpl[:tpl.index('"""', len('TEMPLATE """')) + 3]
system = SYSTEM.strip()   # 含末尾的 /no_think，和训练时一致
out = f'''# 奶蛙 · Naiwa（Qwen3-1.7B 微调）的 Ollama 配置。用法：把本文件和 GGUF 放在同一目录，
#   ollama create naiwa -f Modelfile
# 模板与 Qwen3 官方一致；系统提示词与参数同项目运行时（ai/runtime/engine.py）。
# 调用时请关闭思考（API 里 "think": false，或命令行 /set nothink）。
FROM ./naiwa-qwen3-1.7b-v4-dpo2.q8_0.gguf

{tpl}

PARAMETER stop "<|im_start|>"
PARAMETER stop "<|im_end|>"
PARAMETER temperature {GEN['temperature']}
PARAMETER top_p {GEN['top_p']}
PARAMETER top_k 20
PARAMETER repeat_penalty 1
PARAMETER num_ctx 4096

SYSTEM """{system}"""
'''
open(os.path.join(HERE, 'Modelfile'), 'w', encoding='utf-8').write(out)
print('写好 ai/hf/Modelfile')
