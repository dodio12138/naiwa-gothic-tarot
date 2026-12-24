"""生成在 Kaggle 上跑验收评测的笔记本（本机忙的时候用）：和本机同一份代码、同一版 Ollama、同一套模板和参数。

跑的内容 = ai/eval/run_eval.py 三套留出题各 2 次 + ai/runtime/bench.py 3 轮。盲评不在这里做，把 results/ 取回来再配对。
输入：训练笔记本的输出（metadata 里已写好，导入后在 Input 里核对）；对照的 1.7B 从公开的 Hugging Face 仓库下。
用法：python3 ai/train/make_notebook_eval.py <仓库提交号> <训练笔记本的 scriptVersionId> → kaggle_eval_s1.ipynb
"""
import json
import os
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
OLLAMA_VERSION = '0.18.3'   # 和本机一致


def modelfile_template():
    t = subprocess.run(['ollama', 'show', 'qwen3:1.7b', '--modelfile'], capture_output=True, text=True, check=True).stdout
    lines = [l for l in t.split('\n') if not l.startswith('#')]
    cut = next((i for i, l in enumerate(lines) if l.startswith('LICENSE')), len(lines))
    return '\n'.join('FROM __GGUF__' if l.startswith('FROM ') else l for l in lines[:cut])


def main(commit, version_id):
    md = f"""# 奶蛙小模型 s1 · 验收评测
Settings：GPU T4 x2，Internet 打开；Input 里要有训练笔记本 `kaggle_small_qwen3_06b` 的输出。Save Version → Save & Run All。
代码固定在提交 `{commit[:7]}`，Ollama {OLLAMA_VERSION}。产出 `eval_s1.zip`（results、reports、logs）。"""
    setup = f'''import glob, json, os, re, shutil, subprocess, time, urllib.request
def sh(c):
    r = subprocess.run(c, shell=True, text=True, capture_output=True)
    print((r.stdout + r.stderr)[-1500:]); assert r.returncode == 0, c
sh("nvidia-smi -L")
sh("git clone -q --filter=blob:none --no-checkout https://github.com/dodio12138/naiwa-gothic-tarot.git /tmp/repo && cd /tmp/repo && git sparse-checkout set --no-cone '/ai/**' '/data/**' && git checkout -q {commit} && git log -1 --oneline")
sh("(which zstd || (apt-get update -qq && apt-get install -y -qq zstd)) && curl -fsSL https://ollama.com/install.sh | OLLAMA_VERSION={OLLAMA_VERSION} sh")
env = dict(os.environ, OLLAMA_MAX_LOADED_MODELS="5", OLLAMA_NUM_PARALLEL="1", OLLAMA_KEEP_ALIVE="60m", OLLAMA_MODELS="/tmp/ollama")
srv = subprocess.Popen(["ollama", "serve"], env=env, stdout=open("/tmp/ollama.log", "w"), stderr=subprocess.STDOUT)
for _ in range(60):
    try:
        print(urllib.request.urlopen("http://localhost:11434/api/version").read()); break
    except Exception: time.sleep(1)'''
    models = f'''TPL = {modelfile_template()!r}
found = {{os.path.basename(p): p for p in glob.glob("/kaggle/input/**/*.gguf", recursive=True)}}
print(found)
M = {{f"naiwa-s1-{{k}}:0.6b" + tag: found[f"naiwa-qwen3-0.6b-s1-{{k}}.{{q}}.gguf"]
     for k in ("dpo", "sft") for tag, q in (("", "q8_0"), ("-q4", "q4_k_m"))}}
HF = "https://huggingface.co/dodio12138/naiwa-tarot-1.7b/resolve/main/"
BASE = "/tmp/base.gguf"
urllib.request.urlretrieve(HF + "naiwa-qwen3-1.7b-v4-dpo2.q8_0.gguf", BASE)
M["naiwa-v4-dpo2:1.7b"] = BASE
for name, path in M.items():
    open("/tmp/Modelfile", "w").write(TPL.replace("__GGUF__", path))
    subprocess.run(["ollama", "create", name, "-f", "/tmp/Modelfile"], check=True, capture_output=True)
sh("ollama list && sha256sum /tmp/base.gguf")'''
    smoke = '''# 先跑 3 道行为题，确认输出正常、用上了 GPU
for m in M:
    sh(f"cd /tmp/repo && python3 ai/runtime/bench.py {m} bench.001 bench.005 bench.015")
sh("ollama ps")
print(json.load(open("/tmp/repo/ai/runtime/reports/traces_naiwa-s1-dpo-0.6b.json"))[0]["output"])'''
    run = '''from concurrent.futures import ThreadPoolExecutor
LOG = "/tmp/repo/logs"; os.makedirs(LOG, exist_ok=True)
SETS = ["heldout_v1", "heldout_v2_new", "heldout_v3_minor"]
def job(m):
    t = m.replace(":", "-"); t0 = time.time(); bad = []
    def one(cmd, log):
        with open(f"{LOG}/{log}", "w") as f:
            if subprocess.run(cmd, shell=True, cwd="/tmp/repo", stdout=f, stderr=subprocess.STDOUT).returncode: bad.append(log)
    for s in SETS: one(f"python3 -u ai/eval/run_eval.py {m} 2 {s}", f"{t}@{s}.log")
    for r in ((1, 2, 3) if not m.endswith("-q4") else ()):
        one(f"python3 -u ai/runtime/bench.py {m}", f"{t}.bench{r}.log")
        shutil.copy(f"/tmp/repo/ai/runtime/reports/traces_{t}.json", f"{LOG}/traces_{t}.r{r}.json")
        shutil.copy(f"/tmp/repo/ai/runtime/reports/bench_{t}.md", f"{LOG}/bench_{t}.r{r}.md")
    print(m, f"{(time.time() - t0) / 60:.1f} min", "失败：" + str(bad) if bad else "ok", flush=True)
    return bad
with ThreadPoolExecutor(len(M)) as ex: bads = list(ex.map(job, M))
for f in sorted(glob.glob(f"{LOG}/*.log")):
    L = open(f).read().split("\\n"); print(os.path.basename(f), "|", next((l for l in reversed(L) if "通过" in l), L[-3:]))'''
    pack = '''os.makedirs("/tmp/out/results", exist_ok=True); os.makedirs("/tmp/out/reports", exist_ok=True)
for m in M:
    t = m.replace(":", "-")
    for f in [f"/tmp/repo/ai/eval/results/{t}.json"] + glob.glob(f"/tmp/repo/ai/eval/results/{t}@*.json"): shutil.copy(f, "/tmp/out/results")
shutil.copytree(LOG, "/tmp/out/logs", dirs_exist_ok=True)
shutil.make_archive("/kaggle/working/eval_s1", "zip", "/tmp/out")
srv.terminate(); sh("ls -la /kaggle/working && ls /tmp/out/results")
assert not any(bads), bads'''
    code = lambda s: {'cell_type': 'code', 'metadata': {}, 'execution_count': None, 'outputs': [], 'source': s.splitlines(True)}
    nb = {'nbformat': 4, 'nbformat_minor': 5, 'cells': [{'cell_type': 'markdown', 'metadata': {}, 'source': md.splitlines(True)}]
          + [code(s) for s in (setup, models, smoke, run, pack)],
          'metadata': {'kernelspec': {'display_name': 'Python 3', 'language': 'python', 'name': 'python3'}, 'language_info': {'name': 'python'},
                       'kaggle': {'accelerator': 'nvidiaTeslaT4', 'isGpuEnabled': True, 'isInternetEnabled': True,
                                  'dataSources': [{'sourceId': int(version_id), 'sourceType': 'kernelVersion'}]}}}
    for i, c in enumerate(nb['cells']):
        c['id'] = f'c{i}'
        if c['cell_type'] == 'code':
            compile(''.join(c['source']), f'cell{i}', 'exec')
    json.dump(nb, open(os.path.join(HERE, 'kaggle_eval_s1.ipynb'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print('ok')


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
