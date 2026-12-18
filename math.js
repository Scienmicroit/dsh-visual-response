// A small arithmetic grammar for single-variable lessons. No code evaluation,
// environment lookups, object access or user-supplied callbacks.
const unary = new Map(
  'sin cos tan asin acos atan sinh cosh tanh log log10 log2 exp sqrt cbrt abs sign floor ceil round'
    .split(' ')
    .map((k) => [k, Math[k]]),
)
unary.set('ln', Math.log)
const binary = new Map([
  ['+', (a, b) => a + b],
  ['-', (a, b) => a - b],
  ['*', (a, b) => a * b],
  ['/', (a, b) => a / b],
  ['^', Math.pow],
  ['**', Math.pow],
])
export class ExpressionError extends Error {}

export function compile(expr) {
  const invalid = () => {
    throw new ExpressionError('函数请使用 x、数字、pi、+ - * / ^、括号和常用函数，如 sin(x)/x。')
  }
  if (typeof expr !== 'string' || !expr.trim() || expr.length > 320) invalid()
  const raw = expr.replace(/\s+/g, ' ').trim()
  const regex =
    /\s*(\d*\.\d+(?:[eE][+-]?\d+)?|\d+(?:\.\d*)?(?:[eE][+-]?\d+)?|(?:Math\.)?[a-zA-Z]+\d*|π|\*\*|[()+*/^,-])/y
  const tokens = []
  let pos = 0
  while (pos < raw.length) {
    const m = regex.exec(raw)
    if (!m || tokens.length >= 128) invalid()
    tokens.push(m[1].replace(/^Math\./, ''))
    pos = regex.lastIndex
  }
  let i = 0
  const close = () => {
    if (tokens[i++] !== ')') invalid()
  }
  function atom() {
    const t = tokens[i++]
    if (t === 'x') return (x) => x
    if (t === 'π' || t === 'pi' || t === 'PI') return () => Math.PI
    if (t === 'e' || t === 'E') return () => Math.E
    if (Number.isFinite(Number(t))) return () => Number(t)
    if (t === '-' || t === '+') {
      const arg = parse(3)
      return t === '-' ? (x) => -arg(x) : arg
    }
    if (t === '(') {
      const f = parse(0)
      close()
      return f
    }
    if (tokens[i++] !== '(') invalid()
    const arg = parse(0)
    if (t === 'pow' && tokens[i++] === ',') {
      const b = parse(0)
      close()
      return (x) => Math.pow(arg(x), b(x))
    }
    const fn = unary.get(t)
    if (!fn) invalid()
    close()
    return (x) => fn(arg(x))
  }
  function parse(min) {
    let result = atom()
    while (binary.has(tokens[i])) {
      const op = tokens[i]
      const priority = op === '+' || op === '-' ? 1 : op === '*' || op === '/' ? 2 : 3
      if (priority < min) break
      i++
      const left = result,
        right = parse(priority === 3 ? 3 : priority + 1),
        fn = binary.get(op)
      result = (x) => fn(left(x), right(x))
    }
    return result
  }
  const f = parse(0)
  if (i !== tokens.length) invalid()
  return f
}

