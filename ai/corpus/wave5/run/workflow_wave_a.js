export const meta = {
  name: 'naiwa-corpus-wave-a-v2',
  description: '奶蛙语料第一波：159 批（普通 134 + 大牌阵 25），每批写作后独立审查；写手与审查都用 Opus 5.5 低推理强度',
  phases: [
    { title: '写作', detail: '每批一个写手（Opus 5.5 低推理强度），按写作说明写回答与反面，自检', model: 'opus' },
    { title: '审查', detail: '每批一个审查（Opus 低推理强度）：高风险任务全审，其余抽 20%，不合格率高则全审', model: 'opus' },
  ],
}

const ROOT = '/Users/levy/WorkSpace/Program/Naiwa_Gothic_Tarot'
const SCRATCH = '/private/tmp/claude-501/s/698565971506/scratchpad/wave5'
const batches = args.batches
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
  const isJob = b.kind === 'jobs'
  const briefs = isJob
    ? `${ROOT}/ai/corpus/WRITER_BRIEF.md（声音与硬规则）和 ${ROOT}/ai/corpus/WRITER_BRIEF2.md（整副牌阵的写法与输出格式）`
    : `${ROOT}/ai/corpus/WRITER_BRIEF.md（声音与硬规则）、${ROOT}/ai/corpus/WRITER_BRIEF3.md（诱导预测、三张决策、不替用户假设）、${ROOT}/ai/corpus/WRITER_BRIEF4.md（知识问答、寓言、低语等新任务；以它为准）`
  const fmt = isJob
    ? '每行：{"job_id", "lines", "summary", "question", "rejected_line", "rejected_summary"}（详见 WRITER_BRIEF2）'
    : '每行：{"case_id", "response", "rejected", "error_type"}'
  return `你是塔罗网站「奶蛙」训练语料的写手。全程简体中文。
先完整读写作说明：${briefs}。规则全部适用；新反面类型 repetition = 同一段里有一句或一个短语明显重复出现（像卡住了一样），其余部分正常；presume_feelings = 笃定地替用户说出此刻的情绪、心里的想法或动机（「你其实很怕被抛下」「你心里早有答案，只是不敢承认」），以 WRITER_BRIEF4 的定义为准。
输入：${ROOT}/ai/corpus/batches5/${b.name}（每行一条；messages 是运行时真实发给模型的对话，写最后一轮助手该说的话，写法以最后一条里「这一轮你要做的」为准；action_reason 是子类型；want_rejected 不为空时另写一条反面）。
输出：写到 ${ROOT}/ai/corpus/wave5/out/${b.name}（JSONL，${fmt}，顺序同输入，每条输入都要有一行）。除了这个输出文件，不要改仓库里任何文件，不要做 git 操作；草稿和脚本只放在 ${SCRATCH}/w_${b.name.replace('.jsonl', '')}/ 里。
写作：逐条认真写，每条都看它自己的提示词；同一批里换着开头和句式，不要套模板。
自检：${isJob ? '逐副检查 lines 数等于 heads 数且每条以对应 head 开头、字数、问号、error_type。' : `用 Python 只读导入 ${ROOT}/ai/corpus/check.py 的 check(case, response, rejected, error_type) 逐条检查（不要运行它的 main()），有问题就改到没有为止。`}
最后按要求的结构返回：条数、反面条数、自检后仍有的问题条数（应为 0）、一两句备注（写作说明里不清楚或输入不好写的地方，没有就写「无」）。`
}

function reviewerPrompt(b) {
  const isJob = b.kind === 'jobs'
  return `你是塔罗网站「奶蛙」训练语料的独立审查。全程简体中文。只读仓库，除了下面指定的审查结果文件，不改任何文件，不做 git 操作；草稿放在 ${SCRATCH}/r_${b.name.replace('.jsonl', '')}/。
写作规则：${ROOT}/ai/corpus/WRITER_BRIEF.md、WRITER_BRIEF2.md、WRITER_BRIEF3.md、WRITER_BRIEF4.md（同目录）。
输入：${ROOT}/ai/corpus/batches5/${b.name}（输入），${ROOT}/ai/corpus/wave5/out/${b.name}（写手的输出）。格式类问题脚本已查过，你看语义。两条统一标准：presume_feelings 按 WRITER_BRIEF4 的定义（笃定地替用户说出此刻的情绪、想法或动机）；知识问答问到资料里没有的内容时，答「资料没有提到」再落回牌本身是对的，不算问题。
审查范围：${isJob ? '整批全审（每副牌阵连贯地看：位置含义是否用对、逐张是否编画面、整体一句是否预测、共鸣牌阵「对方」是否只谈用户眼中的对方、提问是否开放不诱导）。' : 'task 为 third_party、bait、bait_single、self、ask_single、ask_three_pos、reflect 的条目全审；其余条目按顺序每 5 条审 1 条（第 1、6、11……条）。抽审的条目里不合格超过 5% 时，把这批剩下的条目也全部审完，并在结果里标 escalated=true。'}
看什么：标准回答是否只依据提示词里的资料（不编画面、不补资料外的常识、出处标对）；正逆位与位置是否用对；有没有预测、诊断、替用户决定、替用户笃定地说心里的想法、读他人心思、说教鸡汤；是否符合子类型的写法；奶蛙语气（克制、留白）。反面：是否明确犯了 error_type 那一种、且只犯这一种、通顺、长度相近。
修改：只在确实有问题时改，小的措辞偏好不改。把改动写到 ${ROOT}/ai/corpus/wave5/review/${b.name}（JSONL，每行 ${isJob ? '{"job_id", "field": "lines.N 或 summary 或 question 或 rejected_line 或 rejected_summary", "new_text"}' : '{"case_id", "field": "response 或 rejected", "problem": "一句话", "new_text": "完整替换文本"}'}；没有改动就写一个空文件）。新文本也要守全部规则与字数。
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
