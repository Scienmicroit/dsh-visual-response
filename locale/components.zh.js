export const hints = {
  ipo: '输入处理输出图可用 drawing，content 如 {"kind":"ipo","input":["数量","单价"],"process":["计算乘积"],"output":["金额"]}，无需坐标。',
  brace:
    '层级、分类、模块或 Warnier 图优先用 drawing，content 如 {"kind":"group","root":{"label":"订单","children":["日期",{"label":"明细","repeat":"1..n","children":["单价","数量"]}]}}。子项可递归，择一组加 choice:true，最多 48 项、6 层。特殊排版可用 SVG，分组花括号各用一条独立的无填充 SVG 曲线路径。先排子项，再从内向外画花括号，两端包住整组及嵌套子项，尖端对准父项文字中心。',
  svg: `局部图可写 {"title":"符号","type":"svg","content":"<svg viewBox='0 0 300 90'><rect x='5' y='5' width='290' height='80' fill='none' stroke='currentColor'/><text x='150' y='50' text-anchor='middle' fill='currentColor'>A</text></svg>"}。线或路径可用 data-arrow="end" 或 "both"，普通 text 在断点用 <br/>，横排向下换行，竖排用 writing-mode="vertical-rl" 向左换列或 "vertical-lr" 向右换列。多行多列要给边框留足空间。用短标签、留边和对比色，核对方向，勿用滤镜、脚本和外链。`,
  map: '地图用 board，content 如 {"items":[{"kind":"map","route":true,"points":[{"name":"巴黎","lat":48.86,"lon":2.35,"note":"起点"},{"name":"伦敦","lat":51.51,"lon":-0.13}]}]}。1–24 个已知坐标，lat 纬度、lon 经度。route 只按顺序示意连线，默认关闭。无可靠坐标改用日程或路线说明。不要推断私人地址。',
  gantt:
    '项目排期用 board，content 如 {"items":[{"kind":"gantt","tasks":[{"name":"设计","start":"2026-05-01","end":"2026-05-03","progress":30}]}]}。起止日期均包含，可省略完成百分比 progress，最多 48 项。',
  calendar:
    '按日期分组的日程用 board，content 如 {"items":[{"kind":"calendar","events":[{"name":"评审","date":"2026-05-01","start":"10:00","end":"11:30"}]}]}。全天省略时间，最多 48 项，勾选仅在图内生效。未给日期且无法推断时用 plan。多个 board 组件可放进同一 items 数组。',
  table:
    '需要排序、筛选或导出 CSV 时选 board，content 如 {"items":[{"kind":"table","columns":["名称","数量"],"rows":[["甲",2],["乙",1]]}]}。最多 12 列 200 行，行列对齐，数字写数值，单位放列名。无需操作的简单表格可直接写 Markdown。',
  board:
    '指标和方案对照用 board，content 如 {"columns":2,"items":[{"kind":"metric","label":"订单","value":15,"unit":"单","detail":"本周"},{"kind":"compare","options":[{"name":"甲","points":["轻便"]},{"name":"乙","points":["耐用"]}]}]}。items 1–12 项可单用或组合。相邻指标并排，columns 1–4。遵循原始数据，不虚构数字。',
  mechanism:
    '若切换条件看结果、分步揭示机制、对照多个状态或联动部件能帮助理解，即使用户没指定交互，也优先调用 visualize 自绘 HTML/SVG。用 type=interactive，分步设 frames（含初态），调参用 controls；content 返回图形，位置和标注共用 frame（从0起）或 s.key。单幅固定示意用 svg，只有先后关系用 drawing 的 content.paths。',
  paths:
    '解释机制先看位置和方向是否重要。若重要，按实际布局自绘 svg（content 写带 viewBox 的完整 SVG 字符串）。仅需先后或因果关系可用 {"title":"过程","type":"drawing","content":{"paths":[["起因","变化","结果"]]}}。每条路径至少两个短标签，多条路径独立排列，共≤48项。自动连线和排版。',
  drawing:
    '节点关系和流程优先用 drawing，自动布局无需坐标。content 如 {"direction":"LR","nodes":[{"id":"a","label":"收到请求","shape":"pill"},{"id":"b","label":"有效？","shape":"diamond","color":"amber"}],"edges":[["a","b","校验"]]}。direction 选 TB 或 LR。节点 shape 选 box/pill/diamond/circle/data/database，可选 vertical:true 竖排、color 选 teal/blue/green/amber/red/purple/slate。edges 可省略，每条 [起点id,终点id,可选标签]。',
  plan: '分阶段计划或待办清单用 lesson，content 如 {"kind":"plan","stages":[{"name":"第一周","tasks":["阅读","练习"]}]}。最多 12 阶段、60 个任务。可本地勾选，不代替真实日历或提醒。',
  checklist:
    '用户要在回答里直接勾选。使用可交互的 lesson（kind 为 plan），任务放入 stages 的 tasks，自动提供分组与总进度。不要加 static，不用 Markdown 复选框、表单、CSS 或自编程序代替。超过容量可分卡。',
  decision:
    '多方案取舍用 lesson，content 如 {"kind":"decision","criteria":["续航","便携"],"weights":[6,4],"options":[{"name":"甲","scores":[8,6]},{"name":"乙","scores":[7,9]}]}。2–8 个方案，1–8 个指标，权重 0–100 整数，评分 0–10 越高越好。解释评分依据，主观示例须明示，资料不足用定性比较。',
  budget:
    '可调收支用 lesson，content 如 {"kind":"budget","income":2000,"items":[["餐饮",900],["交通",200]],"unit":"元"}。最多 20 项，非负金额，最多两位小数。用用户数据；建议分配与实际支出要明确区分。收支卡显示各项占总支出的比例。问占收入比例时可用标明分母的图表或表格，列出结余。',
  sort: '排序直接写 {"title":"排序过程","type":"lesson","numbers":[3,1,2],"content":{"kind":"insertion"}}。numbers 用原题数组。插入、冒泡、选择、希尔、快速、堆、归并、基数分别为 insertion/bubble/selection/shell/quick/heap/merge/radix。逐趟对照在顶层加 "static":true（至多12个数），由插件计算，勿手写整表。核对图题与正文，初始状态、完成提示不计趟数，行数和播放步数不代表趟数。直接插入从第二个元素开始，和简单选择一样共 n−1 趟，即使未移动也计一趟。内置冒泡从左向右，第 k 趟只比较 n−k 对，跳过已归位的后缀，首次无交换的扫描计一趟后停止。希尔按增量，基数按数位。内置快排取末元枢轴，扫描到 ≤ 枢轴的元素归左，按非单元素区间的分区次数计。归并按合并次数计，均与递归层数分开。堆排序单列建堆，按取顶次数计。题设变体与内置算法不同时按题设另画。',
  structures:
    '数据结构用 lesson。二叉树 {"kind":"tree","nodes":["A","B","C",null,"D"],"order":"inorder"} 按层，preorder/inorder/postorder/level。图遍历 {"kind":"graph","nodes":["A","B"],"edges":[[0,1]],"start":0,"order":"bfs"} 或 dfs。{"kind":"stack","items":[1],"ops":[["push",3],["pop"]]}、queue 用 enqueue/dequeue、linked 用 ["insert",1,3]/["remove",0]/["find",3]。索引从 0 开始。',
  trace:
    '通用步骤回放用 lesson，省略 static，content 形如 {"kind":"trace","steps":[{"values":[1,2],"focus":0,"note":"开始","code":"i=0"},{"values":[1,3],"focus":1,"note":"更新"}]}。focus 是从 0 起的下标，每步注明变量值。用 names 数组逐一命名各步的 values，省略 legend、colors 等图表显示选项。',
  ns: '软件工程绘图形如 {"title":"示例","type":"lesson","content":{"kind":"ns","blocks":["读入",{"if":"P","then":["A"],"else":["B"]},{"while":"Q","body":["C"]}]}}。循环可写 until、for，多路用 {"switch":"x","cases":[["A",["步骤"]],["其他",["跳过"]]]}，椭圆调用用 {"call":"A"}。还原课件时 content 可加 "notation":"textbook"（左F右T、空支↓、while上左、until下右）。按原图调整 trueSide 为 left/right、labels 为真和假标签数组、empty 为 arrow/text，循环的 side 指包围线位置、label 指原文。',
  software:
    '软件工程绘图用 lesson，端点精确对应，含换行的名称也要原样引用。{"kind":"uml","classes":[{"name":"A","fields":["id"],"methods":["run()"]},{"name":"B"}],"relations":[["A","B","composition"]]} 子类→父类 inheritance，整体→部分 aggregation/composition。{"kind":"usecase","system":"商店","actors":["用户"],"cases":["买","付"],"relations":[["用户","买"],["买","付","include"]]}，extend 从扩展指向基础。{"kind":"er","notation":"chen","entities":[{"name":"甲"},{"name":"乙"}],"relations":[["甲","乙","拥有","1","N"]]} 基数按端点顺序，表结构用 table。{"kind":"dfd","external":["用户"],"processes":["处理"],"stores":["库"],"flows":[["用户","处理","表单"],["处理","库","记录"]]}。',
  banker:
    '资源分配可用 diagram 画请求流程，chart 对比各进程的资源，lesson 的 trace 展示 Work。检查 Need=Max−Allocation，按分量比较，每个可完成进程只释放一次 Allocation。区分不安全和已死锁。',
  system:
    '系统演示用 lesson，选对应 content。{"kind":"pv","initial":1,"ops":[["A","P"],["B","P"],["A","V"]]} 有符号 FIFO。{"kind":"schedule","jobs":[["A",0,4],["B",1,2]],"policy":"rr","quantum":2} 到达/时长，fcfs/sjf/srtf/rr/hrrn。{"kind":"paging","slots":3,"refs":[1,2,3,1,4],"policy":"lru"} fifo/lru/opt/clock。{"kind":"pipeline","instructions":["LW R1, 0(R2)","ADD R3, R1, R4"],"forwarding":true} 五级流水线。',
  calculus:
    '微积分用 lesson 的 content，如 {"kind":"derivative","expr":"x^2","at":1,"h":1}、{"kind":"integral","expr":"sin(x)","a":0,"b":3,"n":12} 或 {"kind":"limit","expr":"sin(x)/x","at":0,"k":1}。表达式只用 x、pi、e、+-*/^、常用函数，显式乘号。',
  chord:
    '圆的弧、弦与弓高用 lesson 如 {"kind":"chord","radius":5,"angle":60}，半径 0.1–100，圆心角 1–180 整数度。',
  incline:
    '斜面上的重力分解用 lesson 如 {"kind":"incline","angle":30,"mass":2,"g":9.8}，整数角度 0–90，质量 0.1–100 kg。仅画重力及其分量。',
  algebra:
    '线性代数用 lesson 的 content，如 {"kind":"vector","u":[3,1],"v":[-1,2]}、{"kind":"transform","matrix":[[1,1],[0,1]],"v":[1,2],"t":1} 或 {"kind":"matrix","rows":[[1,2],[3,4]]}。',
  curve:
    '曲线用 function，expr 用 Math.sin(x)、x**2 等，显式乘号。每条曲线写 name 和 expr。x 是显示区间，y 可省略，固定比较用静态图并保留基准。核对显示区间内的周期数、端点与参数为零时的特例。无需生成采样点。',
  calculate:
    '求值时优先列式、代入并核对结果和单位。多个中间数也无需逐项配图。若还要求分析规律，单独处理。',
  explain: '着重说明条件、关系和原因。可用图解呈现关键机制，勿仅把例子里的数值画成对比图。',
  compareData: '先统一单位、分母和比较基准。表格便于查精确值，图表便于看差异或构成，两者可以互补。',
  trend: '分析趋势时按原顺序检查变化方向、转折和异常，区分整体走势与首尾差值。缺失观测不当作零。',
  numericTable:
    '多组读数用简表或列式核对，可配图展示趋势或各组贡献。区分增减量与变化率，比较贡献要统一基准。单纯罗列数值无需重画。配图用内置 chart，content 必填 kind、labels、series，例如 {"kind":"bar","labels":["甲","乙"],"series":[["A",[2,5]],["B",[3,4]]]}。按题意替换，趋势用 line，不手写 SVG。',
  chart:
    '统计图直接用内置 chart，保留实际数值、负数和零，不手写 SVG 或坐标。例 {"title":"测量值变化","type":"chart","static":true,"content":{"kind":"line","labels":["0 s","1 s","2 s"],"series":[["位移",[-2,0,3]]],"unit":"m"}}。content.kind 必填，趋势 line、类别比较 bar、有效整体的占比 pie、多维雷达 radar。每组写 [名称,数值数组]，按 labels 顺序等长，多组并列在 series 内。仅 scatter 省略 labels，数据用 [x,y] 点对。bar 横向用 "orientation":"horizontal"，竖向用 "vertical"，默认自适应。需查点或切换系列时省略 static。正文核对首尾、分母、单位及差值范围，仅显示时舍入。缺数据说明缺项，勿编造。',
  decisionTree:
    '判定树优先用 diagram，标题含“决策树”或“判定树”。Mermaid 可竖排 flowchart TD 或横排 flowchart LR。条件用圆角矩形，分支标取值，短结果用圆形，如 A("天气") -->|晴| B(("出行"))。每个叶子单独用一个 ID，相同结果也不合并。程序流程图仍用菱形判断。',
  diagram:
    'diagram 的 content 为 Mermaid 字符串。流程 flowchart TD，文字加双引号如 A["调用 P(S)"] --> B{"S < 0 ?"}，分支 B -->|是| C["等待"]。时序图 sequenceDiagram 用短 ID 和别名。节点、消息和 Note 内按语义断行。长注释若会撑宽图形，优先在条件与结果间用 <br/>，如 Note over A,B: 请求已过期<br/>等待重新提交。短句可保留单行。自动配色，省略指令、样式与链接。',
  quiz: '单选题用 lesson，直接在 content 内写题目对象，不包 steps。按解题难度自行选择 grading。概念辨析或一步计算用 {"kind":"quiz","grading":"local","question":"题干","options":["甲","乙"],"answer":0,"why":"解析"}。答案只放 answer（从 0 起），解析只放 why，逐项错因只放 feedback 数组，可省略；如提供则与选项等长，正确项填空字符串。多步推导、综合分析、复杂计算用 {"kind":"quiz","grading":"chat","question":"题干","options":["甲","乙"]}，不写 answer、why、feedback，等下一轮收到选择再判定并详解。多道 chat 题按顺序各用一张题卡，统一提交后逐题判定。选项按 A 起顺序，不加字母前缀。可选 hint 不泄题，diagram 可放 ns。最后一张题卡后立即结束输出。',
  custom:
    '自绘 HTML 或定制交互用 visualize，type 为 interactive。content 仅为返回 HTML/SVG 字符串的 JS 函数体。使用 s.key、frame、t、dark，SVG 连线可设 data-arrow="end"。禁滤镜、DOM、脚本、导入、网络和定时器。表单和 style 标签无效，按钮使用 data-action 对应已声明的 controls 键和数值 data-value。无需交互时省略 controls、frames 和 static。frames 含初始帧。任务勾选用 lesson 的 plan。',
  revision:
    '仅当请求修改现有图卡时调用 visualize，传 previous（原 ID）或 previousTitle（正文图确切标题）和 patch（变更字段 JSON 字符串）。独立新图不带 previous。',
  combine: '组合时沿用同一例子的符号和数据。结构用静态图，连续变化可逐步演示。',
  selfCheck: '可自测易错点，用典型误解作干扰项，检查唯一正确选项，勿在题旁泄题。',
  linked:
    '代码联动例 {"kind":"trace","lines":["x=2","x+=1"],"names":["x"],"diagram":{"kind":"ns","blocks":["x=2","x=x+1"]},"steps":[{"line":1,"block":1,"values":[2],"note":"初值"},{"line":2,"block":2,"values":[3],"note":"加一"}]}。line 和 block 从 1 起，可重复。图块按父块、then、else、循环体顺序编号，空支不编号。无盒图时省略 diagram 和 block。每步写全变量快照，不执行代码。',
  recursion:
    '配套的拆分或分区树优先用内置静态卡，顶层 "static":true 和原数组 numbers，type 为 lesson，content 为 {"kind":"merge","view":"tree"} 或 {"kind":"quick","view":"tree"}，最多 12 个数。回放只保留 kind 和相同的原数组，省略 view、static。归并每层奇数长度左段多一个，先左后右再合并。快排末元枢轴，先左后右。正文、树和回放须按同一次运行核对，勿手画重复的拆分树。',
  sortTitle:
    '排序图题简述观察目标，计数和各趟结果由组件生成。跟踪操作和逐趟总览共用 kind、numbers。正文按实际操作编号，初态、建堆与完成说明单列，不占序号。',
  geometry:
    '仅在方向重叠、弓高或非零分量难辨时，vector、transform、chord、incline 可加 "detail":{"mode":"sketch"}。弦为直径或分量为零时直接解释，勿另画草图。草图非等比例，不能作证明。',
  zoom:
    '主图清楚就省略附图。细微、重叠或振荡难辨时，自主在 function 或微积分 lesson 的 content 中加 detail。' +
    '局部按原式重采样用 "detail":{"mode":"zoom","x":[-0.1,0.1]}，x 按题选主图区间，省略时极限跟随趋近点和 k。' +
    '拉开曲线用 {"mode":"sketch"}，放大与草图并用选 {"mode":"both"}，振荡草图加 "focus":"oscillation"。' +
    '局部放大可在 detail 加 "samples":true 显示取样、"envelope":true 连接样本峰谷。function 用 "detail":{"mode":"zoom","difference":[0,1]} 单独显示同区间第一条减第二条的差值图。' +
    '分卡时主图省略 detail，独立卡沿用原式和参数，例 "detail":{"mode":"sketch","focus":"oscillation","only":true} 只画草图，独立放大图选 zoom。各卡控件独立，需要同步时合卡。' +
    '沿用原式，说明观察位置。草图非等比例、可能出错，不作正式图或证明。不要另编采样点、手绘曲线或调用工具生成附图。',
  actions:
    '适合追问时可在顶层加 "actions":["analyze"]，从 analyze、compare、replan 中选择。操作只填写草稿。',
  quizSet:
    '多道能确定答案的单选题放在一个 lesson，content 直接写 kind:"quizSet"、layout、questions（2–12 个 quiz 对象，去掉 kind 和 grading），不用 steps。优先用 layout:"paged" 单卡逐题翻页。用户指定或需要对照阅读时可选 "vertical" 上下排列或 "horizontal" 左右排列。统一交卷后才展示解析，题卡后停止输出。',
  play: '播放器初态为第 1 步，仅用于播放定位。在图后可写 **第 3 步 · 操作说明** 跳转，序号不确定就不用。trace 仅记录快照，张数不能当作操作数。',
  last: '对题给操作序列，图文都截止于题目指定的最后一次操作。保留失败、阻塞与未变化的状态，不能自行追加操作。可能的后续另列为假设，不计入题内结果。',
  totals:
    '初态计 0。按操作记录、实际访问、时刻或周期核对总数，区分尝试与执行。图遍历只算起点可达节点，有向图写 directed:true。静态结构或系统图只看终态和汇总，跟踪中间过程用交互或分列快照。',
  links:
    '按给定输入推演优先用内置组件，顶层 type 写 lesson，具体组件名写 content.kind。可按图写 **第 1 次操作 · 入队**、**第 2 次访问 · 说明**、**t=2 · 说明** 或 **第 3 拍 · 说明** 跳转。',
  events:
    '信号量唤醒只让等待者就绪，不自动执行后续指令。缺页含装入空框，置换只算淘汰。调度从 t=0 区分空闲、忙碌和完成时刻。流水线同一拍多条指令冻结只算一次停顿。',
  slider:
    '探索参数影响时可直接做交互函数图，省略 static，在 expr 中使用 a（如 a*x*x），顶层写 "controls":[{"key":"a","label":"系数","min":1,"max":4,"step":0.1,"value":2}]。',
  fixed: '数学、规划、预算、决策 lesson 可调参或操作，固定示例在顶层设 "static":true。',
  palette:
    '跨图沿用同一实体名、符号、单位、颜色和方向，真假分支位置按原图。必要时各图顶层同写 "palette":["甲","乙"]，保留未出现项和顺序，SVG 图元用 data-key="甲"。核对图文中的状态和结论相符。',
  snapshots:
    '静态状态对照例 {"title":"关键变化","type":"lesson","static":true,"content":{"kind":"trace","steps":[{"note":"操作前","values":[1,2]},{"note":"操作后","values":[1,3],"focus":1}]}}。最多12行、每行12格，focus 是可选的零基下标。无 names 时，空序列写 "values":[] 并省略 focus。',
  bankerPlan:
    '资源快照用静态图对照，推演可用交互 trace。分别展示资源及剩余需求、请求与试分配流程、安全检查过程、可通过与必须等待的分支实例。沿用同一套进程、资源和数值，未给数据时明确为教学示例，检验试分配与回滚。',
  processPlan:
    '对照各阶段用静态总览，观察操作用交互播放器。总览和逐步演示互补时可一起用。播放器省略 static。',
  sameArray: '需要逐步观察时沿用同一数组，省略 static。',
  curvePlan:
    '总览可用静态图保留基准。探索参数如何改变曲线时用交互图。独立因素可分图调节，联动关系可放在同图。核对初值、坐标和读数，静态图不提示拖动。',
  nsPlan:
    '各个易混构件分别用短图紧贴讲解，最后给出完整嵌套实例，再用具体输入对照分支和边界。每幅图使用独立围栏，图文中的上下位置、条件和逻辑一致。',
  softwarePlan: '分别展示核心关系、易混局部和完整案例；角色和命名跨图保持一致。',
  dailyPlan:
    '安排和方案可用静态图并排对照。勾选任务、调整权重或收支可各自使用交互组件。只用有依据的数据，标明估算与假设。',
  generalPlan: '多图使用同一套名称、单位和基准。',
  nsStudy:
    '讲盒图时把不同符号和变体分开画短图，紧接对应伪代码或语言语句，解释如何读图。不加虚构的进入和离开步骤。从简单构件过渡到完整实例，沿用同一组输入核对路径及边界。',
  curveStudy:
    '固定对照可用静态图。研究单个因素时一次只改一个变量，可用交互图观察变化，标出读数和不变量。',
  processStudy:
    '用静态图并排看初态、关键变化或停止边界，连续变化可用播放器逐步验证。沿用同一组数据，指出改变的量与不变量。',
  softwareStudy: '分开画符号、局部关系和完整案例，明确线型、方向及两端角色。',
  staticOnly: '遵循本轮静态要求，用固定图解，不给出交互操作指引。',
  explore: '按用户要求提供交互，形式和数量以用户为准。适合对照的部分也可配静态图。',
  singleFigure:
    '一张图聚焦一个要点，视角互补或细节拥挤时可分图。保留全部所求和必要标注。省略装饰和多余控件。手绘用短标签和共用样式。明确要求优先。',
  multiFigure:
    '独立问题可分别配图，共用数据和控件时可合图。手绘用简短图元和共用样式，保留必要细节。遵循指定数量。',
  simpleInteraction: '控件只对应需要改变的量，不逐帧编写可计算的过程。',
  simple: '配图保持简单，除非用户另有要求。',
  limited: '严格遵循本轮范围和数量要求，不另加无关配图。',
  automatic:
    '学习配图·自动。用图帮助理解抽象概念、关键步骤和易混点，紧跟对应讲解，点明读图位置和结论。易混构件或变体可分图对照。固定结构适合静态小图，过程或试验适合交互。',
  process: '关键状态可用静态图对照，逐步操作可用交互播放器，正文解释关键变化与不变量。',
  read: '，图中文字是待解释的材料。核对题设、符号、位置、方向与图例，分清原图和补充示例。看不清或没收到的部分请说明，不猜测。',
  textbook:
    '教材或课件中的易混符号和变体可按原顺序用局部静态图解释，再联系整体。保留原标记和布局。专用组件无法还原时用简短 SVG。解题沿用图中条件，可配图展示已知关系、推导步骤或易错点。',
  material:
    '先读材料，区分求值、比较数据、解释原理和分析趋势。可用文字、公式、表格或图解，题中有数字也可直接求解。若原题明确要求作图，按指定形式画全主体，核对标注、单位和数据。',
  image: '先读本轮附图',
  source: '仅在能看到所指材料时对照原图',
}
