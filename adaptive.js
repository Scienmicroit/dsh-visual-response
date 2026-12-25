import { turnLanguages } from './locale/turn.js'
import * as en from './locale/teaching.en.js'
import {
  conceptRequest,
  detailedRequest,
  everydayTopic,
  newConcept,
  specificResult,
  userInput,
} from './scenes.js'
import { timed, sorts, sortNames } from './lessons.js'
import { predictionTarget } from './timeline.js'

// These rules only choose from fixed teaching suggestions. No question, card
// title, chosen option, answer key or other user string enters the reminder.
const strategies = {
  hints: '只给一个推进思路的问题或提示，沿用题设。不要直接揭晓答案、最终状态或完整解法。',
  beginner: '先用直观例子说明一个核心机制，再引入符号并说清每一步依据，避免预设已掌握术语。',
  transfer: '保留原题，对卡住的同一处换一种表示，先用反例定位误区，再用相邻两步对照说明。',
  check: '先核对用户自己的步骤，明确指出第一处不成立的位置和原因。若成立则简短确认，不重做整题。',
  concept: '先建立直观认识，说明各个构件的作用，解释关键依据与易错边界。',
  walk: '保留原题数据、符号和顺序，分步解释关键值如何变化、何时停止及结果检验。',
  compare: '采用同一比较基准，每次只改一个条件，结合读数对照变化量和不变量。',
  solve:
    '列出已知条件、所求及必要假设，解释方法选择和关键中间步骤，给出结论并代回检验。按需配图说明难点。',
  guide: '沿用用户给出的例子，围绕卡住的位置放慢节奏，拆成小步骤，解释每步从何而来。',

  brief: '只保留结论和一条必要依据，遵守用户的长度和格式要求。',
  retry:
    '先找出推理第一次偏离的条件，解释容易混淆的两种情况，再用一个小例子验证。未提供具体选项时不要猜用户选了什么。',
  rebuild:
    '换一种思路，从一个前提和最小例子讲起。逐步对照变化前后，每一步只解释一个原因，最后给一个可选的理解检查。',
  corrected: '本题已经改对。简短确认决定结果的条件，用一个相近的边界情况巩固，不重复整段基础讲解。',
  extend: '在已讲过的结论上深入一层，说明适用条件、推导或反例，避免重复入门定义。',
  example: '换一个小而具体的例子，代入数据，按顺序展示中间状态和结果。',
  reason: '聚焦追问的这一步，先列已知条件，再解释它怎样得到下一步。无需重讲整题。',
}
const strategiesUI = {
  hints: '启发提示',
  beginner: '入门引导',
  transfer: '原题换解',
  check: '核对思路',
  concept: '概念详解',
  walk: '原题分步',
  compare: '对比辨析',
  solve: '完整解题',
  guide: '原题拆解',

  brief: '精简结论',
  retry: '辨析错因',
  rebuild: '换例拆解',
  corrected: '巩固关键条件',
  extend: '深入拓展',
  example: '换例演示',
  reason: '解释这一步',
}
const topics = {
  ...sortNames,
  stack: '栈',
  queue: '队列',
  linked: '链表',
  graph: '图遍历',
  tree: '二叉树',
  pv: '信号量',
  schedule: '进程调度',
  paging: '页面置换',
  pipeline: '指令流水线',
  quiz: '选择题',
  trace: '步骤演示',
}
const focus = {
  pv: '核对操作后的信号量和等待队列。',
  schedule: '先列已到达且未完成的进程，再套用当前策略。',
  paging: '先查命中和空闲页框，再按策略选择淘汰页。',
  pipeline: '对照操作数可用的拍次与实际使用的拍次。',
  stack: '核对栈顶。',
  queue: '区分队首和队尾。',
  linked: '核对目标位置及前后指针。',
  tree: '区分访问根节点和访问子树的顺序。',
  graph: '说明访问标记和待访问节点的顺序。',
  insertion: '区分暂存的 key、元素后移和最终写回。',
}
// Look only for the current subject, never save the message or its excerpts.
// Explicit subject changes take precedence over a short follow-up like “为什么”.
const subjects = [
  ['uml', /类图|泛化|聚合关系|组合关系|继承关系/],
  ['usecase', /用例图|用例关系|包含与扩展/],
  ['er', /E-?R\s*图|实体联系|多对多|联系属性/i],
  ['dfd', /数据流图|\bDFD\b/i],
  ['ns', /盒图|N-?S\s*图|结构化程序图/i],
  ['banker', /银行家|安全序列|安全性算法|避免死锁|死锁避免/],
  ['pv', /信号量|互斥量|唤醒|阻塞|[PV]\s*操作/i],
  ['schedule', /进程调度|时间片|SRTF|HRRN/i],
  ['paging', /页面置换|缺页|页框|LRU|淘汰页/i],
  ['pipeline', /流水线|数据冒险|转发路径/],
  ['math', /导数|矩阵|极限|积分|微分|正弦|余弦|向量/],
]
const englishSubjects = [
  ['uml', /\b(?:uml|class diagrams?|composition|aggregation)\b/i],
  ['usecase', /\buse[ -]case diagrams?\b/i],
  ['er', /\b(?:er diagrams?|erd|entity[ -]relationship)\b/i],
  ['dfd', /\bdata[ -]flow diagrams?\b/i],
  ['ns', /\b(?:Nassi[ –-]Shneiderman|N-S diagrams?)\b/i],
  ['banker', /\b(?:banker|safe sequence|deadlock avoidance)\b/i],
  ['pv', /\b(?:semaphores?|mutex)\b/i],
  ['schedule', /\b(?:scheduling|time slice|fcfs|sjf)\b/i],
  ['paging', /\b(?:page (?:faults?|replacement)|page frames?)\b/i],
  ['pipeline', /\b(?:pipelines?|data hazard)\b/i],
  ['math', /\b(?:derivative|integral|limits?|matrix|vectors?|sine|cosine)\b/i],
  ['queue', /\b(?:queues?|enqueue|dequeue)\b/i],
  ['stack', /\bstacks?\b/i],
  ['linked', /\blinked lists?\b/i],
  ['tree', /\bbinary trees?\b/i],
  ['graph', /\b(?:BFS|DFS|graph traversal)\b/i],
  ...sorts.map((k) => [k, new RegExp('\\b' + k + '[ -]?sort(?:ing)?\\b', 'i')]),
]
const diagramFocus = {
  uml: '把连线两端的角色、线型和箭头方向对应起来。',
  usecase: '先区分参与者和系统边界，再对照用例之间的箭头方向。',
  er: '对照实体、联系和属性，按两端逐一读基数。',
  dfd: '沿着一条数据流读出来源、数据名和去向。区分数据与控制条件。',
  ns: '从外向内读嵌套块，用一组具体输入走过分支或循环。',
}
function subject(value) {
  return (
    subjects.find(([, pattern]) => pattern.test(value))?.[0] ||
    Object.keys(topics).find((key) => value.includes(topics[key])) ||
    englishSubjects.find(([, pattern]) => pattern.test(value))?.[0] ||
    everydayTopic(value)
  )
}
function question(value) {
  return value
    .slice(0, 1600)
    .split(/\n(?:以下是当前画面数据|Current view for reference only|>|\x60{3})/)[0]
    .trim()
}
function intent(q, sameTopic = false) {
  if (
    !q ||
    /\b(?:new topic|another question|start over|code only|no explanation|just the code)\b/i.test(q) ||
    /换个话题|另一个问题|新话题|不要参考|忽略之前|重新开始|只要代码|仅输出代码|(?:不用|不要|不需要)(?:讲解|解释)/.test(
      q,
    )
  )
    return ''
  if (
    /\b(?:just (?:a |one )?hint|hints? only|only (?:a )?hint|no (?:answer|solution)|(?:don['’]t|do not) (?:give|reveal|show) (?:me )?the (?:answer|solution))\b/i.test(
      q,
    )
  )
    return 'hints'
  if (/\b(?:quiz me|test me|give me (?:a |some )?(?:quiz|practice questions?))\b/i.test(q)) return ''
  if (/\b(?:check my|is my .+ (?:correct|right))\b/i.test(q)) return 'check'
  if (/只(?:要|给|需).{0,3}提示|(?:别|不要|不必).{0,6}(答案|解答|结果)|让我自己/.test(q)) return 'hints'
  if (
    /别展开|只要答案|只给结论|一句话|简短|简洁|简单说|精简|briefly|just the answer|in one sentence/i.test(
      q,
    )
  )
    return 'brief'
  if (/\b(?:beginner|from scratch|new to|first time)\b/i.test(q)) return 'beginner'
  if (
    /我已(?:经)?(?:懂|理解|掌握|熟悉|学过)|跳过基础|不用再讲基础|\b(?:I already (?:know|understand)|skip the basics|assume I know)\b/i.test(
      q,
    )
  )
    return 'extend'
  if (/\b(?:walk me through|each (?:step|pass)|step by step)\b/i.test(q)) return 'walk'
  if (/\b(?:solve|calculate|prove)\b/i.test(q)) return 'solve'
  if (/\b(?:still (?:lost|unclear)|don['’]t understand|too fast|slow down)\b/i.test(q)) return 'confused'
  if (/\b(?:why|continue|this step|how come)[?!. ]*$/i.test(q)) return 'reason'
  if (/考考我|给我.{0,4}(练习|自测|测验)|只出题/.test(q)) return ''
  if (
    /我的.{0,6}(思路|做法|理解|答案|解法).{0,10}(对吗|对不对|正确|哪里|问题)|帮我(检查|核对)|这样.{0,6}对吗/.test(
      q,
    )
  )
    return 'check'
  if (/从简到难|由浅入深|循序渐进|从易到难|由易到难/.test(q)) return 'concept'
  if (/零基础|初学|新手|小白|刚接触|第一次学|入门|从零开始|容易一点|简单的例子/.test(q))
    return 'beginner'
  if (/进阶|我已(?:经)?会|已掌握|复杂(?:的)?例|难一点|更难|综合应用/.test(q)) return 'extend'
  if (/一步步|一步一步|(?:分步|逐步)(展示|推导|演示|讲解|解释)|每一步|step.by.step/i.test(q))
    return 'walk'
  if (
    /分不清|混淆|怎么区分|如何区分|(?:对比|比较).{1,32}(与|和|跟)|各变了什么|区别|异同|分别有什么|difference between|compare .+ (and|with) /i.test(
      q,
    )
  )
    return 'compare'
  if (/解这道题|解答.{0,6}题|解题过程|解题思路|怎么(解|做|求)|请(计算|求解)|求证|解下列/.test(q))
    return 'solve'
  if (
    /详解|详细(地)?(讲|解|说|分析|介绍)|系统(地)?(讲|学|介绍)|从零(开始)?(讲|学)|零基础|讲透|直观理解|explain .+ in detail/i.test(
      q,
    )
  )
    return 'concept'
  if (/(?:别|不要)换.{0,4}(例|题|数据)/.test(q)) return 'guide'
  if (
    /没(听|看|弄|搞|学)?(懂|明白)|不(太|是很)?(理解|明白|懂)|跟不上|太快了|看不明白|听不明白|简单点|简单一点|讲慢|从头讲|看不懂|并没有懂|还是不会|通俗|不明白|don't understand|confused/i.test(
      q,
    )
  )
    return 'confused'
  if (
    /哪里错|错在哪|做错|算错|我.{0,8}错了|没做对|为什么.{0,10}不对|错因|我答错|选错|wrong answer/i.test(
      q,
    )
  )
    return 'mistake'
  if (
    /深入|严格推导|讲详细|更详细|展开讲|推导一下|证明一下|进阶|难一点|更难|详细推导|go deeper/i.test(q)
  )
    return 'extend'
  if (specificResult(q) && !detailedRequest(q)) return 'solve'
  if (conceptRequest(q)) return 'concept'
  if (/举.{0,4}例|再来个例子|换.{0,4}(例|说法)|具体例子|\bexample\b(?!\.)/i.test(q)) return 'example'
  if (
    /这一步|上一步|为何如此|那这里|能再说|第\s*\d+\s*步|刚才|刚刚|上一题|上面那|接着讲|再讲|再解释|这道题|这题|再来一题|下一题|当前图|这张图|^继续[？。！! ]*$|^为什么[？?。 ]*$|这(里|个|是)为什么|为什么(这|还|要|会这样)|^那为什么|how come|this step/i.test(
      q,
    )
  )
    return 'reason'
  return sameTopic && /为什么|为何|怎么(算|得|推)/.test(q) ? 'reason' : ''
}

function suggest(state, query, image) {
  const current = subject(query) || (image ? 'material' : undefined)
  if (
    !current &&
    (newConcept(query) ||
      (specificResult(query) && !/这|刚才|上面|前面|\b(?:this|that|these|those|it)\b/i.test(query)))
  ) {
    state.subject = undefined
    state.answers = []
    state.confused = 0
    state.given = false
  }
  if (current && current !== state.subject) {
    state.confused = 0
    if (state.subject || state.answers.at(-1)?.kind !== 'quiz') state.answers = []
  }
  const cue = intent(query, current && current === state.subject)
  if (!cue || (current && current !== state.subject)) state.given = false
  if (
    image ||
    /\[[^\]\n]{1,180}\]|[=＝]\s*[-+\d\w]|给定|已知|题目如下|原题|题干|就用|沿用|不要换|这个例子|这组数据/.test(
      query,
    )
  )
    state.given = true
  state.subject = current || state.subject
  if (!cue) {
    state.subject = current
    // Do not carry an old difficulty into a new topic.
    state.answers = []
    state.confused = 0
    return ''
  }
  const last = state.answers.at(-1)
  const earlier = state.answers.at(-2)
  const repeated = state.confused > 0
  state.confused = ['confused', 'mistake'].includes(cue) ? state.confused + 1 : 0
  if (
    [
      'brief',
      'extend',
      'example',
      'concept',
      'walk',
      'compare',
      'solve',
      'guide',
      'hints',
      'beginner',
      'check',
    ].includes(cue)
  )
    return cue
  if (cue === 'confused' && state.given) return repeated ? 'transfer' : 'guide'
  if (cue === 'confused') return repeated || last?.correct === false ? 'rebuild' : 'example'
  if (cue === 'mistake') return repeated ? 'rebuild' : 'retry'
  if (!last) return 'reason'
  if (!last.correct) return earlier?.correct === false ? 'rebuild' : 'retry'
  if (last.recovered) return 'corrected'
  if (earlier?.correct && !earlier.recovered && earlier.key !== last.key) return 'extend'
  return 'reason'
}

// Adapt the next example without recording the exercise or its answer.
function progression(strategy, state, q, detail) {
  const select = (zh, en) => (state.english ? en : zh)
  if (
    !['concept', 'beginner', 'extend', 'example', 'walk'].includes(strategy) ||
    detail === 'brief' ||
    /\b(?:no|without|skip) (?:more )?examples?\b/i.test(q) ||
    /(?:不必|别|不要|不需要|不用|无需).{0,5}(?:举例|例子|示例|实例)|只(?:需|讲|看|解释|要)|仅(?:需|讲|解释)/.test(
      q,
    )
  )
    return ''
  if (state.given && strategy !== 'example')
    return select(
      '保留给定材料和数据，先单独读懂一个局部，再放回原题串联，勿另换综合题。',
      'Keep the given material. Explain one part before reconnecting it to the whole.',
    )
  if (strategy === 'extend')
    return select(
      '沿用已掌握的例子，增加一个边界或约束，比较结果为什么变化。',
      'Vary one constraint of the familiar example and explain the difference.',
    )
  if (strategy === 'beginner' || strategy === 'example')
    return select(
      '先选能手算的最小例子，只演示一个新规则，明确起点和结果。',
      'Use a minimal hand-worked example with one new rule and clear endpoints.',
    )
  const next = detail === 'detailed' || detailedRequest(q) || /进阶|综合/.test(q)
  if (!next)
    return select(
      '只展开当前难点，按需用一个例子。',
      'Focus on the current difficulty with at most one example.',
    )
  return (
    select(
      '首例用少量数据讲清一个规则，首个完整实例只组合必要构件，逐步只增加一个难点。',
      'Start small and add one idea at a time. ',
    ) +
    (state.subject === 'ns'
      ? select(
          '可从一次判断过渡到短循环内的判断，避免同时叠加校验、多路分支和子程序。',
          'Move from one condition to a condition in a loop. ',
        )
      : '') +
    select(
      '需要进阶变体时，沿用相同输入说明新增条件的影响。',
      'For an advanced variant reuse the inputs and explain what changes.',
    )
  )
}

// Use the host's live binding instead of a client-supplied mode or the
// creation header. A blank session can change presets before its first turn.
export function isLearningSession(ctx, id, agent) {
  return currentPreset(ctx, id, agent) === 'visual-learning'
}
export function currentPreset(ctx, id, agent) {
  const presets = ctx.get?.('agentPresets')
  if (!presets) return false
  const session = agent?.session ?? ctx.get?.('sessions')?.get?.(id)
  if (!session || session.id !== id) return false
  const preset =
    (agent?.ctx && presets.composedPreset?.(agent.ctx)) ?? presets.presetForSession?.(session)
  return preset
}

export function createAdaptive(prefs, now = Date.now, acceptRequest = () => false) {
  const sessions = new Map()
  const ttl = 30 * 60 * 1000
  function prune() {
    for (const [key, item] of sessions) if (item.updated <= now() - ttl) sessions.delete(key)
  }
  function valid(id) {
    return typeof id === 'string' && id.trim() && id.length <= 512
  }
  function allowed(id) {
    if (!valid(id)) return false
    if (!prefs.learningEnabled(id) || prefs.get(id).mode === 'off') {
      sessions.delete(id)
      return false
    }
    return true
  }
  function touch(id) {
    prune()
    const state = sessions.get(id) || { answers: [], confused: 0 }
    sessions.delete(id)
    sessions.set(id, state)
    state.updated = now()
    if (sessions.size > 128) sessions.delete(sessions.keys().next().value)
    return state
  }
  function grade(id, { kind, card, frame, correct }) {
    if (
      ![...timed, 'quiz'].includes(kind) ||
      typeof card !== 'string' ||
      !/^[a-z0-9]{1,7}-[a-z0-9]{1,7}$/.test(card) ||
      !Number.isInteger(frame) ||
      frame < 0 ||
      frame >= 3600 ||
      typeof correct !== 'boolean'
    )
      throw Error('Invalid grade')
    if (!allowed(id)) return
    const state = touch(id)
    let answers = state.answers
    if (answers.at(-1)?.kind !== kind) {
      answers = state.answers = []
      state.confused = 0
    }
    if (kind !== 'quiz') state.subject = kind
    const key = card + ':' + frame
    const previous = answers.findLast((item) => item.key === key)
    if (correct && previous?.correct && previous === answers.at(-1)) return
    answers.push({
      kind,
      key,
      frame,
      correct,
      recovered: correct && !!previous && (!previous.correct || previous.recovered),
    })
    if (answers.length > 8) answers.shift()
  }
  function prepare(id, query, image = false) {
    if (!allowed(id)) return
    prune()
    query = question(query)
    if (!image && !sessions.has(id) && !intent(query) && !subject(query)) return
    const state = touch(id)
    state.english = turnLanguages(query, state).english
    const strategy = suggest(state, query, image)
    const last = state.answers.at(-1)
    const detailLevel = prefs.get(id).detail
    const focused = strategy === 'solve' && detailLevel !== 'detailed' && !detailedRequest(query)
    state.strategy = strategy
    if (state.english) {
      const notes = [
        'Adaptive explanation. Follow the current request first.',
        focused
          ? 'Give each requested result with its essential steps. Skip background and extra examples.'
          : en.strategies[strategy],
      ]
      if (!['brief', 'hints', 'check'].includes(strategy)) notes.push(en.diagrams[state.subject])
      if (['walk', 'guide', 'transfer'].includes(strategy)) notes.push(en.focus[state.subject])
      if (last && ['retry', 'rebuild', 'corrected'].includes(strategy)) {
        const target = last.kind === 'quiz' ? '' : predictionTarget(last.kind, last.frame, (_, en) => en)
        notes.push(
          'Recent practice on ' + last.kind + ' ' + target + '.',
          en.focus[last.kind] ||
            (sorts.includes(last.kind) ? 'Distinguish comparisons from writes.' : ''),
        )
      }
      notes.push(
        progression(strategy, state, query, detailLevel),
        'Do not repeat this guidance or judge the learner.',
      )
      state.hint = strategy ? notes.filter(Boolean).join(' ') : ''
      return
    }
    let detail = ['brief', 'hints', 'check'].includes(strategy) ? '' : diagramFocus[state.subject] || ''
    if (['walk', 'guide', 'transfer'].includes(strategy)) detail += focus[state.subject] || ''
    if (last && ['retry', 'rebuild', 'corrected'].includes(strategy)) {
      const subject = topics[last.kind]
      const step = last.kind === 'quiz' ? '' : predictionTarget(last.kind, last.frame) + '的预测'
      const tip = focus[last.kind] || (sorts.includes(last.kind) ? '区分比较与实际写入。' : '')
      detail += '最近练习为' + subject + step + '。' + tip
    }
    state.hint = strategy
      ? '本轮自适应讲解（' +
        strategiesUI[strategy] +
        '）。本轮要求优先。' +
        detail +
        (focused ? '逐项给出所求和必要步骤，不铺陈背景或另举例。' : strategies[strategy]) +
        progression(strategy, state, query, detailLevel) +
        '不复述建议，不评价能力。'
      : ''
  }
  function hint(id) {
    prune()
    if (!allowed(id)) return ''
    const suggestion = sessions.get(id)?.hint
    if (!suggestion) return ''
    return (
      suggestion +
      (prefs.get(id).detail === 'brief'
        ? sessions.get(id).english
          ? ' Keep it brief.'
          : '保持简洁，仅点明关键一步。'
        : '')
    )
  }
  function status(id) {
    prune()
    const enabled = prefs.learningEnabled(id)
    const active = allowed(id)
    const state = sessions.get(id)
    const last = state?.answers.at(-1)
    return {
      enabled,
      active,
      last: last ? (last.recovered ? '已改对' : last.correct ? '答对' : '待巩固') : '',
      strategy: strategiesUI[state?.strategy] || '',
    }
  }
  async function request(req) {
    try {
      let id, data
      if (req.method === 'GET') id = new URL(req.url).searchParams.get('session')
      else {
        if (
          req.method !== 'POST' ||
          req.headers.get('content-type')?.split(';')[0] !== 'application/json' ||
          req.headers.get('x-dsh-visual') !== 'learning'
        )
          return new Response(null, { status: 403 })
        const raw = await req.text()
        if (raw.length > 2048) return new Response(null, { status: 413 })
        data = JSON.parse(raw)
        id = data.session
      }
      if (!valid(id)) throw Error()
      if (!acceptRequest(id)) return new Response(null, { status: 403 })
      if (data) {
        if (data.action === 'grade') {
          if (
            Object.keys(data).some(
              (k) => !['session', 'action', 'card', 'kind', 'correct', 'frame'].includes(k),
            )
          )
            throw Error()
          grade(id, data)
          return new Response(null, { status: 204 })
        }
        if (!['clear', 'enable', 'disable'].includes(data.action)) throw Error()
        if (data.action !== 'clear') await prefs.setLearning(id, data.action === 'enable')
        sessions.delete(id)
      }
      return Response.json(status(id), { headers: { 'cache-control': 'no-store' } })
    } catch {
      return new Response('Learning unavailable', { status: 400 })
    }
  }
  function clear(id) {
    if (id !== null) sessions.delete(id)
    else for (const key of sessions.keys()) if (prefs.get(key).mode === 'off') sessions.delete(key)
  }
  return { request, hint, prepare, clear }
}

export function registerAdaptive(
  ctx,
  tool,
  learning,
  active = (scope) => ctx.tools.get(tool.name, scope) === tool,
) {
  if (!ctx.on || !ctx.systemPrompt.context) return
  // DSH assembles static instructions before the inbox is consumed, then
  // refreshes dynamic context immediately before the provider request.
  ctx.on('agent/pre-step', async ({ agent, messages, step }, next) => {
    const decision = await next()
    if (decision.kind === 'reject') return decision
    try {
      if (!isLearningSession(ctx, agent.session.id, agent) || !active(agent)) return decision
      const message = messages.findLast((m) => m.source?.kind === 'user')
      if (message || step === 1) {
        const { text, image } = userInput(message?.content)
        learning.prepare(agent.session.id, text, image)
      }
    } catch {
      /* A teaching suggestion must never interrupt a turn. */
    }
    return decision
  })
  ctx.systemPrompt.context({
    name: 'dsh-visual-response.adaptive',
    order: ctx.systemPrompt.getSectionOrder(tool.guidance.order),
    interpolate: false,
    text: ({ scope, session }) => {
      try {
        const id = session?.id ?? scope?.session?.id
        if (!id || !isLearningSession(ctx, id, scope) || !active(scope)) return ''
        return learning.hint(id)
      } catch {
        return ''
      }
    },
  })
}
