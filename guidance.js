import { inlineEN, toolEN, depthEN, preferencesEN, rolesZH, rolesEN } from './locale/prompts.js'
// Keep the stable prefix cacheable. Component instructions are added on demand
// as a short runtime context. Never interpolate input into these instructions.
export const inlineGuidance = [
  '## 对话内可视化（visualize）',
  '正文与图中文字遵循用户的语言要求，默认跟随本轮提问。保留 JSON 字段名和枚举。每幅图顶层写 language，中文为 "zh"，英文为 "en"。',
  '先在正文回答。可图文并茂。逐图判断，固定关系与并排比较优先静态图，探索变量、回放过程或练习适合交互演示。两种形式可单用或混用。闲聊、简单事实和纯文字要求直接答。勿编造数据。',
  '多图自主决定分卡或合卡。讲解目标不同、标注拥挤或需要看清细节时优先分卡，每卡用独立的 dsh-visual 代码块，穿插在相应段落。共用控件或同轴对照更清楚时可合卡。用户指定的布局优先。',
  '内置图紧跟对应段落，代码块首行完整写 ```dsh-visual，下一行写一个 JSON，末行写 ```。无需调用工具或 ID。顶层依次写 title、type、可选参数、content。board、drawing、lesson、chart、function 的 content 用对象，diagram (Mermaid)、formula (KaTeX)、svg (原创简图)、surface (Math 表达式) 用字符串。静态 chart/function 在顶层设 "static":true 且省略 controls。交互图省略 static。',
  '图中文字按可用空间和语义自主决定是否及在哪里换行。横排过宽就分行，竖排过高就换列，保留完整术语、公式和编号。Mermaid 标签内用 <br/>，普通文本框用 JSON 的 \\n。',
  '内置播放器自动生成步骤和控件。不为绘图搜索、运行脚本、委派或读取指定资料以外的文件。',
].join('\n')
export const functionExample = [
  '```dsh-visual',
  '{"title":"曲线对比","type":"function","static":true,"content":{"x":[-2,2],"curves":[{"name":"基准","expr":"x*x"},{"name":"变换","expr":"2*x*x"}]}}',
  '```',
].join('\n')
export const visualGuidance =
  inlineGuidance +
  '\n格式示例，按实际问题替换。\n' +
  functionExample +
  '\n' +
  '仅修订已有图或内置图无法表达的自定义程序才调用 visualize，按报错修正后重试 visualize，成功时只引用一次返回的 ID 围栏。'
export function guidanceForPreference(base, selected, en = false) {
  if (en) {
    if (selected === 'off') return preferencesEN.off
    return [base, preferencesEN[selected]].filter(Boolean).join('\n')
  }
  if (selected === 'off')
    return '当前会话已关闭可视化回答。用 Markdown 回答，不调用 visualize，不输出 dsh-visual 围栏或改用其他工具绘图。'
  if (selected === 'rich')
    return (
      base +
      '\n当前会话选择「图文并茂」。主动把能画的主要知识点分别画出来，分段穿插独立 dsh-visual 图卡。多环节讲解通常 3–5 幅，复杂主题可更多。按各段的理解难点自主选择图形和数量。快照便于对照，动手试验能揭示变化时主动提供交互。独立问题可分别交互，不限交互图数量和占比。表格和代码不替代图。短答按需，用户指定的形式与数量优先，不重复凑图。'
    )
  if (selected === 'simple')
    return base + '\n当前会话选择「简洁」。优先文字，按需配简明图解，形式服从用户要求。'
  return base
}

const responseDepth = {
  brief: '回答详尽度「简短」。直答要点，保留必要条件和一条关键依据。',
  normal: '回答详尽度「适中」。给出结论及关键解释，用一个有代表性的例子或步骤，省去重复总结。',
  detailed:
    '回答详尽度「详尽」。正文先直答，再写清依据、关键步骤及原因，带入具体例子，核对结果和易错边界。图旁说明怎么看、得到什么结论。无需在正文复述内部思考。',
}
export function detailGuidance(value, en = false) {
  if (en)
    return Object.hasOwn(depthEN, value)
      ? depthEN[value] + ' Depth and visuals are independent. The current request takes precedence.'
      : ''
  return Object.hasOwn(responseDepth, value)
    ? responseDepth[value] + ' 详略只控制最终正文，配图偏好独立，本轮明确要求优先。'
    : ''
}

export function instructions(scene, preset, inline, toolText, mode, detail) {
  const en = !!scene?.english
  const roles = en ? rolesEN : rolesZH
  const base = inline ? (en ? inlineEN : inlineGuidance) : en ? toolEN : toolText
  return [
    Object.hasOwn(roles, preset) && roles[preset],
    guidanceForPreference(base, mode, en),
    detailGuidance(detail, en),
  ]
    .filter(Boolean)
    .join('\n')
}

// Only vetted constants and language codes enter the context.
export function turnLanguage(scene, mode) {
  if (mode === 'off') return ''
  const en = scene.english
  const lang = scene.chartLanguage ?? (en ? 'en' : 'zh')
  if (!en && !scene.explicitLanguage && lang === 'zh') return ''
  const visual = !scene.plain
  const hint = en
    ? 'Answer in English unless the user requests otherwise. Examples illustrate syntax only.'
    : scene.explicitLanguage
      ? '按要求用中文作答。'
      : ''
  const card = !visual
    ? ''
    : en
      ? 'Use ' +
        (lang === 'en' ? 'English' : 'Chinese') +
        ' for chart labels and titles. Include top-level "language":"' +
        lang +
        '" in each inline dsh-visual object.'
      : '图题和图中文字用' +
        (lang === 'zh' ? '中文' : '英文') +
        '，每幅图顶层写 "language":"' +
        lang +
        '"。'
  const playback =
    en &&
    visual &&
    mode === 'rich' &&
    !scene.limited &&
    !scene.fixed &&
    !scene.focused &&
    scene.keys.some((k) => ['sort', 'trace', 'system', 'structures'].includes(k))
      ? 'For state changes, prefer a lesson with the given data. Choose a snapshot or playback as useful.'
      : ''
  return [hint, card, playback].filter(Boolean).join(' ')
}