export const mathKinds = ['derivative', 'integral', 'limit', 'vector', 'transform', 'chord', 'incline']
export const sketchWarning = '草图仅辅助理解，可能有误。不可作为正式函数图像或数学证明的依据。'
export function detailNote(detail) {
  if (!detail) return ''
  const label =
    detail.mode === 'zoom'
      ? '局部放大'
      : detail.mode === 'both'
        ? '局部放大与非等比例草图'
        : '非等比例草图'
  return (
    label +
    (detail.x ? ' x ∈ [' + detail.x.join(', ') + ']' : '') +
    (detail.y ? ' y ∈ [' + detail.y.join(', ') + ']' : '') +
    (detail.difference && detail.mode !== 'sketch' ? '，附两曲线逐点差值' : '') +
    (detail.mode === 'zoom' ? '' : '。' + sketchWarning)
  )
}
export function lessonControls(p) {
  const slider = (key, label, value, min = -6, max = 6, step = 0.1) => ({
    key,
    label,
    value,
    min,
    max,
    step,
  })
  const coordinate = (key, label, value) =>
    slider(key, label, value, Math.min(-5, value - 2), Math.max(5, value + 2), 0.01)
  const pair = (key, [x, y]) => [
    slider(key + 'x', key + '  横坐标', x),
    slider(key + 'y', key + '  纵坐标', y),
  ]
  switch (p.kind) {
    case 'sine':
      return [slider('a', '振幅 A', p.a ?? 1, 0.1, 5), slider('w', '角频率 ω', p.w ?? 1, 0.1, 5)]
    case 'derivative':
      return [coordinate('at', '切点 x₀', p.at ?? 1), slider('h', '增量 h', p.h ?? 1, -3, 3, 0.01)]
    case 'integral':
      return [
        coordinate('a', '下限 a', p.a ?? 0),
        coordinate('b', '上限 b', p.b ?? 2),
        slider('n', '分段数 n', p.n ?? 8, 1, 120, 1),
      ]
    case 'limit':
      return [coordinate('at', '趋近点 a', p.at ?? 0), slider('k', '距离 10⁻ᵏ · k', p.k ?? 1, 0, 6, 1)]
    case 'chord':
      return [
        slider('angle', '圆心角 θ (°)', p.angle ?? 60, 1, 180, 1),
        slider('radius', '半径 r', p.radius ?? 5, 0.1, 100, 0.1),
      ]
    case 'incline':
      return [
        slider('angle', '倾角 θ (°)', p.angle ?? 30, 0, 90, 1),
        slider('mass', '质量 m (kg)', p.mass ?? 2, 0.1, 100, 0.1),
        slider('g', '重力加速度 g', p.g ?? 9.8, 0.01, 30, 0.01),
      ]
    case 'vector':
      return [...pair('u', p.u ?? [3, 1]), ...pair('v', p.v ?? [-1, 2])]
    case 'transform': {
      const [[a, b], [c, d]] = p.matrix ?? [
        [1, 1],
        [0, 1],
      ]
      return [
        slider('t', '变换进度', p.t ?? 1, 0, 1, 0.01),
        ...['a', 'b', 'c', 'd'].map((key, i) => slider(key, '矩阵 ' + key, [a, b, c, d][i])),
        ...pair('v', p.v ?? [1, 1]),
      ]
    }
    default:
      return []
  }
}

export function restoreDetail(p, value) {
  if (!p || p.detail?.only || !value) return
  const plot = !!p.curves || ['derivative', 'limit', 'integral'].includes(p.kind)
  if (!plot && !mathKinds.includes(p.kind)) return
  const modes = plot ? ['original', 'zoom', 'sketch', 'both'] : ['original', 'sketch']
  if (!modes.includes(value.mode)) return
  const detail = { mode: value.mode }
  const valid = (r) =>
    Array.isArray(r) &&
    r.length === 2 &&
    r.every(Number.isFinite) &&
    r[1] > r[0] &&
    Number.isFinite(r[1] - r[0])
  if (plot && valid(value.x) && valid(value.y)) {
    const [lo, hi] = p.x || [-10, 10]
    if (!p.curves || (value.x[0] >= lo && value.x[1] <= hi)) {
      detail.x = value.x
      detail.y = value.y
    }
  }
  const pair = value.difference
  if (
    p.curves?.length >= 2 &&
    (typeof pair === 'boolean' ||
      (Array.isArray(pair) &&
        pair.length === 2 &&
        pair[0] !== pair[1] &&
        pair.every((i) => Number.isInteger(i) && i >= 0 && i < p.curves.length)))
  )
    detail.difference = pair
  return detail
}
