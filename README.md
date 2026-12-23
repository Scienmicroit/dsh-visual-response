# DSH Visual Response · DSH 可视化回答

**简体中文** · [English](./README.en.md)　｜　**[在线体验](https://scienmicroit.github.io/dsh-visual-response/)** · [安装](#安装) · [示例](#示例) · [使用](#使用) · [已知限制](#已知限制)

[![npm 版本](https://img.shields.io/npm/v/dsh-visual-response)](https://www.npmjs.com/package/dsh-visual-response)
[![npm 月下载量](https://img.shields.io/npm/dm/dsh-visual-response)](https://www.npmjs.com/package/dsh-visual-response)
[![MIT 许可证](https://img.shields.io/badge/license-MIT-08796d)](./LICENSE)

**让 DeepSeek 画出答案。** DSH 可视化回答是 DeepSeek Harness（DSH）的插件。你可以在回答里筛选图表数据、调整方案权重、勾选项目任务、修改预算，也能分步演示算法或做一道小测。沿用当前会话的模型，无需另配 API 密钥。

[![可视化对话演示。上方切换场景，折线图对比一周的堂食和外卖订单，右侧有可复制的提问和追问。](https://raw.githubusercontent.com/Scienmicroit/dsh-visual-response/main/docs/images/gallery-zh.png)](https://scienmicroit.github.io/dsh-visual-response/#trends)

**[打开交互演示](https://scienmicroit.github.io/dsh-visual-response/#demos)**，无需安装。试着点击图例隐藏外卖订单，看看周末的增长主要来自哪个渠道。也可以从[提问示例](https://scienmicroit.github.io/dsh-visual-response/#library)中挑一个场景，换成自己的数据后在 DSH 里试试。

## 安装

在 DSH 的「插件」中从 npm 添加 [dsh-visual-response](https://www.npmjs.com/package/dsh-visual-response/v/1.5.0)，启用后重载 DSH 并新建会话。安装会同时注册「可视化对话」和「可视化学习」两个 Agent 预设模式。

或者先启动一次 DSH 完成初始化，退出桌面端后任选一种命令安装。第一条命令指定安装 1.5.0，省略版本号会安装 npm 上的最新版。验证本地改动时请使用实际的安装包路径。

```sh
dsh plugin --profile desktop add dsh-visual-response@1.5.0
dsh plugin --profile desktop add /absolute/path/dsh-visual-response-1.5.0.tgz
```

## 示例

在「可视化对话」里，把下面的示例换成自己的数据或需求。点击场景名称即可试用对应图卡。

| 场景 | 试着问 |
| --- | --- |
| [数据分析](https://scienmicroit.github.io/dsh-visual-response/#trends) | 周一到周日的堂食订单为 86、104、90、106、124、196、168 单，外卖为 64、56、106、78、96、108、92 单。画双折线图，比较工作日和周末的日均订单量。 |
| [方案比较](https://scienmicroit.github.io/dsh-visual-response/#commute) | 按省钱、省时、舒适比较骑车、地铁和打车。让我调整三项权重，看看首选怎么变。 |
| [项目清单](https://scienmicroit.github.io/dsh-visual-response/#launch) | 周五上线新版网站。按上线前、发布当天、上线后列出可勾选的任务，并显示完成进度。 |
| [日常预算](https://scienmicroit.github.io/dsh-visual-response/#budget) | 月收入 8,000 元，房租 2,800 元，餐饮 1,600 元，交通 400 元，其他支出 600 元。让我修改各项金额，查看支出占比和结余。 |

图卡生成后，可以点「追问」继续调整，例如「把两个渠道的日均订单量改成分组柱状图」。确认草稿后发送。需要分享时，可下载 PNG 或离线 HTML，内置统计图还支持导出 CSV。

在「可视化学习」里，还可以[拖动角度观察正弦曲线](https://scienmicroit.github.io/dsh-visual-response/#sine)、[逐步播放插入排序](https://scienmicroit.github.io/dsh-visual-response/#sort)、[预测二叉树的下一个结点](https://scienmicroit.github.io/dsh-visual-response/#tree)或[做一道队列小测](https://scienmicroit.github.io/dsh-visual-response/#quiz)。

<details>
<summary>查看学习模式的动图、示例提问和题卡</summary>

[![单位圆与正弦曲线联动演示。调节角度时，圆上的点与曲线上对应点始终等高。](https://raw.githubusercontent.com/Scienmicroit/dsh-visual-response/main/docs/images/sine-zh.gif)](https://scienmicroit.github.io/dsh-visual-response/#sine)

> **试着问**　为什么正弦曲线像波浪？请把单位圆和正弦曲线画在一起，让我拖动角度，观察两个点的高度。

| 逐步遍历二叉树 | 做一道小测 |
| --- | --- |
| ![二叉树中序遍历，已访问的结点高亮，底部可以切换遍历顺序。](https://raw.githubusercontent.com/Scienmicroit/dsh-visual-response/main/docs/images/tree-zh.png) | ![队列小测，选择选项后在卡内查看判定和解析。](https://raw.githubusercontent.com/Scienmicroit/dsh-visual-response/main/docs/images/quiz-zh.png) |
| 用同一棵二叉树演示前序、中序和后序遍历，让我预测下一个结点。 | 出一道关于队列先进先出的选择题，等我作答后再解释。 |

</details>

演示网站独立编写，只有示例图卡使用插件 1.5.0 渲染。示例数据固定，不调用模型。实际回答的内容和图卡样式取决于所选模型。

## 1.5.0 可能遇到的问题

- **自动补图**　模型承诺配图却漏画时，插件可能再请求一次回答，产生额外用量。检测可能误判或漏判。若仍缺图，可说明要画的内容和数据，再单独追问。
- **主题与长图**　切换主题不会重绘历史图卡。模型没有指定主题的正文图卡仍可能使用默认样式。长静态图在正文中可能只显示缩略图，点击后可全屏阅读。
- **图卡恢复**　恢复副本会占用额外空间。旧卡、缺少副本或副本校验失败的图卡可能无法恢复。若提示已从副本加载，请及时导出，原文件不会自动修复。
- **进度保存**　若提示进度暂存在当前窗口，请先检查本地存储空间，在关闭窗口前重新打开图卡以重试保存。关闭窗口后，未写入的进度可能丢失。

### 如何切换回 1.4.0

**如果以上问题经排查仍无法解决，建议切换到 [1.4.0](https://github.com/Scienmicroit/dsh-visual-response/releases/tag/v1.4.0)。** 回退后将无法使用 1.5.0 新增的主题、漏画检测和副本恢复功能。

1. 先在 1.5.0 中将重要图卡导出为离线 HTML，备份 `$DSH_HOME/dsh-visual-response/`（默认在 `~/.dsh/dsh-visual-response/`）。**1.4.0 无法读取含 `appearance` 字段的图卡**，包括正文图卡和独立记录。仍可查看导出的 HTML，或重新安装 1.5.0 后打开原会话。
2. 如有已压缩记录，在「设置 → 可视化偏好 → 图卡存储与用量」查看用量，选择「还原为 JSON」。此操作不会移除主题字段。
3. 退出 DSH 桌面端，运行以下命令后重新打开 DSH。

```sh
dsh plugin --profile desktop add dsh-visual-response@1.4.0
```

## 使用

在发送第一条消息前选择预设模式，然后发送你输入的消息。

| 模式 | 适用场景 | 示例 |
| --- | --- | --- |
| 内置的预设模式 | 保留原有工具和权限，允许绘图时可按需配图 | 这几组实验数据有什么趋势？ |
| 可视化对话 | 日常问答、计划、决策和数据比较 | 通勤时间和预算都有限，这三个方案怎么选？ |
| 可视化学习 | 分步讲解、例题、预测和练习 | 给我讲解一下，什么是银行家算法？ |

菜单、控件和两个模式的默认名称与简介跟随 DSH 界面切换中英文，其他语言回退到英文。自定义名称保持不变。若 DSH 版本不支持切换模式名称，将显示安装时的名称。

回答和配图默认跟随提问语言，也可以分别指定，例如「用中文讲解插入排序，图表用英文」。切换界面语言不会翻译历史回答和图中文字。已标记语言的图卡保留原讲解语言，未标记的内置讲解跟随界面。

点击输入区的折线图按钮调整「当前会话」或「全局默认」，设置从下次请求生效。

插件会根据当前模式的工具权限和提示词配置判断是否显示按钮。切换到不支持配图的模式时，按钮自动隐藏，历史图卡和已保存的偏好保留。手动关闭配图后仍可用原按钮重新开启。也可以随时在 DSH 的「设置」→「可视化偏好」调整全局默认值。遇到无法识别的自定义模式时，菜单会提示尚未确认支持情况。

PTC 模式和极简模式都支持配图偏好与回答详尽度。普通图表可以直接嵌入回答。需要调用工具时，PTC 通过 `run_code` 调用 `tools.visualize`，极简模式直接调用 `visualize`。偏好不会改变 DSH 的工具权限。

- **配图偏好**可选自动、图文并茂、简洁或关闭。模型按问题选择静态图、交互图或两者组合，可拆成多张图卡。
- **图卡主题**在「设置」→「可视化偏好」中选择默认、学术、教材、信息图或自动。自动模式由模型按用途选择。主题随新图保存，切换设置不会重绘历史图卡。模型省略主题的正文图卡沿用默认样式，自定义图中的指定颜色会保留。
- **回答详尽度**控制正文长短，独立于推理强度。推理强度由 DSH 原生模型菜单管理。
- **本会话工具**可在两个新增模式中调整联网和文件只读权限，仍受 DSH 权限限制。
- 图卡可按类型播放、调参、复制文字、全屏查看。在「下载」中选择 PNG 或离线 HTML，在「更多操作」中查看源码、重置或发起单图修复。同一张图再次「追问」会更新尚未编辑的追问内容。输入框有自己的草稿时，可选择追加或取消。追问需手动发送。离线 HTML 保留导出时的界面语言和图卡支持保存的交互状态，分享前请检查输入值和作答内容。
- **读图**　部分超长静态图在正文显示缩略预览，点击可全屏查看。多组折线可通过线型和标记区分。全屏默认按比例显示整张图。用「缩小」、「放大」、两者之间的滑块或触控板捏合调整大小。放大后，用滚轮上下滚动，或用触控板双指向任意方向滑动。看长图可点「适应宽度」，双击图面或点「完整显示」回到全图。三维曲面仍可拖动旋转。
- **核对数据**　内置统计图的「更多操作」→「查看数据」可以复制原始数据，「下载」→「CSV」导出所有系列，含当前隐藏的数据。自由绘制的 SVG 没有原始数据表。空图和布局提示仅供核查。
- **互动测验**　简单题点选后在卡内显示答案和解析。复杂题会提前标明，点选即向当前会话发送「我选择B选项，请你判定我的答案」（以所选字母为准），由模型在下一轮判题，会消耗模型用量。返回之前的题卡作答时会引用题干和选项以区分题目。离线 HTML 不会发送消息。成组小测统一交卷后查看解析。

## 已知限制

- **流程图**　纵向流程图的二分判断从菱形左右顶点引出，横向图从上下顶点引出。Mermaid 流程图中，普通节点的分支和汇入线可以共用一段线。计算边数时仍按原始连接关系计数。遇到回路、子图、复杂的多对多连接或单独设置了样式的边时，保留独立走线。

- **清单与递归树**　内置任务卡支持最多 12 个阶段、合计 60 项任务。普通 Markdown 复选框只读。旧自定义卡片仅在能明确识别任务分组和标签时恢复勾选。归并和快排的内置递归树与播放器共用计算过程。归并遇到奇数长度时左段多一个，快排采用末项枢轴。自由绘图与文字只能校验部分明确的步骤。

- **模型与校验**　能否选对图、图文是否吻合取决于模型。插件能校验部分结构和数值，在可明确归属的单一演示中核对部分总数。发现图卡格式错误或承诺作图却漏画时，每轮最多请求模型补救一次，可能消耗额外用量。多方案比较、自由绘图或自定义代码中的结论仍需人工核实。
- **播放与计数**　初态对应第一个播放位置，已执行操作、访问数和时钟周期从 0 开始。失败或被阻塞的尝试可占一条记录。排序按算法统计趟、分区、归并等，建堆单列。通用轨迹的播放序号只表示快照位置，静态摘录不自动编排操作序号。
- **仿真范围**　排序最多 50 个数，静态总览最多 12 个。数据结构和系统仿真的静态图展示终态，长表格可能只显示末段，查看中间过程可使用交互版。图遍历只覆盖起点可达的节点。有向图建议显式写 \`directed: true\`，缺少标记时插件会参考图题。缺页包括装入空框，置换只统计淘汰。调度从时刻 0 起计算，含空闲时间。五级流水线假定顺序单发射、WB 先写、ID 后读，不模拟分支预测。
- **数据和数学图**　总量为 0 时无法计算占比。函数图使用有限采样，可能遗漏极窄变化或高频振荡。局部放大仍是数值近似，非等比例草图可能出错，不能作为正式图像或数学证明。
- **渲染与导出**　复杂图可能受屏幕宽度、字体和渲染预算影响。三维曲面需要 WebGL。自定义演示在受限的 QuickJS 环境内运行，不能直接访问浏览器或外部资源。PNG 仅保存当前画面，离线 HTML 不含 DSH 会话功能。

## 数据与记录

- 交互进度保存在当前客户端。正文图按会话、消息和在消息中的出现位置分别保存进度。无法确定来源时不恢复旧进度。清理本地存储会丢失进度，跨设备不会自动同步。
- 「可视化学习」可关闭自适应讲解或清除讲解记录。每个会话最多暂存最近 8 次作答，闲置 30 分钟或插件重启后失效。DSH 的消息历史单独保留。
- 工具生成的图卡和版本记录保存在 `$DSH_HOME/dsh-visual-response/`，默认是 `~/.dsh/dsh-visual-response/`。删除会话或卸载插件不会自动清理这些记录。迁移前请备份目录或导出 HTML，新生成的小图卡在工具结果中保留恢复副本，较大的图卡另存压缩副本。原件缺失或损坏时，插件尝试在原会话中校验并读取副本，保留原件。旧卡和没有可用副本的图卡仍需自行备份。

- 在「设置」→「可视化偏好」→「图卡存储与用量」点击「查看用量」或「刷新用量」。正文图卡只统计 DSH 当前会话分支中可读取的回答，独立记录覆盖本机各会话的图卡文件及修订，交互进度只统计当前客户端。正文和进度显示估算值，不能与文件大小相加。悬停或聚焦问号可查看说明。
- 点击「统计全部会话」可单独统计 DSH 列出的全部本机会话，包括已归档会话和上下文压缩前的回答。分支继承的相同回答只计一次，重复绘制的图卡按出现位置计数。数据量按有效图卡源码的 UTF-8 字节数估算。无法读取或需要迁移的会话会跳过并提示数量。可随时取消，离开面板也会停止扫描。「刷新用量」不会触发全量扫描，点击「重新统计」可更新结果。
- 「存储详情」列出已压缩记录和异常文件。「压缩并清理」只无损压缩独立记录，删除超过 24 小时的图卡临时文件，跳过损坏的记录。**有已压缩的图卡时，降级前先点「还原为 JSON」**。
- 本地交互进度仅保留最近写入的 256 条，合计上限约 1 MiB。空间不足时可能淘汰旧进度，写入失败会提示，当前窗口可暂存最多 40 条有效进度。重新打开图卡时重试保存，关闭窗口后尚未写入的进度可能丢失。
- 本机验证的 DSH 桌面端为 `0.3.0-rc.4`。插件路由依赖 DSH 的连接访问控制，请勿单独对公网暴露。缺少权限检查接口时会收紧或停用对应工具设置。
- 关系图最多 180 个可计数节点、250 条边，节点与边合计最多 360。布局设 6 秒期限，浏览器同步计算期间无法强制中断，超时结果会丢弃。超长回答的自动检查有资源上限，超过 16,000 字符或 6 幅图不会自动重发全文，可用「仅修复此图」生成追问草稿。

## 开发与测试

使用 Node.js 22 或更高版本。图卡格式见 [spec.js](spec.js)，示例见 [test/examples.js](test/examples.js)。

```sh
npm ci
node site/build.mjs --page-only  # 单独预览网页，无需构建插件，打开 .local/site-preview/index.html
node site/test.mjs --page-only   # 用 Chrome 测试独立网页
npm test  # 重新构建、运行单元测试并离线试装临时包
npm run test:browser  # 需要本机 Chrome
node site/build.mjs   # 使用上一步构建的渲染器生成 .local/pages/index.html
node site/test.mjs    # 用 Chrome 验证中英文交互演示
node test/range.mjs
node test/everyday.mjs
npm run pack:local
# 以下两项需安装 DSH CLI 和 Chrome
npm run test:bundle
npm run test:host
```

## 致谢与参考

### 核心依赖与数据

感谢以下项目的维护者和贡献者。

- [Apache ECharts](https://github.com/apache/echarts) 绘制数据图表，[Mermaid](https://github.com/mermaid-js/mermaid) 渲染流程图、时序图等，[dagre-d3-es](https://github.com/tbo47/dagre-es) 为节点和连线自动布局。
- [KaTeX](https://github.com/KaTeX/KaTeX) 排版数学公式，[Three.js](https://github.com/mrdoob/three.js) 渲染三维曲面。离线地图的陆地轮廓来自 [Natural Earth](https://www.naturalearthdata.com/about/terms-of-use/) 的 1:110m 数据。
- 插件通过 [quickjs-emscripten](https://github.com/justjake/quickjs-emscripten) 在 [QuickJS](https://bellard.org/quickjs/) 中运行自定义脚本，使用 [DOMPurify](https://github.com/cure53/DOMPurify) 过滤 HTML 和 SVG，使用 [yaml](https://github.com/eemeli/yaml) 解析模式配置。

### 设计参考

以下项目为交互设计提供了参考，使用本插件无需以下项目。

- [Nagi-ovo/dsh-visualize](https://github.com/Nagi-ovo/dsh-visualize) — 漏画检测、图卡恢复、追问草稿保护和图卡主题的设计思路。
- [Zephinel/dsh-intelligent-ui](https://github.com/Zephinel/dsh-intelligent-ui) — 在正文中穿插图卡，允许单个会话覆盖全局偏好。
- [rakutek/dsh-intelligent-ui](https://github.com/rakutek/dsh-intelligent-ui) — 边生成边预览图表，基于当前交互状态追问。
- [yunyv/dsh-intelligent-ui](https://github.com/yunyv/dsh-intelligent-ui) — 局部修改已有图卡，保留可回看的历史版本。
- [omdsh-dev/dsh-genui](https://github.com/omdsh-dev/dsh-genui) — 在同一轮回答中将校验错误反馈给模型，并在个别组件出错时保留可用内容。
- [solstice621/dsh-better-answer-view](https://github.com/solstice621/dsh-better-answer-view) — 按阅读顺序复制正文和图卡文字，渲染后检查并修正排版。
- [Anchorback Motion](https://github.com/Scienmicroit/anchorback-motion) — 图卡的全屏展开与收回、缩放滑块的交互和百分比读数的按位滚动。在线演示的安装弹窗和滑块也沿用这套动效规范。

## 许可证

[MIT 许可证](LICENSE) · 第三方许可及数据来源见安装包中的 `dist/THIRD-PARTY.txt`。
