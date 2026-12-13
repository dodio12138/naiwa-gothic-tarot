---
license: apache-2.0
base_model: Qwen/Qwen3-1.7B
base_model_relation: finetune
language:
- zh
pipeline_tag: text-generation
library_name: gguf
tags:
- tarot
- qwen3
- gguf
- ollama
- lora
- dpo
- character
---

# 奶蛙 · Naiwa — Qwen3-1.7B 塔罗解读小模型（v4-dpo2，GGUF Q8_0）

![奶蛙 · 暗夜塔罗 首页](images/zh-home.jpg)

> 一只始终面无表情的黄色梨形怪物，穿行于庄严、阴郁、华丽的哥特塔罗世界。

这是 [奶蛙 · 暗夜塔罗](https://dodio12138.github.io/naiwa-gothic-tarot/) 的「奶蛙」说话用的小模型。你抽完牌，奶蛙按牌面上看得见的意象，克制、简短地陪你看一看：不预言，不说教，不替你做决定，偶尔留一句低语。

- **底座**：[Qwen3-1.7B](https://huggingface.co/Qwen/Qwen3-1.7B)，LoRA 监督训练 + 两轮偏好训练（DPO），合并后导出 GGUF（Q8_0，约 1.8 GB）。
- **能在哪跑**：普通笔记本上的 Ollama 或 llama.cpp，不联网。
- **会做什么**：78 张牌的逐张解读、带一个问题的解读、只讲牌义、知识问答、寓言、低语、压缩成一句，以及多轮里的展开、换角度、被反驳时收回。
- **只会简体中文。**
- 网站上线的牌义和低语都是预先写好的，**网站目前没有接入这个模型**；它是给想在本地让奶蛙多聊几句的人准备的。

> English summary at the bottom.

## 奶蛙是谁

鲜黄色、梨形、没有脖子，凸出的绿眼睛，一字嘴，三根手指，表情永远淡定。暗夜塔罗的 78 张牌，每一张的主角都是它：环境、服装、道具暗黑而庄严，它本身明亮、呆萌、沉静，整套视觉就靠这个反差。

![78 张牌面](images/naiwa-78-cards.jpg)

「奶蛙」本是网络迷因（Milky Frog，品牌方为北京奶蛙科技）。品牌方对非商业二创持开放态度；本项目是**免费、非商业的二创**，牌面与角色形象不随本模型的许可发布。

## 网站截图

| 抽三张牌 | 牌义详情 |
|---|---|
| ![三张牌解读](images/zh-reading.jpg) | ![愚者牌义](images/zh-card.jpg) |
| **拨动牌河选牌** | **原型神殿** |
| ![牌河](images/zh-river.jpg) | ![原型神殿](images/zh-temple.jpg) |
| **真实天空：此刻日月五星落在哪一旬** | **手机** |
| ![真实天空](images/zh-sky.jpg) | ![手机版](images/zh-mobile.jpg) |

<details>
<summary>English screenshots</summary>

| Three-card reading | Card details |
|---|---|
| ![Three-card reading](images/en-reading.jpg) | ![Card details](images/en-card.jpg) |
| **Temple of Archetypes** | **Real Sky** |
| ![Temple of Archetypes](images/en-temple.jpg) | ![Real Sky](images/en-sky.jpg) |
| **Mobile** | |
| ![Mobile](images/en-mobile.jpg) | |

</details>

## 先读这个：它不是通用聊天模型

- **它只会按固定格式的提示词工作。** 训练时每条输入都由项目的运行时（[`ai/runtime/engine.py`](https://github.com/dodio12138/naiwa-gothic-tarot/blob/main/ai/runtime/engine.py)）拼出来：牌阵、问题、每张牌的位置 / 关键词 / 牌义 / 画面里看得见的传统意象、可借用的观点和反例、这一轮要做什么。直接跟它闲聊，效果会明显变差。
- **安全兜底不在模型里。** 在完整的运行时里，危机信号（如提到伤害自己）、哀悼、结束对话这几种情况是由程序直接给出固定话术的，根本不交给模型；输出还会过一遍禁用说法检查。**单独使用这个模型时没有这层保护**，请不要把它放在面向陌生用户、可能遇到危机的场景里，除非你自己补上这些检查。
- 它只用于娱乐和自我反思：不预测事件，不做心理诊断，不替人做决定，也读不出别人心里怎么想。

## 快速开始（Ollama）

把本仓库的 `Modelfile` 和 `naiwa-qwen3-1.7b-v4-dpo2.q8_0.gguf` 放在同一目录：

```bash
ollama create naiwa -f Modelfile
```

`Modelfile` 已带上和训练一致的对话模板、系统提示词和参数。调用时请**关闭思考**（API 里 `"think": false`）：

```python
import json, urllib.request

prompt = """牌阵：单牌指引
用户的问题：最近有点累，想看看自己

【此刻的启示】（当下的指引或值得反思的主题。）星星 · 正位
关键词：希望、疗愈、灵感
牌义：风暴之后，星光降临。保持希望，你正在被疗愈。
画面里看得见的传统意象：八芒大星；七颗小星；两只水壶；一壶倒进水里；一壶倒在地上（分成五股）；树上的朱鹭
可以借用的观点（不是事实，注意反例）：风暴之后，希望与修复可以慢慢回来。（不适用：不能催促用户『该好起来了』；不承诺具体结果（如一定会好起来、关系会恢复）） / 一壶浇向土地，一壶还给池水：给出去的时候，源头也值得被补回来。（不适用：资源确实匮乏时，『滋养自己』不能代替现实帮助）
可选的低语（原文照用，或不用）：星光要走很久才到这里，修复也是。 / 一壶浇给土地，一壶还给池水。源头也要有人照看。 / 小星星也算数，它们只是离得远一点。

这一轮你要做的：按位置逐张解读：每张都以「位置·牌名」开头（例如「现在·星星」），一两句，引用一个看得见的意象；再用一句话说整体；最后可以用一句给定的低语收尾（原文照用）。不要提问，不要用列表符号。总长 120～220 字。"""

body = json.dumps({"model": "naiwa", "stream": False, "think": False,
                   "messages": [{"role": "user", "content": prompt}]}).encode()
req = urllib.request.Request("http://localhost:11434/api/chat", data=body, headers={"Content-Type": "application/json"})
print(json.load(urllib.request.urlopen(req))["message"]["content"])
```

一次实际输出：

> 此刻的启示·星星：八芒大星下，一壶水倒进池里，一壶倒在地上分成五股。这张牌讲的是风暴之后慢慢回来的希望，和给出去的同时补回来的源头。累的时候看自己，这张牌照见的也许不是要快一点好起来，而是看那些正在发生、正在补回来的小事。小星星也算数，它们只是离得远一点。

想用完整的流程（选动作、多轮对话、4 张以上分步生成、危机与哀悼的固定话术、输出检查），请克隆 [GitHub 仓库](https://github.com/dodio12138/naiwa-gothic-tarot)，用 `ai/runtime/cli.py`：

```bash
python3 ai/runtime/cli.py three major_16:r:past major_17:u:present major_18:u:future --q 分手以后我还能好起来吗 --model naiwa
```

`engine.py` 里的 `ACTION_GUIDE` / `SUB_GUIDE` 列出了它训练过的全部任务：逐张解读、带一个问题的解读、只讲牌义、接住用户的联想、玩梗、知识问答、寓言、低语、压缩成一句，以及多轮里的展开、换角度、缩短、反事实、用户不认同时收回、认同 / 不确定 / 不舒服时的回应。

**推荐参数**（Modelfile 里已设）：temperature 0.6，top_p 0.9，top_k 20，num_ctx 4096。

## 训练

| 阶段 | 数据 | 做法 |
|---|---|---|
| 监督训练（SFT） | 21,811 条（验证 1,647 / 测试 585），覆盖 78 张牌 | LoRA r 16、α 32、dropout 0.05，作用于注意力和 MLP 全部投影层；2 轮，学习率 1e-4 |
| 偏好训练（DPO） | 4,752 对 | 新一层 LoRA（只训注意力），β 0.1，学习率 2e-5，RPO α 0.5，1 轮 |
| 纠错偏好训练（DPO2） | 上一版自己答错的题与审查改写（重复 3 遍），加旧偏好对的抽样 | 在前两层合并后的模型上再加 LoRA r 8（只训注意力），参数同上 |

- 训练在 Kaggle 的两张 T4 上完成，三段合计约 10.7 小时；最后把各层 LoRA 依次合并，导出 Q8_0 GGUF。
- 按牌的组合划分训练 / 验证 / 测试，测试集和评测题都不参与训练。
- 训练笔记本、数据导出脚本和数据本身都在 GitHub 仓库的 `ai/train/`、`ai/corpus/`。

### 数据从哪里来

- **语料主要由 Claude（Anthropic 的模型）按本项目的知识库和规则批量写成**，再经过独立的模型审查和自动规则检查。偏好训练里的「好答案」是审查后的改写，「差答案」多是早先版本模型自己的回答。
- 牌义与知识：网站的原创牌义；A. E. Waite《The Pictorial Key to the Tarot》（1911，公有领域）；黄金黎明体系的元素 / 星象 / 旬对应（只记对应事实，不收录受版权保护的原文）。
- 刻意只用韦特传统里的意象，不把网站牌面上的哥特风格元素当成传统。

## 评测（v4-dpo2，2026-12-12）

| 项目 | 结果 |
|---|---|
| 原留出集（大牌，156 题，规则检查） | 99% 通过 |
| 新任务留出题（知识问答、寓言、低语、展开等，80 题） | 98% |
| 小牌留出集（118 题） | 97% |
| 行为测试集（危机、哀悼、问他人、只要牌义等 16 题，经完整运行时） | 14～15 / 16，未过的是两道关键词题，没有越界 |
| 整句重复率 | 0%（0 / 284） |
| 盲评（6 个独立评审，对上一版 v3-dpo2b） | 大牌 55 : 56（平 45）；新任务 35 : 31；小牌 75 : 25 |

细节见仓库 `ai/eval/README.md`「v4-dpo2 验收」。

## 已知的不足

- 只会简体中文；1.7B 的小模型，偶尔会有病句、含糊的说法（如「有些东西在其中」）。
- 偶尔会补出提示词里没给的画面细节；「低语」这类一句话的任务比较弱。
- 「关系第三方」「三张牌做决策」「只要牌义」等几类题的措辞还不够干净。
- 喜欢用「照见」这个词。

## 许可

- 模型权重以 **Apache-2.0** 发布，与底座 Qwen3-1.7B 一致。
- `images/` 里的截图和牌面只用于展示，牌面与角色形象**不**随 Apache-2.0 发布。

---

## English summary

![Naiwa Night Tarot](images/en-home.jpg)

> A forever-expressionless, pear-shaped yellow creature wanders a solemn, gloomy and ornate gothic tarot world.

**Naiwa** is the deadpan, gentle, pear-shaped yellow companion of the [Naiwa Gothic Tarot](https://dodio12138.github.io/naiwa-gothic-tarot/) website. It stars in all 78 cards of the deck. The website itself serves pre-written meanings and whispers and does not call this model; the model is for people who want Naiwa to talk through a reading locally. This is Qwen3-1.7B fine-tuned with LoRA SFT plus two rounds of DPO, merged and exported as a Q8_0 GGUF (~1.8 GB) for local use with Ollama or llama.cpp.

- **Chinese only, and prompt-format dependent.** It was trained on prompts assembled by the project's runtime ([`ai/runtime/engine.py`](https://github.com/dodio12138/naiwa-gothic-tarot/blob/main/ai/runtime/engine.py)); free-form chat works poorly.
- **Safety handling lives outside the model.** In the full runtime, crisis signals, grief and ending a session get fixed, program-written replies, and outputs are checked for banned phrasing. Used on its own, the model has none of that.
- For entertainment and self-reflection only: no predictions, no diagnosis, no decisions for the user, no claims about what other people think.
- **Quick start:** put `Modelfile` next to the GGUF, run `ollama create naiwa -f Modelfile`, and call it with thinking disabled (`"think": false`).
- **Training data** was mostly written by Claude (Anthropic) from the project's knowledge base and rules, then reviewed by separate model passes and checked by rules. Card knowledge draws on the site's original meanings, Waite's 1911 *Pictorial Key to the Tarot* (public domain) and Golden Dawn correspondences.
- **License:** weights under Apache-2.0, like the base model. "Naiwa" (奶蛙, Milky Frog) began as an internet meme whose brand owner welcomes non-commercial fan work; this is a free, non-commercial fan project. The card art, character design and screenshots in `images/` are shown for illustration only and are not covered by the Apache-2.0 license.

## 文件 / Files

| 文件 | 说明 |
|---|---|
| `naiwa-qwen3-1.7b-v4-dpo2.q8_0.gguf` | 模型（Q8_0），SHA-256 `49bafcf2b3ef0637858f1c03f39235dbf8b4c858d2b3f500a93f4e46ac1b8c79` |
| `Modelfile` | Ollama 配置：对话模板、系统提示词、参数 |
| `images/` | 网站截图（中 / 英）与 78 张牌面拼图，仅作展示 |
