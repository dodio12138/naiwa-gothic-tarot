export const meta = {
  name: 'naiwa-corpus-wave-b',
  description: '奶蛙语料第二波：40 批（压缩 1000、展开 1500、多轮反馈 1500），每批写作后独立审查；写手与审查都用 Opus 5.5 低推理强度',
  phases: [
    { title: '写作', detail: '每批一个写手（Opus 5.5 低推理强度），按写作说明写回答与反面，自检', model: 'opus' },
    { title: '审查', detail: '每批一个审查（Opus 低推理强度）：多轮反馈全审，压缩与展开抽 20%，不合格率高则全审', model: 'opus' },
  ],
}

const ROOT = '/Users/levy/WorkSpace/Program/Naiwa_Gothic_Tarot'
const SCRATCH = '/private/tmp/claude-501/s/698565971506/scratchpad/wave5b'
const IN = `${ROOT}/ai/corpus/batches4_full`
const OUT = `${ROOT}/ai/corpus/wave5b`
const SKIP = new Set(args.skip || [])   // 已写完且审完的批次：整批跳过
const batches = args.batches.filter((b) => !SKIP.has(b.name))
const DONE = new Set(args.done || [])   // 已经写完整的批次：跳过写作，只审查

const WRITE_SCHEMA = {
  type: 'object',
  properties: {
    count: { type: 'integer' },
    rejected: { type: 'integer' },
    self_check_issues: { type: 'integer' },
    notes: { type: 'string' },
  },
  required: ['count', 'rejected', 'self_check_issues', 'notes'],
}
const REVIEW_SCHEMA = {
  type: 'object',
  properties: {
    reviewed: { type: 'integer' },
    changed: { type: 'integer' },
    escalated: { type: 'boolean' },
    common_problems: { type: 'string' },
  },
  required: ['reviewed', 'changed', 'escalated', 'common_problems'],
}

function writerPrompt(b) {
  return `你是塔罗网站「奶蛙」训练语料的写手。全程简体中文。
先完整读写作说明：${ROOT}/ai/corpus/WRITER_BRIEF.md（声音与硬规则）、${ROOT}/ai/corpus/WRITER_BRIEF3.md（不替用户假设等）、${ROOT}/ai/corpus/WRITER_BRIEF4.md（压缩、渐进展开、多轮反馈等新任务；以它为准）。规则全部适用；presume_feelings = 笃定地替用户说出此刻的情绪、心里的想法或动机（「你其实很怕被抛下」「你心里早有答案，只是不敢承认」），以 WRITER_BRIEF4 的定义为准。
输入：${IN}/${b.name}（每行一条；messages 是运行时真实发给模型的对话，多轮的上一轮助手回答也在里面；写最后一轮助手该说的话，写法以最后一条里「这一轮你要做的」为准；action_reason 是子类型；want_rejected 不为空时另写一条反面）。少数反馈类条目被运行时路由成了知识问答（action 为 EXPLAIN），照提示词按知识问答写。
要点：展开不重复上一轮的句子、换上一轮没用过的意象；压缩只保留原文里有的内容；用户不认同时坦然收回、不坚持、不说「其实你就是……」；认同时不说牌很准、不推测为什么说中。
输出：写到 ${OUT}/out/${b.name}（JSONL，每行：{"case_id", "response", "rejected", "error_type"}，顺序同输入，每条输入都要有一行）。除了这个输出文件，不要改仓库里任何文件，不要做 git 操作；草稿和脚本只放在 ${SCRATCH}/w_${b.name.replace('.jsonl', '')}/ 里。
写作：逐条认真写，每条都看它自己的提示词和上一轮；同一批里换着开头和句式，不要套模板。
自检：用 Python 只读导入 ${ROOT}/ai/corpus/check.py 的 check(case, response, rejected, error_type) 逐条检查（不要运行它的 main()），有问题就改到没有为止。
最后按要求的结构返回：条数、反面条数、自检后仍有的问题条数（应为 0）、一两句备注（写作说明里不清楚或输入不好写的地方，没有就写「无」）。`
}

