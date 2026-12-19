# DSH Visual Response · DSH可视化回答

**简体中文** · [English](./README.en.md)

在 DeepSeek Harness（DSH）的回答里穿插静态图、交互演示和公式。插件沿用当前会话的模型，无需另配 API 密钥。模型可以直接在正文配图，也可以调用 `visualize` 定制交互或修改已有图卡。

## 安装

在 DSH 的「插件」中从 npm 添加 [dsh-visual-response](https://www.npmjs.com/package/dsh-visual-response)，启用后重载 DSH 并新建会话。安装会同时注册「可视化对话」和「可视化学习」，保留原来的默认模式。

也可以先启动一次 DSH 完成初始化，退出桌面端后任选一种命令安装。npm 安装的是公开版本。验证本地改动时请使用实际的安装包路径。

```sh
dsh plugin --profile desktop add dsh-visual-response
dsh plugin --profile desktop add /absolute/path/dsh-visual-response-1.3.0.tgz
```

## 使用

在发送第一条消息前选择模式，像平常一样提问。

| 模式 | 适用场景 | 示例 |
| --- | --- | --- |
| 标准及其他已有模式 | 保留原有工具和权限，允许绘图时可按需配图 | 这几组实验数据有什么趋势？ |
| 可视化对话 | 日常问答、计划、决策和数据比较 | 通勤时间和预算都有限，这三个方案怎么选？ |
| 可视化学习 | 分步讲解、例题、预测和练习 | 为什么页面缺页了，却没有淘汰旧页？ |

菜单、控件和两个模式的默认名称与简介跟随 DSH 界面切换中英文，其他语言回退到英文。自定义名称保持不变。若 DSH 版本不支持切换模式名称，将显示安装时的名称。

回答和配图默认跟随提问语言，也可以分别指定，例如「用中文讲解插入排序，图表用英文」。切换界面语言不会翻译历史回答和图中文字。已标记语言的图卡保留原讲解语言，未标记的内置讲解跟随界面。

点击输入区的折线图按钮调整「当前会话」或「全局默认」，设置从下次请求生效。

插件会根据当前模式的工具权限和提示词配置判断是否显示按钮。切换到不支持配图的模式时，按钮自动隐藏，历史图卡和已保存的偏好保留。手动关闭配图后仍可用原按钮重新开启。也可以随时在 DSH 的「设置 → 可视化偏好」调整全局默认值。遇到无法识别的自定义模式时，菜单会提示尚未确认支持情况。

PTC 模式和极简模式都支持配图偏好与回答详尽度。普通图表可以直接嵌入回答。需要调用工具时，PTC 通过 `run_code` 调用 `tools.visualize`，极简模式直接调用 `visualize`。偏好不会改变 DSH 的工具权限。

- **配图偏好**可选自动、图文并茂、简洁或关闭。模型按问题选择静态图、交互图或两者组合，可拆成多张图卡。
- **回答详尽度**控制正文长短，独立于推理强度。推理强度由 DSH 原生模型菜单管理。
- **本会话工具**可在两个新增模式中调整联网和文件只读权限，仍受 DSH 权限限制。
- 图卡可按类型播放、调参、复制文字、全屏查看或导出 PNG、离线 HTML。「追问」将当前画面信息填入输入框，由你确认发送。离线 HTML 保留导出时的界面语言和图卡支持保存的交互状态，分享前请检查输入值和作答内容。
- **互动测验**　简单题点选后在卡内显示答案和解析。复杂题会提前标明，点选即向当前会话发送“我选择B选项，请你判定我的答案”（以所选字母为准），由模型在下一轮判题，会消耗模型用量。离线 HTML 不会发送消息。成组小测统一交卷后查看解析。

## 已知限制

- **清单与递归树**　内置任务卡支持最多 12 个阶段、合计 60 项任务。普通 Markdown 复选框只读。旧自定义卡片仅在能明确识别任务分组和标签时恢复勾选。归并和快排的内置递归树与播放器共用计算过程。归并遇到奇数长度时左段多一个，快排采用末项枢轴。自由绘图与文字只能校验部分明确的步骤。

- **模型与校验**　能否选对图、图文是否吻合取决于模型。插件能校验部分结构和数值，在可明确归属的单一演示中核对部分总数。自动修复每轮最多一次。多方案比较、自由绘图或自定义代码中的结论仍需人工核实。
- **播放与计数**　初态对应第一个播放位置，已执行操作、访问数和时钟周期从 0 开始。失败或被阻塞的尝试可占一条记录。排序按算法统计趟、分区、归并等，建堆单列。通用轨迹的播放序号只表示快照位置，静态摘录不自动编排操作序号。
- **仿真范围**　排序最多 50 个数，静态总览最多 12 个。数据结构和系统仿真的静态图展示终态，长表格可能只显示末段，查看中间过程可使用交互版。图遍历只覆盖起点可达的节点。有向图建议显式写 \`directed: true\`，缺少标记时插件会参考图题。缺页包括装入空框，置换只统计淘汰。调度从时刻 0 起计算，含空闲时间。五级流水线假定顺序单发射、WB 先写、ID 后读，不模拟分支预测。
- **数据和数学图**　总量为 0 时无法计算占比。函数图使用有限采样，可能遗漏极窄变化或高频振荡。局部放大仍是数值近似，非等比例草图可能出错，不能作为正式图像或数学证明。
- **渲染与导出**　复杂图可能受屏幕宽度、字体和渲染预算影响。三维曲面需要 WebGL。自定义演示在受限的 QuickJS 环境内运行，不能直接访问浏览器或外部资源。PNG 仅保存当前画面，离线 HTML 不含 DSH 会话功能。

## 数据与记录

- 交互进度保存在当前客户端。相同会话中定义完全相同的正文图可能共用进度。清理本地存储会丢失进度，跨设备不会自动同步。
- 「可视化学习」可关闭自适应讲解或清除讲解记录。每个会话最多暂存最近 8 次作答，闲置 30 分钟或插件重启后失效。DSH 的消息历史单独保留。
- 工具生成的图卡和版本记录保存在 `$DSH_HOME/dsh-visual-response/`，默认是 `~/.dsh/dsh-visual-response/`。删除会话或卸载插件不会自动清理这些记录。迁移前请备份目录或导出 HTML，删除记录会影响历史图卡重载。

- 从「设置 → 可视化偏好 → 本地图卡存储」可查看用量。手动清理只删除超过 24 小时的插件临时图卡文件，历史图卡可无损压缩。**降级前先点「还原为 JSON」**。损坏的文件会跳过。
- 本地交互进度仅保留最近写入的 256 条，合计上限约 1 MiB。空间不足时可能淘汰旧进度，保存失败会提示，不影响历史图卡内容。
- 本机验证的 DSH 桌面端为 `0.3.0-rc.4`。插件路由依赖 DSH 的连接访问控制，请勿单独对公网暴露。缺少权限检查接口时会收紧或停用对应工具设置。
- 关系图最多 180 个可计数节点、250 条边，节点与边合计最多 360。布局设 6 秒期限，浏览器同步计算期间无法强制中断，超时结果会丢弃。超长回答的自动检查有资源上限，超过 16,000 字符或 6 幅图不会自动重发全文，可用「仅修复此图」生成追问草稿。

## 开发与测试

使用 Node.js 22 或更高版本。图卡格式见 [spec.js](spec.js)，示例见 [test/examples.js](test/examples.js)。

```sh
npm ci
npm test  # 重新构建、运行单元测试并离线试装临时包
npm run test:browser  # 需要本机 Chrome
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

以下项目为交互设计提供了参考，使用本插件无需安装它们。

- [Zephinel/dsh-intelligent-ui](https://github.com/Zephinel/dsh-intelligent-ui) — 在正文中穿插图卡，允许单个会话覆盖全局偏好。
- [rakutek/dsh-intelligent-ui](https://github.com/rakutek/dsh-intelligent-ui) — 边生成边预览图表，基于当前交互状态追问。
- [yunyv/dsh-intelligent-ui](https://github.com/yunyv/dsh-intelligent-ui) — 局部修改已有图卡，保留可回看的历史版本。
- [omdsh-dev/dsh-genui](https://github.com/omdsh-dev/dsh-genui) — 在同一轮回答中将校验错误反馈给模型，并在个别组件出错时保留可用内容。
- [solstice621/dsh-better-answer-view](https://github.com/solstice621/dsh-better-answer-view) — 按阅读顺序复制正文和图卡文字，渲染后检查并修正排版。
- [Anchorback Motion](https://github.com/Scienmicroit/anchorback-motion) — 图卡从原位展开至全屏，退出时回到原位。

## 许可证

[MIT 许可证](LICENSE) · 第三方许可及数据来源见安装包中的 `dist/THIRD-PARTY.txt`。
