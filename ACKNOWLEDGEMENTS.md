# 致谢与参考 · Acknowledgements

**简体中文** · [English](#english)

## 动效规范及实现来源

[Anchorback Motion](https://github.com/Scienmicroit/anchorback-motion) 由 Scienmicroit 维护，采用 MIT 许可证。图卡的全屏展开、收回和缩放滑块交互遵循这套规范。全屏缩放和图卡参数滑块的数字滚动复用了 [v1.0.6 演示中的 MOT-003 关键帧数据](https://github.com/Scienmicroit/anchorback-motion/blob/v1.0.6/demo.html#L754-L810)，采用了 [v1.0.7 的连续读数加速规则](https://github.com/Scienmicroit/anchorback-motion/blob/v1.0.7/docs/ui-interaction/motion.md#连续快速变化)，并针对插件调整了错峰滚动和中断衔接。在线演示网站的安装弹窗和滑块也遵循这套规范。

## 设计参考

以下项目为部分交互设计提供了参考。使用本插件无需安装它们。

- [Zephinel/dsh-intelligent-ui](https://github.com/Zephinel/dsh-intelligent-ui) — 在正文中穿插图卡，允许单个会话覆盖全局偏好。
- [solstice621/dsh-better-answer-view](https://github.com/solstice621/dsh-better-answer-view) — 按阅读顺序复制正文和图卡文字，渲染后检查并修正排版。

## 核心依赖与数据

- [Apache ECharts](https://github.com/apache/echarts) 绘制数据图表，[Mermaid](https://github.com/mermaid-js/mermaid) 渲染流程图、时序图等，[dagre-d3-es](https://github.com/tbo47/dagre-es) 为节点和连线自动布局。
- [KaTeX](https://github.com/KaTeX/KaTeX) 排版数学公式，[Three.js](https://github.com/mrdoob/three.js) 渲染三维曲面。离线地图的陆地轮廓来自 [Natural Earth](https://www.naturalearthdata.com/about/terms-of-use/) 的 1:110m 数据。
- 插件通过 [quickjs-emscripten](https://github.com/justjake/quickjs-emscripten) 在 [QuickJS](https://bellard.org/quickjs/) 中运行自定义脚本，使用 [DOMPurify](https://github.com/cure53/DOMPurify) 过滤 HTML 和 SVG，使用 [yaml](https://github.com/eemeli/yaml) 解析模式配置。

第三方许可及数据来源见 npm 安装包中的 `dist/THIRD-PARTY.txt`。

---

## English

### Motion guidelines and implementation

[Anchorback Motion](https://github.com/Scienmicroit/anchorback-motion) by Scienmicroit (MIT) defines the full-screen transitions and zoom slider behavior. The zoom and parameter sliders use the [MOT-003 keyframes from the v1.0.6 demo](https://github.com/Scienmicroit/anchorback-motion/blob/v1.0.6/demo.html#L754-L810) and the [v1.0.7 rules for rapid changes](https://github.com/Scienmicroit/anchorback-motion/blob/v1.0.7/docs/ui-interaction/motion.md#连续快速变化), with adjustments for staggering and interruptions. The demo site also follows these guidelines for the installation dialog and sliders.

### Design references

These projects informed specific interactions. You can use the plugin without installing either project.

- [Zephinel/dsh-intelligent-ui](https://github.com/Zephinel/dsh-intelligent-ui) — Embedding cards in replies and overriding global preferences per conversation.
- [solstice621/dsh-better-answer-view](https://github.com/solstice621/dsh-better-answer-view) — Copying prose and card text in reading order and correcting layout problems after rendering.

### Core dependencies and data

- [Apache ECharts](https://github.com/apache/echarts) draws data charts, [Mermaid](https://github.com/mermaid-js/mermaid) renders flowcharts and sequence diagrams, and [dagre-d3-es](https://github.com/tbo47/dagre-es) lays out nodes and edges.
- [KaTeX](https://github.com/KaTeX/KaTeX) typesets equations and [Three.js](https://github.com/mrdoob/three.js) renders 3D surfaces. Offline maps use land outlines from the [Natural Earth](https://www.naturalearthdata.com/about/terms-of-use/) 1:110m dataset.
- The plugin runs custom scripts in [QuickJS](https://bellard.org/quickjs/) through [quickjs-emscripten](https://github.com/justjake/quickjs-emscripten), sanitizes HTML and SVG with [DOMPurify](https://github.com/cure53/DOMPurify), and reads preset definitions with [yaml](https://github.com/eemeli/yaml).

The npm package includes third-party license notices and data sources in `dist/THIRD-PARTY.txt`.
