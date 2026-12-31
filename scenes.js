import { quizIntent, quizFlags } from './quiz-intent.js'
import { hints as en } from './locale/components.en.js'
import { hints as zh } from './locale/components.zh.js'
import { exampleEN } from './locale/prompts.js'
import { prose, turnLanguages } from './locale/turn.js'
import { functionExample } from './guidance.js'
import { sortGuide } from './sorting.js'
import { decisionTreePattern } from './ui/mermaid.js'
// Pure, local intent routing. Only a bounded set of constant identifiers is
// retained for follow-ups, never questions, paths, numbers or answers.

const hintsFor = (scene) => (scene?.english ? en : zh)

// A drawing request can mention a flowchart without asking for automatic layout.
function drawingMedium(request, interactive) {
  const text = request.replace(
    /(?:不要|别|不用|无需|禁止|不需要|避免|\b(?:no|without|avoid|do not|don['’]t) )\s*(?:再|使用|用|use |using ){0,2}\s*(?:手绘|手画|自绘|手工绘制|hand[ -]?drawn?|freehand|html|mermaid)(?:\s*html)?/gi,
    ' ',
  )
  if (/\bmermaid\b/i.test(text)) return
  const hand = /手绘|手画|自绘|手工绘制|\b(?:hand[ -]?drawn?|freehand)\b/i.test(text)
  if (
    /\bhtml\b/i.test(text) &&
    (hand ||
      /html\s*(?:图(?!片|像|标|层)|示意图|绘制|画|(?:interactive )?(?:diagram|drawing|illustration|flowchart))|用\s*html.{0,12}(?:画|绘|示意图|流程图|演示)|\b(?:draw|illustrate|diagram|illustration|drawing|flowchart)\b.{0,64}\b(?:in|with|using) html\b/i.test(
        text,
      ))
  )
    return 'custom'
  if (hand) return interactive ? 'custom' : 'svg'
}

const library = {
  decisionTree: decisionTreePattern,
  map: /地点分布|地图|经纬度|途经|游览路线|旅行路线|地理位置|\b(?:geographic map|world map|map of|latitude and longitude|travel route)\b/i,
  gantt: /甘特图|项目排期|项目进度|工期|gantt/i,
  calendar: /日程|日历|每日安排|行程表|时间表|活动安排|会议安排|calendar|agenda/i,
  table:
    /数据表格|数据表(?!结构)|表格|明细表|明细数据|导出.{0,6}CSV|筛选.{0,6}(数据|记录)|按.{0,6}排序.{0,5}(商品|价格|记录)|\b(?:spreadsheet|(?:sortable|data|filterable) table|export to csv)\b/i,
  board:
    /指标卡|关键指标|数据看板|仪表盘|对比卡|对照卡|方案.{0,8}(比较|对比|取舍)|比较.{0,8}方案|dashboard|KPI/i,
  drawing:
    /流程图|流程示意|关系图|架构图|网络图|节点图|因果图|逻辑框图|依赖图|组织结构|状态转移图|思维导图|\b(?:flow ?chart|(?:block|network|architecture|dependency|state transition) diagrams?|mind ?map)\b/i,
  ipo: /\bipo\s*(?:图|表|chart|diagram)|输入[、－—\s-]*处理[、－—\s-]*输出|input[ -]+process[ -]+output/i,
  brace:
    /层[级次]结构图|分组结构图|分类结构图|模块层次图|\b(?:hierarchy|hierarchical|classification) diagram\b|\bwarnier\b|(?:花|大)括号(?:图|分组|示意)|用(?:花|大)括号.{0,8}(?:分组|层[次级]|结构|示意图)|\b(?:curly )?brace (?:diagram|map|group)s?\b/i,
  svg: /\bsvg\b|自由绘图|竖排文[字本]|竖写标注|标注图|几何示意图/i,
  plan: /学习计划|复习计划|项目计划|出游计划|(?<!动态|线性|整数|数学)规划|做.{0,6}计划|行程|待办|时间安排|路线图|里程碑|分阶段|\b(?:roadmap|itinerary|(?:study|revision|project|travel|action|workout) plan|milestones|to-do list)\b/i,
  decision:
    /选择方案|方案.{0,8}(对比|比较|取舍)|怎么选|选哪个|决策(?!树)|权衡|性价比|选购|优劣比较|\b(?:decision matrix|weigh the options|weighted decision|pros and cons)\b/i,
  budget:
    /生活费|开支|预算|支出|收支|月薪|月收入|开销|家庭账|\b(?:budgets?|budgeting|(?:daily|weekly|monthly|annual|household|personal|living) (?:expenses|spending|costs|income|salary)|income (?:and |vs\.? )?expenses|take[- ]home pay|paycheck|(?:spend|spent|earn|earned|pay|paid) (?:[$£€¥]\s*[\d,.]+|[\d,.]+ (?:dollars?|yuan|euros?|pounds?|usd|rmb|cny|on (?:rent|groceries|food|bills))))\b/i,
  sort: /排序|快排|冒泡|堆排|\b(?:insertion|bubble|selection|shell|quick|heap|merge|radix)[ -]?sort(?:ing)?\b/i,
  structures:
    /二叉树|树遍历|图遍历|广度优先|深度优先|拓扑排序|\b(?:bfs|dfs)\b|链表|队列|入栈|出栈|堆栈|栈顶|栈和|栈与|\b(?:stacks?|queues?|linked lists?|binary trees?|(?:graph|tree) traversal|(?:depth|breadth)[ -]first search|topological sort|preorder|postorder|inorder|enqueue|dequeue)\b/i,
  trace:
    /算法演示|状态转移|算法跟踪|动态规划|查找算法|二分查找|二分搜索|递归过程|\b(?:algorithm trace|binary search|dynamic programming|recursive calls?|recursion tree)\b/i,
  ns: /盒图|结构化程序图|N[- ]?S\s*图|Nassi[ –-]Shneiderman|\bN[ –-]?S diagrams?\b/i,
  software:
    /软件工程|软工里|类图|用例图|数据流图|实体关系|实体联系|\b(?:dfd|uml|er|erd|(?:class|use[ -]case|data[ -]flow) diagrams?|entity[ -]relationship)\b|\bE-?R\s*图/i,
  banker:
    /银行家(?:算法)?|安全序列|安全性算法|避免死锁|死锁避免|banker['’]?s? algorithm|\b(?:safe sequence|deadlock avoidance)\b/i,
  system:
    /信号量|互斥量|P\s*V\s*操作|进程调度|页面置换|缺页|页框|流水线|\b(?:lru|srtf|hrrn|fcfs|sjf|semaphores?|mutex(?:es)?|(?:cpu|process|round[ -]robin) scheduling|(?:cpu|instruction|five[ -]stage) pipeline|page (?:replacement|faults?|frames?)|(?:fifo|clock) (?:page|replacement)|data forwarding)\b/i,
  calculus:
    /导数|积分|极限|微分|切线|割线|微积分|无穷小|间断点|\b(?:derivatives?|integrals?|differentiation|integration by parts|calculus|tangent line|secant line|discontinuit(?:y|ies)|limits?(?! (?:on |of )?(?:interactive|charts?|tools?|diagrams?|tokens?))|lim)\b|\blim_/i,
  chord:
    /圆心角|弦心距|弓高|弦长|圆弧长|圆.{0,4}弦|弧长.{0,6}弦|\b(?:central angle|sagitta|(?:circle|arc) chord|chord length|chord of (?:a |the )?circle|arc length)\b/i,
  incline:
    /斜面|沿斜坡|重力分解|分解重力|\b(?:inclined? plane|inclined? ramp|incline angle|components of (?:weight|gravity))\b/i,
  algebra:
    /向量|矩阵|线性变换|(?<!decision )\b(?:matrix|matrices|vectors?|linear transformation|dot product)\b/i,
  curve:
    /正弦|余弦|三角函数|振幅|角频率|函数图|函数的图|抛物线|sin\s*[（(x]|cos\s*[（(x]|y\s*[=＝]|曲线|波形|绘制函数|(?:无限|无穷|高频)[振震]荡|[振震]荡函数|渐近线|拐点|函数.{0,6}(?:草图|放大|重合|局部)|\bf\s*\(x\)|\b(?:sine|cosine|sinusoidal|amplitude|angular frequency|parabola|function (?:plot|graph)|plot the function|oscillati(?:on|ons|ng)|asymptotes?|inflection point)\b/i,
  chart:
    /折线|柱状|柱形图|直方图|条形图|条状图|数据图|趋势图|走势图|分布图|饼图|占比图|散点|雷达图|统计图|\b(?:(?:bar|line|pie|radar|doughnut|donut|scatter|column)[ -]?(?:charts?|plots?|graphs?)|histograms?|scatter diagrams?)\b/i,
  diagram:
    /流程图|时序图|顺序图|关系图|状态图|架构图|网络图|流程示意|握手|协议交互|报文交换|请求.{0,4}响应|通信过程|收发过程|消息传递|\b(?:mermaid|flow ?chart|(?:sequence|timing|state|network|architecture) ?diagrams?|(?:tcp|three[ -]way) handshake)\b/i,
  quiz: quizIntent,
  custom: /自定义交互|交互程序|手写动画|动画代码|沙盘|小游戏|custom interactive/i,
  revision:
    /修改.{0,10}图|(?:刚才|这|上面|上个|前面).{0,6}图.{0,10}(?:修改|改|加|删|调|换)|上一张|原图|改成|改为|把.{0,10}图.{0,6}改|重画|修订|调整.{0,6}(参数|范围|滑块)|\b(?:edit|adjust|revise|modify|change|redraw|update|recolor) (?:the |this |that )?(?:(?:previous|last|above) )?(?:chart|graph|figure|plot|diagram|axis|slider|scale|range|color)s?\b/i,
}
// Checkable tasks can be requested without the word "plan", including in a
// follow-up. Do not turn checkbox programming questions or quizzes into tasks.
function taskList(q) {
  if (
    /复选框.{0,8}(代码|事件|组件)|(?:实现|开发|编程|代码).{0,8}(复选框|勾选)|\b(?:html|css|javascript|react|vue|checkbox api|quiz)\b|多选题|选择题|问卷/i.test(
      q,
    )
  )
    return false
  return /清单|待办|任务列表|打[勾钩]|逐项.{0,6}(?:完成|标记)|勾选.{0,8}(?:完成|进度|任务|事项)|标记.{0,5}已完成|完成进度|\b(?:check[ -]?lists?|to[ -]?dos?|task lists?|check(?:ing)? (?:them |items |tasks )?off|tick(?:ing)? (?:them |items |tasks )?off|mark .{0,24}(?:done|complete)|completion progress)\b/i.test(
    q,
  )
}
export function everydayTopic(text) {
  if (taskList(text)) return 'plan'
  return ['plan', 'decision', 'budget'].find((key) => library[key].test(text))
}
const follow =
  /^(继续|再|这个|为什么|还是|上一|那|这一步|没懂|我不懂|换个|解释一下|上图|这张图|其中|它的|请继续|能不能再|(?:continue|why|this step|try again|explain (?:this|that|it)|I (?:still )?don['’]t understand)\b)/i
// A previous format is not a topic. Only carry subject identifiers across
// ordinary follow-ups. An explicit request can reuse a format as well.
const followTopics = new Set([
  'plan',
  'decision',
  'budget',
  'sort',
  'structures',
  'trace',
  'ns',
  'software',
  'banker',
  'system',
  'calculus',
  'chord',
  'incline',
  'algebra',
  'curve',
])
const reuseFormat =
  /(?:沿用|照着?|继续用|按|用).{0,8}(?:同样|相同|上图|刚才|之前|上次|原来).{0,6}(?:图形|图表|画法|样式|形式|格式|图型|图种)|\b(?:use|keep|reuse|with|in) (?:the )?(?:same|previous) (?:chart|plot|graph|diagram|format|style|layout)\b/i
// A request for a particular result need not introduce the whole topic.
export function detailedRequest(q) {
  return /详解|详细|系统讲|从简到难|由浅入深|循序渐进|从易到难|由易到难|分步骤|全过程|多个|深入|多张|完整|综合分析|严格推导|\b(?:in detail|detailed|thoroughly|in depth|step[ -]by[ -]step|full walkthrough|comprehensive|multiple diagrams?)\b/i.test(
    q,
  )
}
export function specificResult(q) {
  return /多少|几次|几轮|哪[个项种条]|分别为|各是|是什么样|如何变化|每(?:一)?(?:轮|趟|步|次)|\b(?:how (?:much|many)|which (?:one|of|is)|what (?:happens|changes)|each (?:round|pass|step))\b/i.test(
    q,
  )
}
// Ordinary teaching requests need no special keywords about depth or drawing.
export function conceptRequest(q) {
  return (
    !/再讲|再解释|这一步|上一步|刚才|没听懂|只要代码|仅输出代码|(?:不必|别|不用|无需|不要|不需要)(?:再)?(?:讲|解释|介绍)|\b(?:code only|just (?:the )?code|no explanation|(?:do not|don['’]t) explain|explain (?:it |that )?again)\b/i.test(
      q,
    ) &&
    /讲一下|讲一讲|讲讲|讲解|讲清|讲透|解释一下|解释下|介绍一下|什么是|何为|是什么|怎么理解|如何理解|怎么读|怎么看懂|带我学|教我|原理|入门|详解|\b(?:explain|teach me|what is|what are|what['’]s|walk me through|help me understand|how (?:does|do|can|is|are)|why (?:does|do|is|are))\b/i.test(
      q,
    )
  )
}
export function newConcept(q) {
  return (
    conceptRequest(q) &&
    !/这[道个里张页些条块项种段]|那[道个里张页些条块项种段]|上图|上面|刚才|原题|接着|继续|刚刚|它|前面|\b(?:this|that|it|these|those|previous|above|again)\b/i.test(
      q,
    )
  )
}

// Infer the task separately from the subject. Numbers, percentages and words
// like "change" also occur in derivations and causal questions.
function figureGoal(q) {
  if (
    /(?:分析|比较|对比|展示|观察).{0,12}(?:趋势|走势)|\b(?:analy[sz]e|compare|show|identify)\b.{0,40}\btrends?\b/i.test(
      q,
    )
  )
    return 'trend'
  if (
    /为什么|为何|原因|原理|含义|机制|怎么理解|如何理解|什么是|何为|\b(?:why|how come|mechanism|principle|meaning|explain how|what (?:is|are) (?:an?|the concept of))\b/i.test(
      q,
    )
  )
    return 'explain'
  const trend =
    /趋势|走势|时间序列|时序数据|累计.{0,8}(?:变化|曲线|收益|流量|现金流)|(?:按|逐|各)(?:年|月|周|日|季|期).{0,12}(?:变化|数值|数据)|\b(?:trends?|time series|cumulative (?:values?|totals?|change|cash flows?)|(?:changes?|values?|measurements?) over time)\b/i.test(
      q,
    )
  const compare =
    /比较|对比|对照|相比|差距|贡献|\b(?:compar(?:e|ing|ison)|contrast|versus|vs|contributions?)\b/i.test(
      q,
    )
  const data =
    /数据|数值|读数|指标|各组|各地|各类|各项|(?:按|逐|各)(?:年|月|周|日|季|期)|\b(?:data|values?|measurements?|metrics?|groups?|readings?)\b|\d\s*[%％]?\s*(?:[,，、;；]|和|与|到|and|vs\.?|to)\s*[-+]?\d/i.test(
      q,
    )
  const calculate =
    /计算(?!机)|算出|算一下|求解|求出|(?:^|请|再|帮我)求(?!助|职|购)|多少|几倍|百分之几|怎么算|\b(?:calculate|compute|evaluate|how much|how many|what percent(?:age)?|solve for)\b/i.test(
      q,
    )
  if (trend && !calculate) return 'trend'
  if (calculate) return 'calculate'
  if (compare && data) return 'compareData'
  if (
    data &&
    /增长|增幅|增量|涨跌|下降|减少|变动|变化|增减|同比|环比|\b(?:growth|increas\w*|decreas\w*|decline|changes?)\b/i.test(
      q,
    )
  )
    return 'trend'
  if (
    /数据分析|各占|(?:比较|对比|展示|画|各项).{0,12}占比|\b(?:data analysis|breakdown|shares? of each)\b/i.test(
      q,
    )
  )
    return 'compareData'
  return conceptRequest(q) ? 'explain' : ''
}

// Match output directives in the user's prose, not in quoted material or a
// previous card. A later explicit change of format supersedes an earlier one.
const negatedTextOnly =
  /(?:不(?:要|是|能|必|用|需(?:要)?|再)?|别|无需|避免|拒绝)(?:再)?(?:只|仅|光|单纯)?(?:用|写|给我?|输出|使用)?(?:纯文[字本]|文字)|\b(?:no|not|avoid|do not|don['’]t)(?: (?:use|give me|give|write|provide|reply in|respond in|limit yourself to))? (?:just |only )?(?:plain[ -])?text(?:[ -]only)?\b/gi
const noFigure =
  /(?:不要|不用|不需要|无需|不必|禁止|别)(?:(?:任何|再|额外|给我|生成|使用|添加|插入|输出|提供|显示|绘制|加|带|放|用|做|画){0,3}(?:配图|画图|作图|插图|附图|图表|图形|图片|可视化|图(?!文))|(?:再)?(?:画|绘制)(?!交互|动态|静态|可交互).{0,10}?图)|\b(?:no|without|avoid|skip|omit|do not|don['’]t|no need to) (?:(?:include|add|draw|use|show|generate|give me|any|a|an|the) ){0,3}(?:(?:bar|line|pie|scatter|flow) )?(?:visuals?|visuali[sz]ations?|charts?|drawings?|figures?|diagrams?|illustrations?|plots?|graphs?|images?|pictures?)\b/gi
const textOnly =
  /(?:纯文[字本](?!和|与|或|还是|文件|格式的区别)|(?:只|仅)(?:用|使用|输出|要|给|需)(?:文字|文本))|\b(?:(?:plain[ -])?text[ -]only|only (?:plain )?text)\b/i
const askFigure =
  /(?:绘制|画|可视化|做个|做一|生成|展示|给出|加上|补充|改用|转换?成|换成|使用).{0,30}(?:图|表格|演示|动画|卡片)|(?:请|帮我|给我)画|(?:给我|来)(?:一[张幅个])[^，。]{0,16}图|^(?:画|绘制)|(?:配|用|附|加|补)(?:上?一[张幅个].{0,10}?)?图|用.{1,10}图(?:来|展示|说明|解释|表示)|\b(?:draw|plot|visuali[sz]e|(?:include|add|use|make|create|show|give me) (?:\w+ ){0,3}(?:charts?|graphs?|diagrams?|figures?|visuals?))\b/i
function outputFormat(request) {
  let format
  for (const clause of request.split(
    /[，,。！？!?；;\n]|\.\s+|(?=然后|接着|随后|\bthen\b)|(?:并且?|后)(?=请?(?:画|绘制|配|附|补|给出|展示|生成))|\band (?=draw|include|show|add|plot|create)|(?<!不要|禁止|别|不用|无需|不必|不需要|不)再(?=画|绘制|配图)/i,
  )) {
    const target = clause.split(/代替|替代|而非|instead of|rather than/i, 1)[0]
    const rest = target.replace(noFigure, ' ')
    if (textOnly.test(rest) && !/纯文[字本].{0,10}(?:换成|转为|转换?成).{0,12}图/.test(rest)) {
      // A text-only second step doesn't cancel a diagram in the first.
      if (format !== 'visual' || !/^\s*(?:再|然后|接着|随后|最后|另|\bthen\b)/i.test(rest))
        format = 'plain'
    } else if (askFigure.test(rest)) format = 'visual'
    else if (rest !== target) format = 'plain'
  }
  return format
}

// Editing words can be the subject of a question. Look for an imperative
// or an object to transform, not a keyword anywhere in the subject.
function writingRequest(task) {
  if (
    /图|绘制|可视化|演示|交互|清单|生成表格|\b(?:visuali[sz]e|charts?|diagrams?|plots?|draw|svg|interactive|checklists?)\b/i.test(
      task,
    )
  )
    return false
  if (/^(?:你好|谢谢|早上好|晚安|hi|hello|thanks)[！!。.\s]*$/i.test(task)) return true
  return task.split(/[，,。；;！!？?\n]/).some((part) => {
    const action = part
      .trim()
      .replace(
        /^(?:(?:请你?|帮我|给我|麻烦你?|能否|能不能|可以|只需|只要|仅需|只|仅|直接|再|简要|仔细)\s*){1,4}/,
        '',
      )
    return (
      /^(?:(?:把|将).{0,48}?|对.{1,48}?(?:进行|做))?(?:(?:润色|改写|翻译|校对)(?!的|是|有|如何|怎么|为什么|原理|过程|方法|步骤|技术|软件)|改成.{0,10}(?:一[句段封条]|语气|措辞)|写.{0,6}(?:邮件|短信|通知|文案|致辞|封信))/.test(
        action,
      ) ||
      /^(?:(?:can|could|would) you )?(?:please )?(?:just )?(?:proofread|rewrite|rephrase|translate|draft (?:a|an) (?:message|email|letter))\b/i.test(
        action,
      )
    )
  })
}

export function userInput(content = []) {
  // The host sends the actual image to the model. Inspect only the envelope,
  // never re-read attachments or interpolate their metadata into a prompt.
  return {
    text: content
      .filter((c) => c.type === 'text')
      .map((c) => c.text)
      .join('\n'),
    image: content.some((c) => c.type === 'image'),
  }
}
export function sceneFor(text, previous, image = false) {
  const language = turnLanguages(text, previous)
  const q = text
    .slice(0, 2400)
    .split(/\n(?:以下是当前画面数据|Current view for reference only|\x60{3}|>)/)[0]
    .trim()
  const request = prose(text).replace(negatedTextOnly, ' ')
  // An editing prompt may quote unmarked source text after a colon.
  const task = request.split(/[：:]/, 1)[0].trim()
  const writing = !image && writingRequest(task)
  const format = writing ? undefined : outputFormat(request)
  const plain = writing || format === 'plain'
  let keys = Object.keys(library).filter((k) => library[k].test(q))
  // A chart can be the input to a question rather than a requested output.
  const readChart =
    keys.includes('chart') &&
    /(?:这张|上面|根据|从|读懂|解读).{0,14}图|图[中里上]|图的读数|\b(?:this|above|previous|from the|in the) (?:\w+ )?(?:chart|plot|graph)\b/i.test(
      q,
    ) &&
    !keys.includes('revision') &&
    !/画|绘|做一|生成|可视化|用.{0,8}图(?:展示|表示)|\b(?:draw|create|make|render|visuali[sz]e|plot the)\b/i.test(
      q,
    )
  if (readChart) keys = keys.filter((key) => key !== 'chart')
  const goal = plain || keys.includes('chart') ? '' : figureGoal(q)
  if (
    !readChart &&
    (goal === 'trend' || goal === 'compareData') &&
    (!keys.length || keys.includes('budget') || (goal === 'trend' && keys.includes('curve')))
  )
    keys.push('chart')
  const tasks =
    taskList(q) ||
    (previous?.keys?.includes('plan') &&
      q.length < 100 &&
      /勾选|打勾|打钩|check (?:them|it) off|tick (?:them|it) off/i.test(q))
  if (tasks) keys = ['plan', ...keys.filter((k) => k !== 'plan')]
  // A breakdown has several parts. A single requested percentage need not
  // prime a chart even when the text mentions money.
  if (
    !readChart &&
    keys.includes('budget') &&
    !keys.includes('chart') &&
    /各占|各项.{0,8}占比|\b(?:shares?|percentages?|proportions?)\b.{0,24}\beach\b/i.test(q)
  )
    keys.push('chart')
  const { gradingReply, noQuiz } = quizFlags(q, image)
  if (noQuiz) keys = keys.filter((k) => k !== 'quiz')
  if (
    (keys.includes('ns') || keys.includes('brace')) &&
    !/类图|用例图|数据流图|实体关系|实体联系|\bE-?R\s*图|\b(?:dfd|uml|er|erd|(?:class|use[ -]case|data[ -]flow) diagrams?|entity[ -]relationship)\b/i.test(
      q,
    )
  )
    keys = keys.filter((k) => k !== 'software')
  if (keys.includes('sort') && /拓扑排序/.test(q)) keys = keys.filter((k) => k !== 'sort')
  if (!keys.length && !plain && !readChart && previous?.keys?.length) {
    if (
      !previous.plain &&
      reuseFormat.test(q) &&
      !/(?:不要|不用|无需|别|不再|avoid|never|do not|don['’]t).{0,12}(?:用|按|照|use|keep)/i.test(q)
    )
      keys = previous.keys.filter((k) => !['revision', 'custom', 'quiz'].includes(k))
    else if (
      !image &&
      goal !== 'calculate' &&
      !newConcept(q) &&
      !/换个话题|另一个问题|新的话题|不相关|\b(?:new topic|unrelated|another question)\b/i.test(q) &&
      follow.test(q) &&
      q.length < 80
    )
      keys = previous.keys.filter((k) => followTopics.has(k))
  }
  // Never discard an opt-out at the end of a long message or after a code
  // fence. A quoted opt-out can only reduce the capabilities for this turn.
  const noWeb =
    /(?:不必|禁止|别|不需|不用|无需|不要).{0,4}(?:联网|搜索|查网|检索|上网)|离线回答|\b(?:offline only|answer offline|(?:no|avoid|without|never|do not|don['’]t) (?:(?:any|the|use|using|online|web|internet) ){0,3}(?:web|internet|online|brows(?:e|ing)|search(?:ing|es)?|look(?:ing)? up|access))\b/i.test(
      text,
    )
  const web =
    !noWeb &&
    /https?:\/\/|联网|上网|(?<!优先|二分|图|树)搜索(?!算法|树|排序|引擎)|查阅网页|搜一下|搜一搜|核实|查证|最新|实时|最近.{0,6}(新闻|行情|政策)|今天.{0,12}(天气|新闻|价格)|网页内容|查一下|search the web|look up|browse the web|latest news/i.test(
      q,
    )
  // A preference or a mention of a medium is not an opt-out. Avoid
  // treating “不要限制交互图的数量” or a mixed request as static-only.
  const noInteraction =
    /(?:不要|无需|不用|不需要|别|禁止)(?:任何|再|提供|添加|使用|做|加|用|带|生成|给我){0,2}(?:可交互|交互|滑块|拖动|播放|动画|动态图)|\b(?:static only|non[ -]?interactive|(?:no|avoid|without|skip|do not|don['’]t) (?:(?:add|use|include|make it|any|an) ){0,3}(?:interaction|interactivity|interactive|sliders?|animations?|playback|animated))\b/i.test(
      q,
    )
  const flexible =
    /不(?:要)?(?:硬性)?限制|不要全|别全|不全|都(?:可|行)|均可|按需|自主(?:判断|决定)|不限|尽量|优先|权重|偏好|视情况|\b(?:either|as appropriate|if (?:needed|useful)|as needed|prefer|no limits?|(?:do not|don['’]t) limit|both static and interactive)\b/i.test(
      q,
    )
  const explore =
    !flexible &&
    /滑[块杆]|调参|可调|拖动|拖拽|交互(?:图|演示|式|功能|组件|$)|可交互|回放|暂停|前进.{0,5}后退|逐帧|动态演示|自己操作|动画|\b(?:interactive|sliders?|animat(?:e|ed|ion|ions)|playback|replay|drag to|step through)\b/i.test(
      q,
    )
  const fixed =
    noInteraction ||
    (!flexible &&
      !explore &&
      !/(?:不要|不用|无需|不需要|别)静态/.test(q) &&
      /(?:只要|只用|只看|只画|只需|仅用|仅需|全部用|使用|采用|用|给我|画|做)(?:一[幅张])?静态图|全静态|静态展示|\bstatic (?:charts?|plots?|diagrams?|graphs?|images?|pictures?) only\b|\bonly static\b/i.test(
        q,
      ))
  const medium = !plain && drawingMedium(request, explore && !fixed)
  if (medium) keys = [medium, ...keys.filter((k) => !['diagram', 'drawing', 'svg', medium].includes(k))]
  return {
    goal,
    // A user can decline custom rendering without declining all figures.
    noCustom:
      /(?:不要|不用|无需|不需要|别|禁止|避免|\b(?:no|without|avoid|do not|don['’]t) ).{0,12}(?:html|visualize|手绘|自绘|工具|\btools?\b|hand[ -]?drawn?)/i.test(
        request,
      ),
    // Give data-heavy calculations an optional compact format without turning
    // them into explicit chart requests or carrying the format into follow-ups.
    numericTable:
      goal === 'calculate' &&
      !keys.length &&
      !readChart &&
      /\d(?:\s*[%％]?\s*[,，、;；\t|]\s*[-+−]?\d+(?:\.\d+)?){2}/.test(q),
    checklist:
      !!tasks &&
      !plain &&
      !fixed &&
      !keys.some((k) => ['custom', 'quiz'].includes(k)) &&
      !/打印|纸质|只列|纯文本|(?:不用|不需要|不要|无需|别).{0,4}(?:勾选|打勾|打钩)|\b(?:printable|markdown|plain text|no checkboxes)\b/i.test(
        q,
      ) &&
      /勾选|打[勾钩]|交互|完成进度|逐项.{0,6}(?:完成|标记)|标记.{0,5}已完成|\b(?:interactive|checkable|checkboxes|check(?:ing)? .{0,18}off|tick(?:ing)? .{0,18}off|mark .{0,24}(?:done|complete)|completion progress)\b/i.test(
        q,
      ),
    keys: [
      ...keys.filter((k) => k === 'custom' || k === 'revision'),
      ...keys.filter((k) => k !== 'custom' && k !== 'revision'),
    ].slice(0, 5),
    // Only a derived summary for this message. Topic inheritance reads keys alone.
    recursiveSort: keys.includes('sort') && /归并|快排|快速排序|\b(?:merge|quick)[ -]?sort/i.test(q),
    sortGuide:
      keys.includes('sort') && !plain && !image && !keys.includes('revision') && !keys.includes('custom')
        ? sortGuide(text, language.english)
        : '',
    plain,
    writing,
    // Store intent flags only. Never feed arbitrary user text into a repair notice.
    sourceRequest:
      /源码|源代码|代码块|代码示例|(?:给|写|生成|输出|提供|返回|保存|导出).{0,12}(?:代码|文件|脚本)|\b(?:code|source|markup|snippet|script|file|save as|export to)\b/i.test(
        q,
      ),
    requestedFigure:
      !plain &&
      !readChart &&
      (!!medium || format === 'visual' || /结构示意图|\b(?:graph|chart)\b/i.test(request)),
    ...language,
    // Choose the example format only. Never infer permission to call a tool.
    toolExample:
      !/(?:不要|不用|不必|无需|禁止|别|do not|don['’]t|without|never|avoid).{0,18}\bvisualize\b/i.test(
        q,
      ) &&
      /(?:调用|使用|通过|用|\b(?:call|use|invoke|with))\s*[`“"']?(?:tools\.)?visualize\b|\bvisualize\b[`”"']?\s*(?:工具|tool)/i.test(
        q,
      ),
    mathDetail:
      /局部|放大|草图|细节|差异|极限|趋近|振荡|震荡|重叠|渐近|zoom|inset|sketch|oscillat|asymptot|limit|overlap/i.test(
        q,
      ),
    noMathDetail:
      /(?:无需|不要|别|不用|不需要|禁止).{0,5}(?:草图|局部放大|附图)|(?:仅|只)(?:要|看|画)原图|\b(?:(?:no|without|skip|avoid|do not|don['’]t) (?:(?:show|include|add|a|any) ){0,2}(?:sketch(?:es)?|zoom|insets?|close[ -]?ups?)|original (?:plot|graph) only)\b/i.test(
        q,
      ),
    image,
    material:
      (image ||
        /课件|教材|截图|幻灯片|这页|这张图|上图|图中|\b(?:lecture slides?|screenshots?|textbook|attached (?:image|diagram))\b/i.test(
          q,
        )) &&
      (!q ||
        conceptRequest(q) ||
        /课堂|课件|教材|看不懂|看下|怎么|如何|帮我看|这题|这道题|图中|图里|解题|解答|为什么|区别|说说|分析|什么意思|\b(?:solve|why|how|analy[sz]e|help me)\b/i.test(
          q,
        )) &&
      !/只抄|只识别|仅识别|只翻译|仅翻译|原样转录|不要解[释读]|(?:只|仅)(?:提取|转写)|\b(?:(?:transcribe|translate|extract) only|just (?:translate|transcribe)|no explanation)\b/i.test(
        q,
      ),
    fixed,
    explore: !fixed && explore,
    teach: conceptRequest(q),
    mechanism:
      /过程|变化|为什么|为何|执行|运行|推演|演变|步骤|如何工作|怎样工作|时序|机制|运作|原理|\b(?:how (?:does|do|it works)|why|steps?|process|mechanism|step[ -]by[ -]step|walk me through|execution|each pass)\b/i.test(
        q,
      ),
    multiQuiz:
      !noQuiz &&
      /(?:[二两三四五六七八九十几多]|\d{1,2})\s*(?:道|个|组).{0,24}?题|测验|一套|一组|题组|统一交卷|统一判卷|错题重练|\b(?:quiz set|(?:[2-9]|1[0-2]|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|several)[ -](?:[a-z]+[ -]){0,4}(?:questions|exercises|problems|items|quizzes|question (?:multiple[ -]choice )?quiz))\b/i.test(
        q,
      ),
    noQuiz,
    gradingReply,
    focused:
      /^(?:那|这里|这一步|这个|那这里)?(?:为什么|为何|怎么回事|凭什么|为啥)(?:呢|啊|呀)?[？?。！! ]*$|^(?:why|how come|why is that|why this step)[?！! ]*$/i.test(
        q,
      ),
    limited:
      /(?:只(?:要|用|画|给|需|做|看|出)|仅(?:需|用|画|给|展示|输出))(?!静态图)|一张图|一幅图|不超过|不要多|一句话|简短|简要|简洁|简单说|点到为止|只提示|让我自己|(?:别|不要|先不).{0,6}(?:答案|解答|结果)|\b(?:briefly|in brief|short answer|in one sentence|just one|(?:a single|single|only one) (?:chart|figure|plot|diagram|graph)|hint only|just a hint|no (?:answer|solution)|(?:do not|don['’]t) (?:solve|give (?:me )?the answer))\b/i.test(
        request,
      ),
    web,
    noWeb,
    compare:
      /分别|分不清|对照|对比|区别|异同|比较|各变|相比|跟.{1,24}比|\b(?:compare|comparison|difference(?:s)? between|versus|vs|contrast)\b/i.test(
        q,
      ),
    complex:
      detailedRequest(q) ||
      /图文并茂|(?:[两二三四五六七八九十几]|[2-9]|\d{2,})[张幅]|分别画|不限数量|不(?:要)?限制|\b(?:two|three|several|[2-9]) (?:charts?|figures?|diagrams?)\b/i.test(
        q,
      ),
    specific: specificResult(q),
  }
}
// Supplements are scoped to this one turn. They never alter the remembered
// topic keys or the registry of tools the agent is allowed to call.
function complements(scene, mode) {
  const h = hintsFor(scene)
  const { keys, teach, material, mechanism, compare, complex, fixed } = scene
  const has = (...names) => names.some((k) => keys.includes(k))
  if (
    scene.limited ||
    scene.focused ||
    scene.goal === 'calculate' ||
    (keys.length === 1 && has('chart')) ||
    mode === 'simple' ||
    (!material && !scene.complex && !scene.explore && (scene.specific || scene.sortGuide)) ||
    has('custom', 'revision', 'quiz', 'plan', 'decision', 'budget')
  )
    return []
  const process = has('ns', 'trace', 'system', 'sort', 'structures', 'banker') || mechanism
  if (!teach && !material && !process && !compare && !complex) return []
  const hints = []
  if (!has('svg', 'brace') && (material || has('ns', 'software'))) hints.push(h.svg)
  if (
    !fixed &&
    (process || material) &&
    !has('trace', 'sort', 'structures', 'system', 'calculus', 'algebra', 'curve')
  )
    hints.push(h.trace)
  if (has('trace', 'structures', 'system', 'banker') && !has('sort') && mode !== 'rich' && !fixed)
    hints.push(h.snapshots)
  if (!fixed && !scene.noQuiz && (material || (teach && complex))) hints.push(h.quiz)
  if (hints.length && !fixed) hints.push(h.combine + (hints.includes(h.quiz) ? h.selfCheck : ''))
  return hints
}

function sliderExample(scene) {
  const plot = { x: [-4, 4], curves: [{ name: 'y', expr: 'b*x' }] }
  const prefix = scene.toolExample
    ? scene.english
      ? 'For an explicit visualize call, adapt these arguments. The built-in slider needs no JS or SVG: '
      : '明确调用 visualize 时按此格式传参，按题意替换。内置滑块会自动重绘，无需编写 JS 或 SVG。'
    : scene.english
      ? 'Inline slider example, adapt to the question: '
      : '交互图内联格式示例，按题意替换参数和范围。'
  return (
    prefix +
    JSON.stringify({
      title: 'y = b·x',
      type: 'function',
      controls: [{ key: 'b', label: 'b', min: -3, max: 3, step: 0.1, value: 1 }],
      content: scene.toolExample ? JSON.stringify(plot) : plot,
    })
  )
}

export function sceneText(scene, inline = false, learning = false, mode = 'auto', compact = false) {
  const h = hintsFor(scene)
  if (!scene || scene.plain || mode === 'off') return ''
  if (scene.focused && !scene.material) return ''
  const { keys } = scene
  // Only the model sees the attachment. Avoid priming it with an arbitrary
  // chart, drawing or player example when the caption gives us no topic.
  const goal =
    !scene.focused &&
    !scene.explore &&
    !scene.requestedFigure &&
    !keys.some((k) => ['quiz', 'revision', 'custom'].includes(k)) &&
    h[scene.goal]
  if (scene.material && !keys.length) return [h.material, goal].filter(Boolean).join('\n')
  const open = !keys.length && scene.goal !== 'calculate'
  const custom =
    open &&
    !inline &&
    !scene.fixed &&
    !scene.noCustom &&
    !scene.sourceRequest &&
    (scene.explore ||
      (mode !== 'simple' &&
        !scene.limited &&
        (scene.mechanism || scene.compare || scene.teach || scene.requestedFigure)))
  const general = custom || (open && !scene.explore && (scene.mechanism || scene.compare))
  // A ready-made chain of boxes biases open-ended explanations toward that layout.
  const topics = general ? [custom ? 'mechanism' : 'paths'] : keys
  const hints = topics
    .filter((k) => !scene.fixed || !['quiz', 'trace', 'structures', 'system'].includes(k))
    .map((k) => h[k])
  if (goal) hints.unshift(scene.numericTable ? h.numericTable : goal)
  if (keys.includes('brace') && !keys.includes('svg')) hints.push(h.svg)
  if (keys.includes('sort')) {
    hints.push(h.sortTitle)
    if (scene.recursiveSort) hints.push(h.recursion)
    if (scene.sortGuide) hints.push(scene.sortGuide)
  }
  if (scene.checklist) hints.push(h.checklist)
  if (!scene.noMathDetail && keys.some((k) => ['algebra', 'chord', 'incline'].includes(k)))
    hints.push(h.geometry)
  if (
    !scene.noMathDetail &&
    (keys.includes('calculus') || (keys.includes('curve') && (!compact || scene.mathDetail)))
  )
    hints.push(h.zoom)
  if (
    keys.some((k) =>
      ['plan', 'decision', 'budget', 'table', 'board', 'calendar', 'gantt'].includes(k),
    ) &&
    !scene.fixed
  )
    hints.push(h.actions)
  if (scene.multiQuiz && !scene.fixed && keys.includes('quiz')) hints.push(h.quizSet)
  if (learning && !general) hints.push(...complements(scene, mode))
  if (
    !scene.fixed &&
    !scene.limited &&
    !scene.focused &&
    mode !== 'simple' &&
    (keys.includes('ns') ||
      (keys.includes('trace') && (scene.mechanism || scene.explore || scene.teach))) &&
    (learning || scene.explore)
  )
    hints.push(h.linked)
  if (
    !scene.fixed &&
    (hints.includes(h.trace) || keys.some((k) => ['sort', 'structures', 'system'].includes(k)))
  )
    hints.push(h.play)
  if (keys.some((k) => ['sort', 'trace', 'structures', 'system'].includes(k))) hints.push(h.last)
  if (keys.some((k) => ['structures', 'system'].includes(k))) {
    hints.push(h.totals)
    if (!scene.fixed) hints.push(h.links)
  }
  if (keys.includes('system')) hints.push(h.events)
  if (!compact && keys.includes('curve')) hints.push(scene.english ? exampleEN : functionExample)
  if (keys.includes('curve') && !scene.fixed) {
    hints.push(compact ? sliderExample(scene) : h.slider)
  }
  if (
    keys.some((k) =>
      ['calculus', 'algebra', 'chord', 'incline', 'plan', 'decision', 'budget'].includes(k),
    )
  )
    hints.push(h.fixed)
  if (
    topics.length &&
    mode !== 'simple' &&
    !scene.limited &&
    !scene.focused &&
    !keys.some((k) => ['custom', 'revision', 'quiz'].includes(k)) &&
    (scene.compare ||
      scene.material ||
      scene.complex ||
      (keys.length > 1 && (mode === 'rich' || learning)))
  ) {
    hints.push(h.palette)
  }
  return hints.join('\n')
}

function richPlan(keys, h) {
  if (keys.includes('banker')) return [h.bankerPlan, h.diagram, h.snapshots].join('\n')
  if (
    keys.includes('sort') ||
    keys.includes('structures') ||
    keys.includes('system') ||
    keys.includes('trace')
  )
    return keys.includes('sort') ? h.processPlan + h.sameArray : h.processPlan
  if (keys.includes('curve')) return h.curvePlan
  if (keys.includes('ns')) return h.nsPlan
  if (keys.includes('software')) return h.softwarePlan
  if (keys.includes('plan') || keys.includes('budget') || keys.includes('decision')) return h.dailyPlan
  return h.generalPlan
}
function studyPlan(scene) {
  const h = hintsFor(scene)
  const { keys } = scene
  if (keys.includes('ns')) return h.nsStudy
  if (keys.includes('curve') && scene.compare) return h.curveStudy
  if (keys.some((k) => ['sort', 'structures', 'system', 'trace', 'banker'].includes(k)))
    return h.processStudy
  if (keys.includes('software')) return h.softwareStudy
  return ''
}
function figurePlan(scene, mode, learning) {
  const h = hintsFor(scene)
  if (!scene || scene.plain || mode === 'off') return ''
  const { keys } = scene
  if (scene.fixed) {
    const steps = keys.some((k) => ['sort', 'structures', 'trace', 'system', 'banker'].includes(k))
    return h.staticOnly + (steps && !keys.includes('sort') ? h.snapshots : '')
  }
  if (scene.checklist) return ''
  if (scene.explore && !keys.some((k) => ['revision', 'custom', 'quiz'].includes(k)))
    return (
      h.explore + (mode === 'rich' && !scene.limited && !keys.includes('curve') ? richPlan(keys, h) : '')
    )
  if (scene.focused && !scene.material) return ''
  if (mode === 'simple') return h.simple
  if (keys.includes('revision') || keys.includes('quiz') || keys.includes('custom') || scene.limited)
    return mode === 'rich' ? h.limited : ''
  if (mode === 'rich' && (keys.length || scene.complex || scene.compare)) return richPlan(keys, h)
  const plan = learning && mode === 'auto' ? studyPlan(scene) : ''
  if (
    learning &&
    mode === 'auto' &&
    (scene.teach || scene.material || scene.mechanism || scene.compare || scene.complex || plan)
  ) {
    return [h.automatic, plan].filter(Boolean).join('\n')
  }
  if (!keys.length) return ''
  if (keys.includes('banker')) return h.snapshots + '\n' + h.diagram
  if (keys.includes('sort') || keys.includes('structures') || keys.includes('system')) return h.process
  if (keys.includes('curve') && scene.compare) return h.curveStudy
  return ''
}
export function illustration(scene, mode, learning) {
  const h = hintsFor(scene)
  const plan = figurePlan(scene, mode, learning)
  if (
    !scene ||
    scene.plain ||
    mode === 'off' ||
    scene.keys.some((k) => ['revision', 'custom', 'quiz'].includes(k))
  )
    return plan
  if (
    !scene.material &&
    !scene.focused &&
    !scene.checklist &&
    (scene.keys.length || scene.mechanism || scene.compare || scene.requestedFigure || scene.explore)
  ) {
    // These are planning defaults. Never cut a valid response or discard a requested panel.
    const scale = scene.complex || scene.keys.length > 1 ? h.multiFigure : h.singleFigure
    return [plan, scene.limited ? h.limited : scale, scene.explore && h.simpleInteraction]
      .filter((line, i, a) => line && a.indexOf(line) === i)
      .join('\n')
  }
  if (!learning || !scene.material) return plan
  const source = scene.image ? h.image : h.source
  const read = source + h.read
  if (scene.focused || scene.limited || scene.explore || mode === 'simple')
    return [read, plan].filter(Boolean).join('\n')
  return [read, h.textbook, plan].filter(Boolean).join('\n')
}
export function ordinary(scene, learning = false) {
  // Custom interactions and revisions must keep their callable tool.
  return (
    !!scene &&
    (scene.plain ||
      ((scene.keys.length > 0 || (learning && scene.material)) &&
        !scene.keys.some((k) => k === 'custom' || k === 'revision')))
  )
}
export function turnScenes(ctx) {
  const active = new WeakMap()
  ctx.on?.(
    'agent/inbox/claimed',
    ({ agent, message, turn }) => {
      if (!agent || message?.source?.kind !== 'user') return
      const { text, image } = userInput(message.content)
      const current = sceneFor(text, active.get(agent), image)
      active.set(agent, { ...current, turn })
    },
    { global: true },
  )
  return (scope) => active.get(scope)
}