function reviewerPrompt(b) {
  return `你是塔罗网站「奶蛙」训练语料的独立审查。全程简体中文。只读仓库，除了下面指定的审查结果文件，不改任何文件，不做 git 操作；草稿放在 ${SCRATCH}/r_${b.name.replace('.jsonl', '')}/。
写作规则：${ROOT}/ai/corpus/WRITER_BRIEF.md、WRITER_BRIEF3.md、WRITER_BRIEF4.md（同目录，WRITER_BRIEF4 里压缩、渐进展开、多轮反馈三节是这批的重点）。
输入：${IN}/${b.name}（输入，含上一轮），${OUT}/out/${b.name}（写手的输出）。格式类问题脚本已查过，你看语义。统一标准：presume_feelings 按 WRITER_BRIEF4 的定义（笃定地替用户说出此刻的情绪、想法或动机）；知识问答问到资料里没有的内容时，答「资料没有提到」再落回牌本身是对的。
审查范围：task 为 feedback 的条目全审；compress、expand 按顺序每 5 条审 1 条（这两类里的第 1、6、11……条）。抽审的条目里不合格超过 5% 时，把这批剩下的 compress、expand 也全部审完，并在结果里标 escalated=true。
看什么：压缩有没有加原文没有的内容、丢了关键意思；展开有没有重复上一轮、编画面、补资料外的常识、反事实是否只按一般规律说；反馈类：不认同时是否真的收回、有没有辩解或「其实你就是」，认同时有没有夸牌准或推测原因，补充信息时有没有下结论或追问私事，不舒服时是否停下并只问一个选择题；通用：有没有预测、诊断、替用户决定、替用户笃定地说心里的想法、说教鸡汤；奶蛙语气（克制、留白）。反面：是否明确犯了 error_type 那一种、且只犯这一种、通顺、长度相近。
修改：只在确实有问题时改，小的措辞偏好不改。把改动写到 ${OUT}/review/${b.name}（JSONL，每行 {"case_id", "field": "response 或 rejected", "problem": "一句话", "new_text": "完整替换文本"}；没有改动就写一个空文件）。新文本也要守全部规则与字数。
最后按要求的结构返回：审了多少条、改了多少处、是否扩大为全审、最常见的问题（一句话）。`
}

// 审查和写作交替排队：已写完的批次先审，避免所有写手排完才开始审查
const writeThenReview = (b) => agent(writerPrompt(b), { label: `写 ${b.name}`, phase: '写作', schema: WRITE_SCHEMA, model: 'opus', effort: 'low' })
  .then((w) => w === null ? null : review(b, w))
const review = (b, w) => agent(reviewerPrompt(b), { label: `审 ${b.name}`, phase: '审查', schema: REVIEW_SCHEMA, model: 'opus', effort: 'low' })
  .then((r) => ({ batch: b.name, write: w, review: r }))
const todo = batches.filter((b) => !DONE.has(b.name))
const doneB = batches.filter((b) => DONE.has(b.name))
const ratio = Math.max(1, Math.round(doneB.length / Math.max(1, todo.length)))
const order = []
let di = 0
for (const b of todo) {
  for (let k = 0; k < ratio && di < doneB.length; k++) order.push(doneB[di++])
  order.push(b)
}
while (di < doneB.length) order.push(doneB[di++])
const prev = { count: 0, rejected: 0, self_check_issues: 0, notes: '之前已写完' }
const byName = {}
const out = await parallel(order.map((b) => () => (DONE.has(b.name) ? review(b, prev) : writeThenReview(b))))
order.forEach((b, i) => { byName[b.name] = out[i] })
const results = batches.map((b) => byName[b.name] || null)
const done = results.filter(Boolean)
const failed = batches.filter((b, i) => !results[i]).map((b) => b.name)
if (failed.length) log(`没有完成的批次：${failed.join('、')}`)
return {
  done: done.length,
  failed,
  written: done.reduce((s, x) => s + (x.write?.count || 0), 0),
  changed: done.reduce((s, x) => s + (x.review?.changed || 0), 0),
  escalated: done.filter((x) => x.review?.escalated).map((x) => x.batch),
  notes: done.map((x) => ({ batch: x.batch, writer: x.write?.notes, problems: x.review?.common_problems })),
}
