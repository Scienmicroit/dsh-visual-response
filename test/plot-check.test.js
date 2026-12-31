import test from 'node:test'
import assert from 'node:assert/strict'
import { missingPlot } from '../engine/plot-check.js'
import { problems, registerRepair } from '../repair.js'
import { inlineSpec } from '../ui/inline.js'

const svg = (body, title = '实验温度随时间变化') =>
  inlineSpec({
    title,
    type: 'svg',
    content: '<svg viewBox="0 0 960 370">' + body + '</svg>',
  })
const grid =
  '<g stroke-dasharray="3 6"><path d="M90 185 H920"/><path d="M90 85 H920"/><path d="M90 285 H920"/></g>'
const axes = '<path d="M10 10v200h400" stroke="currentColor" fill="none"/>'
const fence = (spec) =>
  [
    '\x60\x60\x60dsh-visual',
    typeof spec === 'string' ? spec : JSON.stringify(spec),
    '\x60\x60\x60',
  ].join('\n')

test('a back edge into one-time initialization requires a matching guard and update', async () => {
  const loop = (y, step = 'count -= 2') =>
    svg(
      '<path d="M60 0V30 M60 60V80"/><rect x="20" y="30" width="80" height="30"/>' +
        '<rect x="20" y="80" width="80" height="30"/><rect x="120" y="120" width="110" height="30"/>' +
        '<text x="60" y="49">count := 8</text><text x="60" y="98">count &gt; 0</text>' +
        '<text x="170" y="140">' +
        step +
        '</text>' +
        '<polyline points="170,150 170,180 260,180 260,' +
        y +
        ' 60,' +
        y +
        '" data-arrow="end"/>',
      'Countdown',
    )
  assert.match((await problems(fence(loop(12))))[0], /初始化之后/)
  const ref = 'a'.repeat(32)
  const lookup = async () => ({ spec: loop(12) })
  assert.match(
    (await problems(fence(ref), undefined, true, undefined, lookup))[0],
    /after initialization/,
  )
  for (const spec of [loop(70), loop(12, 'other++'), { ...loop(12), title: '错误示范' }])
    assert.deepEqual(await problems(fence(spec)), [])
})

test('plot audit distinguishes unfinished SVG from illustrative scaffolding across subjects', () => {
  for (const spec of [
    svg('<text>累计净现金流</text>' + grid, '项目分析'),
    svg('<defs><marker id="m"><polygon points="0,0 1,1 0,1"/></marker></defs>' + axes + grid),
    svg('<text>Plant growth over time</text>', 'Biology'),
    svg('<g opacity="0"><circle r="8"/></g>' + grid, 'Weekly sales trend'),
    svg('<line x1="4" y1="9" x2="90" y2="9" stroke-dasharray="5,5"/>', '信号强度曲线'),
    svg('<rect width="100%" height="100%" fill="white"/>' + axes, '散点图'),
  ])
    assert(missingPlot(spec), spec.title)
  for (const spec of [
    svg(grid, '光学参考线'),
    svg(axes, '空白折线图模板'),
    svg(axes, 'Plot template for a bar chart'),
    svg(grid, '暂无数据的趋势图'),
    svg(grid + '<circle cx="30" cy="40" r="2"/>'),
    svg(grid + '<rect x="24" y="60" width="12" height="50"/>'),
    svg(grid + '<path d="M1 2H60"/>'),
    svg(axes + '<path d="M2,3 h8 v10 h5 v-2"/>'),
    svg(axes + '<path d="M2 3 c1 1 2 2 3 3"/>'),
    svg(axes + '<polyline points="0,8 15,40 30,7"/>'),
    svg('<line x1="5" x2="10" y1="8" y2="16"/>'),
    svg('<g transform="rotate(15)">' + grid + '</g>'),
    inlineSpec({
      title: '零值趋势',
      type: 'chart',
      content: { kind: 'line', labels: ['日', '月'], series: [{ name: ' A', data: [0, 0] }] },
    }),
  ])
    assert(!missingPlot(spec), spec.title)
})

test('incomplete plots trigger bounded bilingual repair for inline and referenced figures', async () => {
  const spec = svg(grid, '销售趋势 private-label')
  const id = 'a'.repeat(32)
  const text = fence(spec)
  const issues = await problems(fence(svg(axes, '坐标系')) + '\n' + text)
  assert.equal(issues.length, 1)
  assert.match(issues[0], /第2幅.*chart.*line/)
  assert.doesNotMatch(issues[0], /private-label/)
  const refs = await problems(fence(id) + '\n' + fence(id), undefined, true, null, async () => ({
    spec,
  }))
  assert.equal(refs.length, 1)
  assert.match(refs[0], /Figure 1.*line chart/)
  let stop
  const messages = []
  registerRepair(
    { on: (_, fn) => (stop = fn) },
    () => true,
    () => ({ turn: 1 }),
  )
  const session = {
    surface: { nodes: [0] },
    eventAt: () => ({
      type: 'assistant/message',
      data: { turn: 1, message: { content: [{ type: 'text', text }] } },
    }),
  }
  const agent = { session, steer: (m) => messages.push(m) }
  await stop({ agent, turn: 1 })
  await stop({ agent, turn: 1 })
  assert.equal(messages.length, 1)
  assert.match(messages[0].content[0].text, /chart.*完整重发/)
})

test('a canvas and legend do not fill a chart, ambiguous dots never initiate automatic repair', () => {
  const bg = '<rect width="960" height="370" fill="white"/>'
  const dot = '<circle cx="860" cy="14" r="4"/>'
  const caption = '<text x="872" y="18">甲</text>'
  for (const decoration of [
    bg,
    bg + dot + caption,
    '<g id="legend">' + dot + caption + '</g>',
    '<g style="opacity: 0"><ellipse rx="7" ry="6"/></g>',
  ])
    assert(missingPlot(svg(decoration + axes)))
  assert(!missingPlot(svg(axes + dot + caption), { automatic: true }))
  for (const real of [
    dot,
    '<circle cx="160" cy="50" r="5"/><text x="170" y="56">甲</text>',
    '<line x1="20" x2="300" y1="40" y2="40"/>',
  ])
    assert(!missingPlot(svg(bg + axes + real)))
  assert(!missingPlot(svg(axes + bg, '零值趋势图')))
})
