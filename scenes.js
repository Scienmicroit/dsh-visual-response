import { functionExample } from './guidance.js'
import { sortGuide } from './sorting.js'
// Pure, local intent routing. Only a bounded set of constant identifiers is
// retained for follow-ups, never questions, paths, numbers or answers.
const symbolHint = `局部图可写 {"title":"符号","type":"svg","content":"<svg viewBox='0 0 300 90'><rect x='5' y='5' width='290' height='80' fill='none' stroke='currentColor'/><text x='150' y='50' text-anchor='middle' fill='currentColor'>A</text></svg>"}。线或路径可用 data-arrow="end" 或 "both"，普通 text 在断点用 <br/>，横排向下换行，竖排用 writing-mode="vertical-rl" 向左换列或 "vertical-lr" 向右换列。多行多列要给边框留足空间。用短标签、留边和对比色，核对方向，勿用脚本和外链。`
const library = {
  map: [
    /地点分布|地图|经纬度|途经|游览路线|旅行路线|地理位置|geographic map|world map/i,
    '地图用 board，content 如 {"items":[{"kind":"map","route":true,"points":[{"name":"巴黎","lat":48.86,"lon":2.35,"note":"起点"},{"name":"伦敦","lat":51.51,"lon":-0.13}]}]}。1–24 个已知坐标，lat 纬度、lon 经度。route 只按顺序示意连线，默认关闭。无可靠坐标改用日程或路线说明。不要推断私人地址。',
  ],
  gantt: [
    /甘特图|项目排期|项目进度|工期|gantt/i,
    '项目排期用 board，content 如 {"items":[{"kind":"gantt","tasks":[{"name":"设计","start":"2026-05-01","end":"2026-05-03","progress":30}]}]}。起止日期均包含，可省略完成百分比 progress，最多 48 项。',
  ],
  calendar: [
    /日程|日历|每日安排|行程表|时间表|活动安排|会议安排|calendar|agenda/i,
    '按日期分组的日程用 board，content 如 {"items":[{"kind":"calendar","events":[{"name":"评审","date":"2026-05-01","start":"10:00","end":"11:30"}]}]}。全天省略时间，最多 48 项，勾选仅在图内生效。未给日期且无法推断时用 plan。多个 board 组件可放进同一 items 数组。',
  ],
  table: [
    /数据表格|数据表(?!结构)|表格|明细表|明细数据|导出.{0,6}CSV|筛选.{0,6}(数据|记录)|按.{0,6}排序.{0,5}(商品|价格|记录)|spreadsheet|sortable table/i,
    '需要排序、筛选或导出 CSV 时选 board，content 如 {"items":[{"kind":"table","columns":["名称","数量"],"rows":[["甲",2],["乙",1]]}]}。最多 12 列 200 行，行列对齐，数字写数值，单位放列名。无需操作的简单表格可直接写 Markdown。',
  ],
  board: [
    /指标卡|关键指标|数据看板|仪表盘|对比卡|对照卡|方案.{0,8}(比较|对比|取舍)|比较.{0,8}方案|dashboard|KPI/i,
    '指标和方案对照用 board，content 如 {"columns":2,"items":[{"kind":"metric","label":"订单","value":15,"unit":"单","detail":"本周"},{"kind":"compare","options":[{"name":"甲","points":["轻便"]},{"name":"乙","points":["耐用"]}]}]}。items 1–12 项可单用或组合。相邻指标并排，columns 1–4。遵循原始数据，不虚构数字。',
  ],
  drawing: [
    /流程图|流程示意|关系图|架构图|网络图|节点图|因果图|逻辑框图|依赖图|组织结构|状态转移图|思维导图|结构示意图|flowchart|block diagram/i,
    '节点关系和流程优先用 drawing，自动布局无需坐标。content 如 {"direction":"LR","nodes":[{"id":"a","label":"收到请求","shape":"pill"},{"id":"b","label":"有效？","shape":"diamond","color":"amber"}],"edges":[["a","b","校验"]]}。direction 选 TB 或 LR。节点 shape 选 box/pill/diamond/circle/data/database，可选 vertical:true 竖排、color 选 teal/blue/green/amber/red/purple/slate。edges 可省略，每条 [起点id,终点id,可选标签]。',
  ],
  svg: [/\bsvg\b|自由绘图|竖排文[字本]|竖写标注|标注图|几何示意图/i, symbolHint],
  plan: [
    /学习计划|复习计划|项目计划|出游计划|(?<!动态|线性|整数|数学)规划|做.{0,6}计划|行程|待办|时间安排|路线图|里程碑|分阶段|roadmap|itinerary|study plan/i,
    '分阶段计划或待办清单用 lesson，content 如 {"kind":"plan","stages":[{"name":"第一周","tasks":["阅读","练习"]}]}。最多 12 阶段、60 个任务。可本地勾选，不代替真实日历或提醒。',
  ],
  decision: [
    /选择方案|方案.{0,8}(对比|比较|取舍)|怎么选|选哪个|决策(?!树)|权衡|性价比|选购|优劣比较|decision matrix/i,
    '多方案取舍用 lesson，content 如 {"kind":"decision","criteria":["续航","便携"],"weights":[6,4],"options":[{"name":"甲","scores":[8,6]},{"name":"乙","scores":[7,9]}]}。2–8 个方案，1–8 个指标，权重 0–100 整数，评分 0–10 越高越好。解释评分依据，主观示例须明示，资料不足用定性比较。',
  ],
  budget: [
    /生活费|开支|预算|支出|收支|月薪|开销|家庭账|budget/i,
    '可调收支用 lesson，content 如 {"kind":"budget","income":2000,"items":[["餐饮",900],["交通",200]],"unit":"元"}。最多 20 项，非负金额，最多两位小数。用用户数据；建议分配与实际支出要明确区分。',
  ],
  sort: [
    /排序|快排|冒泡|堆排|(?:insertion|bubble|selection|shell|quick|heap|merge|radix)\s*sort/i,
    '排序直接写 {"title":"排序过程","type":"lesson","numbers":[3,1,2],"content":{"kind":"insertion"}}。numbers 用原题数组。插入、冒泡、选择、希尔、快速、堆、归并、基数分别为 insertion/bubble/selection/shell/quick/heap/merge/radix。逐趟对照在顶层加 "static":true（至多12个数），由插件计算，勿手写整表。核对图题与正文，初始状态、完成提示不计趟数，行数和播放步数不代表趟数。直接插入从第二个元素开始，和简单选择一样共 n−1 趟，即使未移动也计一趟。内置冒泡从左向右，第 k 趟只比较 n−k 对，跳过已归位的后缀，首次无交换的扫描计一趟后停止。希尔按增量，基数按数位。内置快排取末元枢轴，扫描到 ≤ 枢轴的元素归左，按非单元素区间的分区次数计。归并按合并次数计，均与递归层数分开。堆排序单列建堆，按取顶次数计。题设变体与内置算法不同时按题设另画。',
  ],
  structures: [
    /二叉树|树遍历|图遍历|广度优先|深度优先|拓扑排序|\b(?:bfs|dfs)\b|链表|队列|入栈|出栈|堆栈|栈顶|栈和|栈与|stack|queue|linked list/i,
    '数据结构用 lesson。二叉树 {"kind":"tree","nodes":["A","B","C",null,"D"],"order":"inorder"} 按层，preorder/inorder/postorder/level。图遍历 {"kind":"graph","nodes":["A","B"],"edges":[[0,1]],"start":0,"order":"bfs"} 或 dfs。{"kind":"stack","items":[1],"ops":[["push",3],["pop"]]}、queue 用 enqueue/dequeue、linked 用 ["insert",1,3]/["remove",0]/["find",3]。索引从 0 开始。',
  ],
  trace: [
    /算法演示|状态转移|算法跟踪|动态规划|查找算法|二分查找|二分搜索|递归过程|algorithm trace/i,
    '通用步骤回放用 lesson，省略 static，content 形如 {"kind":"trace","steps":[{"values":[1,2],"focus":0,"note":"开始","code":"i=0"},{"values":[1,3],"focus":1,"note":"更新"}]}。focus 是从 0 起的下标，每步注明变量值。可加 names 数组逐一命名各步的 values。',
  ],
  ns: [
    /盒图|结构化程序图|N[- ]?S\s*图|Nassi[–-]Shneiderman/i,
    '软件工程绘图形如 {"title":"示例","type":"lesson","content":{"kind":"ns","blocks":["读入",{"if":"P","then":["A"],"else":["B"]},{"while":"Q","body":["C"]}]}}。循环可写 until、for，多路用 {"switch":"x","cases":[["A",["步骤"]],["其他",["跳过"]]]}，椭圆调用用 {"call":"A"}。还原课件时 content 可加 "notation":"textbook"（左F右T、空支↓、while上左、until下右）。按原图调整 trueSide 为 left/right、labels 为真和假标签数组、empty 为 arrow/text，循环的 side 指包围线位置、label 指原文。',
  ],
  software: [
    /软件工程|软工里|类图|用例图|数据流图|实体关系|实体联系|\b(?:dfd|uml|er)\b|E-?R\s*图/i,
    '软件工程绘图用 lesson，端点精确对应，含换行的名称也要原样引用。{"kind":"uml","classes":[{"name":"A","fields":["id"],"methods":["run()"]},{"name":"B"}],"relations":[["A","B","composition"]]} 子类→父类 inheritance，整体→部分 aggregation/composition。{"kind":"usecase","system":"商店","actors":["用户"],"cases":["买","付"],"relations":[["用户","买"],["买","付","include"]]}，extend 从扩展指向基础。{"kind":"er","notation":"chen","entities":[{"name":"甲"},{"name":"乙"}],"relations":[["甲","乙","拥有","1","N"]]} 基数按端点顺序，表结构用 table。{"kind":"dfd","external":["用户"],"processes":["处理"],"stores":["库"],"flows":[["用户","处理","表单"],["处理","库","记录"]]}。',
  ],
  banker: [
    /银行家(?:算法)?|安全序列|安全性算法|避免死锁|死锁避免|banker['’]?s? algorithm/i,
    '资源分配可用 diagram 画请求流程，chart 对比各进程的资源，lesson 的 trace 展示 Work。检查 Need=Max−Allocation，按分量比较，每个可完成进程只释放一次 Allocation。区分不安全和已死锁。',
  ],
  system: [
    /信号量|互斥量|P\s*V\s*操作|进程调度|页面置换|缺页|页框|流水线|\b(?:lru|srtf|hrrn|fcfs)\b/i,
    '系统演示用 lesson，选对应 content。{"kind":"pv","initial":1,"ops":[["A","P"],["B","P"],["A","V"]]} 有符号 FIFO。{"kind":"schedule","jobs":[["A",0,4],["B",1,2]],"policy":"rr","quantum":2} 到达/时长，fcfs/sjf/srtf/rr/hrrn。{"kind":"paging","slots":3,"refs":[1,2,3,1,4],"policy":"lru"} fifo/lru/opt/clock。{"kind":"pipeline","instructions":["LW R1, 0(R2)","ADD R3, R1, R4"],"forwarding":true} 五级流水线。',
  ],
  calculus: [
    /导数|积分|极限|微分|切线|割线|微积分|无穷小|间断点|derivative|integral|\blim(?:it\b|\b|_)/i,
    '微积分用 lesson 的 content，如 {"kind":"derivative","expr":"x^2","at":1,"h":1}、{"kind":"integral","expr":"sin(x)","a":0,"b":3,"n":12} 或 {"kind":"limit","expr":"sin(x)/x","at":0,"k":1}。表达式只用 x、pi、e、+-*/^、常用函数，显式乘号。',
  ],
  chord: [
    /圆心角|弦心距|弓高|弦长|圆弧长|圆.{0,4}弦|弧长.{0,6}弦/i,
    '圆的弧、弦与弓高用 lesson 如 {"kind":"chord","radius":5,"angle":60}，半径 0.1–100，圆心角 1–180 整数度。',
  ],
  incline: [
    /斜面|沿斜坡|重力分解|分解重力/i,
    '斜面上的重力分解用 lesson 如 {"kind":"incline","angle":30,"mass":2,"g":9.8}，整数角度 0–90，质量 0.1–100 kg。仅画重力及其分量。',
  ],
  algebra: [
    /向量|矩阵|线性变换|matrix|vector/i,
    '线性代数用 lesson 的 content，如 {"kind":"vector","u":[3,1],"v":[-1,2]}、{"kind":"transform","matrix":[[1,1],[0,1]],"v":[1,2],"t":1} 或 {"kind":"matrix","rows":[[1,2],[3,4]]}。',
  ],
  curve: [
    /正弦|余弦|三角函数|振幅|角频率|函数图|函数的图|抛物线|sin\s*[（(x]|cos\s*[（(x]|y\s*[=＝]|曲线|波形|绘制函数|(?:无限|无穷|高频)[振震]荡|[振震]荡函数|渐近线|拐点|函数.{0,6}(?:草图|放大|重合|局部)|\bf\s*\(x\)/i,
    '曲线用 function，expr 用 Math.sin(x)、x**2 等，显式乘号。每条曲线写 name 和 expr。x 是显示区间，y 可省略，固定比较用静态图并保留基准。核对显示区间内的周期数、端点与参数为零时的特例。无需生成采样点。',
  ],
  chart: [
    /折线|柱状|直方图|条形图|数据图|趋势|分布图|饼图|占比|散点|雷达图|数据对比|数据分析|统计图|bar chart/i,
    '数据用 chart，固定读数优先静态，需查点或切换系列时可交互。content 如 {"kind":"bar","labels":["甲","乙"],"series":[{"name":"数量","data":[1,2]}]}。也支持 line、pie、radar，scatter 用 [x,y] 点对，省略 labels。只画有依据的数值。',
  ],
  diagram: [
    /流程图|时序图|顺序图|关系图|状态图|架构图|网络图|流程示意|握手|协议交互|报文交换|请求.{0,4}响应|通信过程|收发过程|消息传递|mermaid|flowchart|sequenceDiagram/i,
    'diagram 的 content 为 Mermaid 字符串。流程 flowchart TD，文字加双引号如 A["调用 P(S)"] --> B{"S < 0 ?"}，分支 B -->|是| C["等待"]。时序图 sequenceDiagram 用短 ID 和别名。节点、消息和 Note 内按语义断行。长注释若会撑宽图形，优先在条件与结果间用 <br/>，如 Note over A,B: 请求已过期<br/>等待重新提交。短句可保留单行。自动配色，省略指令、样式与链接。',
  ],
  quiz: [
    /出.{0,8}题|练习题|测验|选择题|考考我|自测|统一判卷|统一交卷|错题重练|(?:[二两三四五六七八九十几多]|\d+)道题|quiz/i,
    '自测用 lesson，content 如 {"kind":"quiz","question":"问题","options":["甲","乙"],"answer":0,"why":"依据"}。answer 从 0 起，why 写推导。可选 hint 给不剧透的线索，feedback 须逐项对应全部选项，指出各自误区，正确项可空。读盒图题可在 diagram 中放 ns 对象。',
  ],
  custom: [
    /自定义交互|交互程序|手写动画|动画代码|沙盘|小游戏|custom interactive/i,
    '内置组件无法表达时用 visualize，interactive 的 content 仅为返回 HTML/SVG 字符串的 JS 函数体。使用 s.key、frame、t、dark，禁 DOM、脚本、导入、网络和定时器。frames 含初始帧。',
  ],
  revision: [
    /修改.{0,10}图|(?:刚才|这|上面|上个|前面).{0,6}图.{0,10}(?:修改|改|加|删|调|换)|上一张|原图|改成|改为|把.{0,10}图.{0,6}改|重画|修订|调整.{0,6}(参数|范围|滑块)/,
    '仅当请求修改现有图卡时调用 visualize，传 previous（原 ID）或 previousTitle（正文图确切标题）和 patch（变更字段 JSON 字符串）。独立新图不带 previous。',
  ],
}
export function everydayTopic(text) {
  return ['plan', 'decision', 'budget'].find((key) => library[key][0].test(text))
}
const follow =
  /^(继续|再|这个|为什么|还是|上一|那|这一步|没懂|我不懂|换个|解释一下|上图|这张图|其中|它的|请继续|能不能再)/
// Ordinary teaching requests need no special keywords about depth or drawing.
export function conceptRequest(q) {
  return (
    !/再讲|再解释|这一步|上一步|刚才|没听懂|只要代码|仅输出代码|(?:不必|别|不用|无需|不要|不需要)(?:再)?(?:讲|解释|介绍)/.test(
      q,
    ) &&
    /讲一下|讲一讲|讲讲|讲解|讲清|讲透|解释一下|解释下|介绍一下|什么是|何为|是什么|怎么理解|如何理解|怎么读|怎么看懂|带我学|教我|原理|入门|详解|\b(?:explain|teach me|what is)\b/i.test(
      q,
    )
  )
}
export function newConcept(q) {
  return (
    conceptRequest(q) &&
    !/这[道个里张页些条块项种段]|那[道个里张页些条块项种段]|上图|上面|刚才|原题|接着|继续|刚刚|它|前面/.test(
      q,
    )
  )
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
  const q = text
    .slice(0, 2400)
    .split(/\n(?:以下是当前画面数据|\x60{3}|>)/)[0]
    .trim()
  const plain =
    /(?:不要|不用|不需要|无需|禁止)(?:任何|再|额外|给我|生成|使用|添加|插入|输出|提供|显示|绘制|加|带|放|用|做|画){0,3}(?:配图|画图|图表|图形|图片|可视化|图(?!文))|纯文字|只用文字|text only/i.test(
      q,
    )
  let keys = Object.keys(library).filter((k) => library[k][0].test(q))
  const existingExercise =
    keys.includes('quiz') &&
    (image || /这道|题中|题里|这题|题目|讲解|解释|解答|怎么做|怎么选/.test(q)) &&
    !/(?:出|给我|来|编|生成|设计).{0,6}(?:一道|两道|几道|练习题|测验|选择题|自测)|考考我/.test(q)
  const noQuiz =
    existingExercise ||
    /(?:不必|不要|不用|无需|别|不需要|禁止).{0,5}(?:做题|练习|考我|出题|测验|自测|选择题|quiz)/i.test(q)
  if (noQuiz) keys = keys.filter((k) => k !== 'quiz')
  if (keys.includes('ns') && !/类图|用例图|数据流图|实体关系|\b(?:dfd|uml|er)\b/i.test(q))
    keys = keys.filter((k) => k !== 'software')
  if (keys.includes('sort') && /拓扑排序/.test(q)) keys = keys.filter((k) => k !== 'sort')
  if (
    !keys.length &&
    !image &&
    !newConcept(q) &&
    !/换个话题|另一个问题|新的话题|不相关/.test(q) &&
    follow.test(q) &&
    q.length < 80 &&
    previous
  )
    keys = previous.keys.filter((k) => k !== 'revision' && k !== 'quiz')
  // Never discard an opt-out at the end of a long message or after a code
  // fence. A quoted opt-out can only reduce the capabilities for this turn.
  const noWeb =
    /(?:不必|禁止|别|不需|不用|无需|不要).{0,4}(?:联网|搜索|查网|检索|上网)|离线回答|do not (?:browse|search)/i.test(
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
    /(?:不要|无需|不用|不需要|别|禁止)(?:任何|再|提供|添加|使用|做|加|用|带|生成|给我){0,2}(?:可交互|交互|滑块|拖动|播放|动画|动态图)|no (?:interaction|sliders)/i.test(
      q,
    )
  const flexible =
    /不(?:要)?(?:硬性)?限制|不要全|别全|不全|都(?:可|行)|均可|按需|自主(?:判断|决定)|不限|尽量|优先|权重|偏好|视情况|either|as appropriate/i.test(
      q,
    )
  const explore =
    !flexible &&
    /滑[块杆]|调参|可调|拖动|拖拽|交互(?:图|演示|式|功能|组件|$)|可交互|回放|暂停|前进.{0,5}后退|逐帧|动态演示|自己操作|动画|interactive|slider|animate/i.test(
      q,
    )
  const fixed =
    noInteraction ||
    (!flexible &&
      !explore &&
      !/(?:不要|不用|无需|不需要|别)静态/.test(q) &&
      /(?:只要|只用|只看|只画|只需|仅用|仅需|全部用|使用|采用|用|给我|画|做)(?:一[幅张])?静态图|全静态|静态展示|static (?:chart|plot|diagram) only/i.test(
        q,
      ))
  return {
    keys: [
      ...keys.filter((k) => k === 'custom' || k === 'revision'),
      ...keys.filter((k) => k !== 'custom' && k !== 'revision'),
    ].slice(0, 5),
    // Only a derived summary for this message. Topic inheritance reads keys alone.
    sortGuide:
      keys.includes('sort') && !plain && !image && !keys.includes('revision') && !keys.includes('custom')
        ? sortGuide(text)
        : '',
    plain,
    noMathDetail:
      /(?:无需|不要|别|不用|不需要|禁止).{0,5}(?:草图|局部放大|附图)|(?:仅|只)(?:要|看|画)原图/.test(q),
    image,
    material:
      (image || /课件|教材|截图|幻灯片|这页|这张图|上图|图中/.test(q)) &&
      (!q ||
        conceptRequest(q) ||
        /课堂|课件|教材|看不懂|看下|怎么|如何|帮我看|这题|这道题|图中|图里|解题|解答|为什么|区别|说说|分析|什么意思/.test(
          q,
        )) &&
      !/只抄|只识别|仅识别|只翻译|仅翻译|原样转录|不要解[释读]|(?:只|仅)(?:提取|转写)/.test(q),
    fixed,
    explore: !fixed && explore,
    teach: conceptRequest(q),
    mechanism:
      /过程|变化|为什么|为何|执行|运行|推演|演变|步骤|如何工作|怎样工作|时序|机制|运作|原理|how does|why does/i.test(
        q,
      ),
    multiQuiz:
      !noQuiz &&
      /(?:[二两三四五六七八九十几多]|\d{1,2})\s*(?:道|个|组)(?:单选|选择|习|练习)?题|测验|一套|一组|题组|统一交卷|统一判卷|错题重练|quiz set/i.test(
        q,
      ),
    noQuiz,
    focused:
      /^(?:那|这里|这一步|这个|那这里)?(?:为什么|为何|怎么回事|凭什么|为啥)(?:呢|啊|呀)?[？?。！! ]*$/.test(
        q,
      ),
    limited:
      /(?:只(?:要|用|画|给|需|做|看|出)|仅(?:需|用|画|给|展示|输出))(?!静态图)|一张图|一幅图|不超过|不要多|一句话|简短|简要|简洁|简单说|点到为止|只提示|让我自己|(?:别|不要|先不).{0,6}(?:答案|解答|结果)|just one|single (chart|figure)/i.test(
        q,
      ),
    web,
    noWeb,
    compare: /分别|分不清|对照|对比|区别|异同|比较|各变|相比|跟.{1,24}比|compare/i.test(q),
    complex: /详解|详细|系统讲|分步骤|全过程|多个|深入|多张|完整|图文并茂/.test(q),
  }
}
// Supplements are scoped to this one turn. They never alter the remembered
// topic keys or the registry of tools the agent is allowed to call.
function complements(scene, mode) {
  const { keys, teach, material, mechanism, compare, complex, fixed } = scene
  const has = (...names) => names.some((k) => keys.includes(k))
  if (
    scene.limited ||
    scene.focused ||
    mode === 'simple' ||
    has('custom', 'revision', 'quiz', 'plan', 'decision', 'budget')
  )
    return []
  const process = has('ns', 'trace', 'system', 'sort', 'structures', 'banker') || mechanism
  if (!teach && !material && !process && !compare && !complex) return []
  const hints = []
  if (!has('svg') && (material || has('ns', 'software') || !keys.length)) hints.push(symbolHint)
  if (
    !fixed &&
    (process || material) &&
    !has('trace', 'sort', 'structures', 'system', 'calculus', 'algebra', 'curve')
  )
    hints.push(library.trace[1])
  if (has('trace', 'structures', 'system', 'banker') && !has('sort') && mode !== 'rich' && !fixed)
    hints.push(staticSteps)
  if (!fixed && !scene.noQuiz && (teach || material || compare || complex || mechanism))
    hints.push(library.quiz[1])
  if (hints.length && !fixed)
    hints.push(
      '组合时沿用同一例子的符号和数据。结构用静态图，连续变化可逐步演示。' +
        (hints.includes(library.quiz[1])
          ? '可自测易错点，用典型误解作干扰项，检查唯一正确选项，勿在题旁泄题。'
          : ''),
    )
  return hints
}

const linkedHint =
  '代码联动例 {"kind":"trace","lines":["x=2","x+=1"],"names":["x"],"diagram":{"kind":"ns","blocks":["x=2","x=x+1"]},"steps":[{"line":1,"block":1,"values":[2],"note":"初值"},{"line":2,"block":2,"values":[3],"note":"加一"}]}。line 和 block 从 1 起，可重复。图块按父块、then、else、循环体顺序编号，空支不编号。无盒图时省略 diagram 和 block。每步写全变量快照，不执行代码。'
export function sceneText(scene, inline = false, learning = false, mode = 'auto') {
  if (!scene || scene.plain || mode === 'off') return ''
  const { keys } = scene
  const hints = keys
    .filter((k) => !scene.fixed || !['quiz', 'trace', 'structures', 'system'].includes(k))
    .map((k) => library[k][1])
  if (keys.includes('sort')) {
    hints.push(
      '排序图题简述观察目标，计数和各趟结果由组件生成。跟踪操作和逐趟总览共用 kind、numbers。正文按实际操作编号，初态、建堆与完成说明单列，不占序号。',
    )
    if (scene.sortGuide) hints.push(scene.sortGuide)
  }
  if (!scene.noMathDetail && keys.some((k) => ['algebra', 'chord', 'incline'].includes(k)))
    hints.push(
      '仅在方向重叠、弓高或非零分量难辨时，vector、transform、chord、incline 可加 "detail":{"mode":"sketch"}。弦为直径或分量为零时直接解释，勿另画草图。草图非等比例，不能作证明。',
    )
  if (!scene.noMathDetail && (keys.includes('curve') || keys.includes('calculus')))
    hints.push(
      '主图清楚就省略附图。细微、重叠或振荡难辨时，自主在 function 或微积分 lesson 的 content 中加 detail。' +
        '局部按原式重采样用 "detail":{"mode":"zoom","x":[-0.1,0.1]}，x 按题选主图区间，省略时极限跟随趋近点和 k。' +
        '拉开曲线用 {"mode":"sketch"}，放大与草图并用选 {"mode":"both"}，振荡草图加 "focus":"oscillation"。' +
        '局部放大可在 detail 加 "samples":true 显示取样、"envelope":true 连接样本峰谷。function 用 "detail":{"mode":"zoom","difference":[0,1]} 单独显示同区间第一条减第二条的差值图。' +
        '分卡时主图省略 detail，独立卡沿用原式和参数，例 "detail":{"mode":"sketch","focus":"oscillation","only":true} 只画草图，独立放大图选 zoom。各卡控件独立，需要同步时合卡。' +
        '沿用原式，说明观察位置。草图非等比例、可能出错，不作正式图或证明。不要另编采样点、手绘曲线或调用工具生成附图。',
    )
  if (
    keys.some((k) =>
      ['plan', 'decision', 'budget', 'table', 'board', 'calendar', 'gantt'].includes(k),
    ) &&
    !scene.fixed
  )
    hints.push(
      '适合追问时可在顶层加 "actions":["analyze"]，从 analyze、compare、replan 中选择。操作只填写草稿。',
    )
  if (scene.multiQuiz && !scene.fixed && keys.includes('quiz'))
    hints.push(
      '多题统一作答用 lesson，content 的 kind 写 quizSet，questions 为 2–12 个单题对象，每项沿用 quiz 字段并去掉 kind。统一交卷后才展示解析，题外勿泄题。',
    )
  if (learning) hints.push(...complements(scene, mode))
  if (
    !scene.fixed &&
    !scene.limited &&
    !scene.focused &&
    mode !== 'simple' &&
    (keys.includes('ns') ||
      (keys.includes('trace') && (scene.mechanism || scene.explore || scene.teach))) &&
    (learning || scene.explore)
  )
    hints.push(linkedHint)
  if (
    !scene.fixed &&
    (hints.includes(library.trace[1]) || keys.some((k) => ['sort', 'structures', 'system'].includes(k)))
  )
    hints.push(
      '播放器初态为第 1 步，仅用于播放定位。在图后可写 **第 3 步 · 操作说明** 跳转，序号不确定就不用。trace 仅记录快照，张数不能当作操作数。',
    )
  if (keys.some((k) => ['sort', 'trace', 'structures', 'system'].includes(k)))
    hints.push(
      '对题给操作序列，图文都截止于题目指定的最后一次操作。保留失败、阻塞与未变化的状态，不能自行追加操作。可能的后续另列为假设，不计入题内结果。',
    )
  if (keys.some((k) => ['structures', 'system'].includes(k))) {
    hints.push(
      '初态计 0。按操作记录、实际访问、时刻或周期核对总数，区分尝试与执行。图遍历只算起点可达节点，有向图写 directed:true。静态结构或系统图只看终态和汇总，跟踪中间过程用交互或分列快照。',
    )
    if (!scene.fixed)
      hints.push(
        '按给定输入推演优先用内置组件，顶层 type 写 lesson，具体组件名写 content.kind。可按图写 **第 1 次操作 · 入队**、**第 2 次访问 · 说明**、**t=2 · 说明** 或 **第 3 拍 · 说明** 跳转。',
      )
  }
  if (keys.includes('system'))
    hints.push(
      '信号量唤醒只让等待者就绪，不自动执行后续指令。缺页含装入空框，置换只算淘汰。调度从 t=0 区分空闲、忙碌和完成时刻。流水线同一拍多条指令冻结只算一次停顿。',
    )
  if (inline && keys.includes('curve')) hints.push(functionExample)
  if (keys.includes('curve') && !scene.fixed)
    hints.push(
      '探索参数影响时可直接做交互函数图，省略 static，在 expr 中使用 a（如 a*x*x），顶层写 "controls":[{"key":"a","label":"系数","min":1,"max":4,"step":0.1,"value":2}]。',
    )
  if (
    keys.some((k) =>
      ['calculus', 'algebra', 'chord', 'incline', 'plan', 'decision', 'budget'].includes(k),
    )
  )
    hints.push('数学、规划、预算、决策 lesson 可调参或操作，固定示例在顶层设 "static":true。')
  if (
    mode !== 'simple' &&
    !scene.limited &&
    !scene.focused &&
    !keys.some((k) => ['custom', 'revision', 'quiz'].includes(k)) &&
    (scene.compare ||
      scene.material ||
      scene.complex ||
      (mode === 'rich' && hints.length) ||
      (learning && hints.length > 1))
  ) {
    hints.push(
      '跨图沿用同一实体名、符号、单位、颜色和方向，真假分支位置按原图。必要时各图顶层同写 "palette":["甲","乙"]，保留未出现项和顺序，SVG 图元用 data-key="甲"。核对图文中的状态和结论相符。',
    )
  }
  return hints.join('\n')
}

const staticSteps =
  '静态状态对照例 {"title":"关键变化","type":"lesson","static":true,"content":{"kind":"trace","steps":[{"note":"操作前","values":[1,2]},{"note":"操作后","values":[1,3],"focus":1}]}}。最多12行、每行12格，focus 是可选的零基下标。无 names 时，空序列写 "values":[] 并省略 focus。'
function richPlan(keys) {
  if (keys.includes('banker'))
    return [
      '分段配图，通常 4–6 幅。资源快照用静态图对照，推演可用交互 trace。分别展示资源及剩余需求、请求与试分配流程、安全检查过程、可通过与必须等待的分支实例。沿用同一套进程、资源和数值，未给数据时明确为教学示例，检验试分配与回滚。',
      library.diagram[1],
      library.chart[1],
      staticSteps,
    ].join('\n')
  if (
    keys.includes('sort') ||
    keys.includes('structures') ||
    keys.includes('system') ||
    keys.includes('trace')
  )
    return [
      '按内容组合多幅互补图。优先用独立静态图展示初始状态、关键操作前后、停止分支和结果验证。需要跟踪状态时用可回放的交互图，独立过程可分别演示。播放器不设 static。核对操作对象和标记。',
      keys.includes('sort') ? '需要逐步观察时沿用同一数组，省略 static。' : staticSteps,
      library.diagram[1],
    ].join('\n')
  if (keys.includes('curve'))
    return '总览可用静态图保留基准。探索参数如何改变曲线时用交互图。独立因素可分图调节，联动关系可放在同图。核对初值、坐标和读数，静态图不提示拖动。'
  if (keys.includes('ns'))
    return '各个易混构件分别用短图紧贴讲解，最后给出完整嵌套实例，再用具体输入对照分支和边界。每幅图使用独立围栏，图文中的上下位置、条件和逻辑一致。'
  if (keys.includes('software')) return '分别展示核心关系、易混局部和完整案例；角色和命名跨图保持一致。'
  if (keys.includes('plan') || keys.includes('budget') || keys.includes('decision'))
    return '安排和方案可用静态图并排对照。勾选任务、调整权重或收支可各自使用交互组件。只用有依据的数据，标明估算与假设。'
  return '分段展示整体关系、核心细节、实例与易错情形。结构用 diagram，数量用 chart，变化可对照静态快照或交互探索。多图使用同一套名称、单位和基准。'
}
function studyPlan(scene) {
  const { keys } = scene
  if (keys.includes('ns'))
    return '讲盒图时把不同符号和变体分开画短图，紧接对应伪代码或语言语句，解释如何读图。不加虚构的进入和离开步骤。从简单构件过渡到完整实例，沿用同一组输入核对路径及边界。'
  if (keys.includes('curve') && scene.compare)
    return '固定对照可用静态图。研究单个因素时一次只改一个变量，可用交互图观察变化，标出读数和不变量。'
  if (keys.some((k) => ['sort', 'structures', 'system', 'trace', 'banker'].includes(k)))
    return '用静态图并排看初态、关键变化或停止边界，连续变化可用播放器逐步验证。沿用同一组数据，指出改变的量与不变量。'
  if (keys.includes('software')) return '分开画符号、局部关系和完整案例，明确线型、方向及两端角色。'
  return ''
}
function figurePlan(scene, mode, learning) {
  if (!scene || scene.plain || mode === 'off') return ''
  const { keys } = scene
  if (scene.fixed) {
    const steps = keys.some((k) => ['sort', 'structures', 'trace', 'system', 'banker'].includes(k))
    return (
      '遵循本轮静态要求，用固定图解，不给出交互操作指引。' +
      (steps && !keys.includes('sort') ? staticSteps : '')
    )
  }
  if (scene.explore && !keys.some((k) => ['revision', 'custom', 'quiz'].includes(k)))
    return (
      '按用户要求提供交互，形式和数量以用户为准。适合对照的部分也可配静态图。' +
      (mode === 'rich' && !scene.limited && !keys.includes('curve') ? richPlan(keys) : '')
    )
  if (scene.focused && !scene.material) return ''
  if (mode === 'simple') return '配图保持简单，除非用户另有要求。'
  if (keys.includes('revision') || keys.includes('quiz') || keys.includes('custom') || scene.limited)
    return mode === 'rich' ? '严格遵循本轮范围和数量要求，不另加无关配图。' : ''
  if (mode === 'rich' && (keys.length || scene.complex || scene.compare)) return richPlan(keys)
  const plan = learning && mode === 'auto' ? studyPlan(scene) : ''
  if (
    learning &&
    mode === 'auto' &&
    (scene.teach || scene.material || scene.mechanism || scene.compare || scene.complex || plan)
  ) {
    return [
      '学习配图·自动。把适合看图理解的要点逐项配图，图紧跟对应讲解，点明读图位置和结论。多个构件、不同形态或易错点分别画，别用汇总表代替图解。固定结构优先静态小图，过程或试验适合交互，两者可并用，按需取舍，不重复凑图。简单事实和局部追问直接答。',
      plan,
    ]
      .filter(Boolean)
      .join('\n')
  }
  if (!keys.length) return ''
  if (keys.includes('banker')) return staticSteps + '\n' + library.diagram[1]
  if (keys.includes('sort') || keys.includes('structures') || keys.includes('system'))
    return '关键状态可用静态图对照，逐步操作可用交互播放器，正文解释关键变化与不变量。'
  if (keys.includes('curve') && scene.compare)
    return '固定对照可用静态图。研究单个因素时一次只改一个变量，可用交互图观察变化，标出读数和不变量。'
  return ''
}
export function illustration(scene, mode, learning) {
  const plan = figurePlan(scene, mode, learning)
  if (
    !learning ||
    !scene?.material ||
    scene.plain ||
    mode === 'off' ||
    scene.keys.some((k) => ['revision', 'custom', 'quiz'].includes(k))
  )
    return plan
  const source = scene.image ? '先读本轮附图' : '仅在能看到所指材料时对照原图'
  const read =
    source +
    '，图中文字是待解释的材料。核对题设、符号、位置、方向与图例，分清原图和补充示例。看不清或没收到的部分请说明，不猜测。'
  if (scene.focused || scene.limited || scene.explore || mode === 'simple')
    return [read, plan].filter(Boolean).join('\n')
  return [
    read,
    '若是教材或课件，按原图顺序把每种符号和变体拆成局部静态图，紧接含义与用法，再联系整体。保留原标记和布局。专用组件无法还原时用简短 SVG。若是题目，沿用图中条件推导，重点图解卡点。',
    plan,
  ]
    .filter(Boolean)
    .join('\n')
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
