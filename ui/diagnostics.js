import { ExpressionError } from '../math.js'

// Stable identifiers across parsing, tool calls and the repair notice. Never
// interpolate the input, an exception excerpt or an untrusted key into a notice.
const issues = {
  100: [
    'content',
    '请检查内置类型、必填字段、字段类型与下标。',
    'Check built-in types, required fields, data types and indices.',
  ],
  101: ['$', 'JSON 格式有误，请检查引号、转义和括号。', 'Check JSON quoting, escapes and brackets.'],
  102: [
    'content',
    '存在不支持的字段，请移除多余字段并保留原始数据。',
    'Remove unsupported fields and keep the original data.',
  ],
  103: [
    'content.series',
    '请核对图表类型、各组数值及标签数量，每组数据应与标签一一对应。',
    'Check the chart type, series values and label counts. Match each value to its label.',
  ],
  104: [
    'content',
    '请核对表达式中的变量、滑块和函数名，例如 Math.exp(-x)。',
    'Check variables, sliders and function names, e.g. Math.exp(-x).',
  ],
  105: [
    'controls',
    '请核对滑块名称、范围、步长和初值。',
    'Check slider names, ranges, steps and defaults.',
  ],
  106: [
    'language',
    'language 只能填 "zh" 或 "en"，也可以省略。',
    'Use "zh" or "en" for language, or omit it.',
  ],
  107: [
    'content',
    '请精简关系图，移除指令、链接和点击动作，仅使用纯文本标签。',
    'Simplify the diagram and use plain text labels without directives, links or click actions.',
  ],
  108: ['content', '请使用单个带 viewBox 的纯静态 SVG。', 'Use one static SVG with a viewBox.'],
  109: [
    'content',
    '检查坐标范围，起点应小于终点。',
    'Check the axis ranges. The start must precede the end.',
  ],
  110: ['content', '请拆分过大的图卡。', 'Split the oversized figure into smaller cards.'],
  111: ['content', '正文仅支持内置图卡，请使用内置类型。', 'Use a built-in type for an inline card.'],
  112: ['content.labels', '请提供与数据对应的标签。', 'Supply a label for each value.'],
  114: [
    'appearance',
    '请使用内置图卡主题或省略该字段。',
    'Use a built-in appearance or omit this field.',
  ],
  113: ['content.series', '散点请使用成对的横纵坐标。', 'Use numeric x and y pairs for scatter points.'],
}
function issueCode(error) {
  if (Object.hasOwn(issues, error.visualCode)) return error.visualCode
  const m = error.message || ''
  if (error instanceof ExpressionError) return 104
  if (error instanceof SyntaxError || /JSON/.test(m)) return 101
  if (/Unexpected .*fields|Unexpected fields|Unknown .*property/.test(m)) return 102
  if (/Mermaid/.test(m)) return 107
  if (/Invalid appearance/.test(m)) return 114
  if (/Invalid chart language/.test(m)) return 106
  if (/Missing chart labels/.test(m)) return 112
  if (/正文仅支持|Inline figures/.test(m)) return 111
  if (/too large|过大/i.test(m)) return 110
  if (/slider|control/i.test(m)) return 105
  if (/domain|range/.test(m)) return 109
  if (/chart|series|labels/.test(m)) return 103
  if (/svg/i.test(m)) return 108
  return 100
}
export function diagnosis(error, english, forModel = false) {
  const n = issueCode(error)
  const [path, zh, en] = issues[n]
  const at = forModel && error.unknownField ? path : error.visualPath || path
  if (n === 103 && at === 'content.kind')
    return (
      'VR-103 · content.kind · ' +
      (english
        ? 'Set kind inside chart content to bar, line, pie, radar or scatter. Keep the original data. Do not switch to SVG.'
        : '请在 chart 的 content 内填写 kind，可选 bar、line、pie、radar、scatter。保留原始数据，不改用 SVG。')
    )
  if (n === 103 && at === 'content.stacked')
    return (
      'VR-103 · content.stacked · ' +
      (english ? 'Only bar accepts stacked:true.' : '仅 bar 支持 stacked:true。')
    )
  if (forModel && (n === 103 || n === 112))
    return [
      'VR-' + n,
      at,
      english
        ? 'Keep chart and content.kind. Use labels and series of [name,values] with one value per label. No missing or invented data, no SVG.'
        : '保留 chart 和 content.kind。series 各组用 [名称,数值数组]，与 labels 一一对应。勿漏项、编造或改用 SVG。',
    ].join(' · ')
  return ['VR-' + n, at, english ? en : zh].join(' · ')
}
