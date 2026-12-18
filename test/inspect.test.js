import test from 'node:test'
import assert from 'node:assert/strict'
import {
  crowding,
  localGrid,
  differenceLine,
  envelopes,
  localSegments,
  turningIndices,
} from '../engine/detail-data.js'
import { region, selection } from '../engine/inspect.js'
import { inlineSpec, savedPlot } from '../ui/inline.js'

test('crowding is local to the screen and respects gaps and isolated crossings', () => {
  const xs = Array.from({ length: 501 }, (_, i) => i / 250 - 1)
  const find = (...curves) =>
    crowding(
      xs,
      curves.map((f, index) => ({ index, data: xs.map(f) })),
      [-1, 1],
      [-1, 1],
      600,
      300,
    )
  assert.equal(
    find(
      (x) => x,
      (x) => -x,
    ),
    undefined,
  )
  assert.equal(
    find(
      (x) => x,
      (x) => x + 0.005,
    ).label,
    '曲线间距很小',
  )
  assert.equal(
    find(
      (x) => x,
      (x) => x,
    ).label,
    '取样位置重叠',
  )
  assert.equal(
    find(
      (x) => x,
      (x) => x + 10,
    ),
    undefined,
  )
  assert.equal(
    find(
      (x) => x,
      (x, i) => (i % 5 ? x : null),
    ),
    undefined,
  )
  assert.equal(find((x) => Math.sin(200 * x)).focus, 'oscillation')
  assert.equal(
    find((x) => Math.sin(2 * x)),
    undefined,
  )
})
test('range marker clips at viewport bounds; precise selection is independent of slider position', () => {
  const area = { x: [-1, 1], y: [0, 4] }
  assert.deepEqual(region(area, [-2, 0], [1, 2]), [0, 0.5, 0.5, 0.25])
  assert.equal(region(area, [2, 3]), undefined)
  const ctx = { view: { detail: { mode: 'both' }, zoom: [25, 75] }, spec: {} }
  assert.deepEqual(selection(ctx, { curves: [], x: [0, 100] }).x, [25, 75])
  Object.assign(ctx.view.detail, { x: [4, 6], y: [1, 2] })
  assert.deepEqual(selection(ctx, { curves: [], x: [0, 100] }), ctx.view.detail)
})
test('signed differences only use shared finite samples; selected pairs never silently change', () => {
  const lines = [
    { index: 0, name: 'f', data: [0, null, -2] },
    { index: 1, name: 'g', data: [1, 0, -3] },
  ]
  assert.deepEqual(differenceLine(lines, true).data, [-1, null, 1])
  assert.deepEqual(differenceLine(lines, [1, 0]).data, [1, null, -1])
  assert.equal(differenceLine(lines.slice(1), [0, 1]), undefined)
  const make = (difference) =>
    inlineSpec({
      title: '比较',
      type: 'function',
      content: {
        curves: [
          { name: 'f', expr: 'x' },
          { name: 'g', expr: 'x*x' },
        ],
        detail: { mode: 'both', difference, envelope: true, samples: true },
      },
    })
  for (const pair of [true, [1, 0]]) make(pair)
  for (const pair of [[1, 1], [1, 2], 0, '1', [-1, 1], [0, 1, 2]]) assert.throws(() => make(pair))
})
test('misplaced zoom options in model replies still produce a validated difference plot', () => {
  const curves = [
    { name: 'sin x', expr: 'Math.sin(x)' },
    { name: 'x', expr: 'x' },
  ]
  const plot = { curves, difference: [0, 1], detail: { mode: 'zoom', x: [-1, 1] } }
  const spec = { type: 'function', title: '差值曲线', content: plot }
  const saved = { ...spec, content: JSON.stringify(plot) }
  const normalized = inlineSpec(spec)
  assert.deepEqual(JSON.parse(normalized.content), {
    curves,
    detail: { ...plot.detail, difference: [0, 1] },
  })
  assert.deepEqual(savedPlot(saved), normalized)
  assert.equal(JSON.stringify(plot), saved.content)
  const read = (extra) => JSON.parse(inlineSpec({ ...spec, content: { curves, ...extra } }).content)
  assert.deepEqual(read({ difference: [1, 0], samples: true, envelope: true }).detail, {
    mode: 'zoom',
    difference: [1, 0],
    samples: true,
    envelope: true,
  })
  assert.deepEqual(read({ samples: false }), { curves })
  assert.deepEqual(
    read({ ...plot, detail: { ...plot.detail, difference: [0, 1] } }),
    JSON.parse(normalized.content),
  )
  assert.throws(() => read({ ...plot, detail: { mode: 'zoom', difference: [1, 0] } }), /冲突/)
  for (const extra of [
    { difference: [0, 4] },
    { samples: 'false' },
    { envelope: 1 },
    { detail: null },
    { detail: { mode: 'sketch' } },
  ])
    assert.throws(() => read({ ...plot, ...extra }))
})
test('sample envelopes never cross a missing run or imply peaks on monotone data', () => {
  const data = localGrid([0, 64]).map((x, i) => (i === 480 ? null : Math.sin(x)))
  const { runs } = localSegments(data, 2)
  const parts = envelopes(data, runs)
  assert.equal(parts.length, 4)
  assert.ok(parts.every((part) => part.every((i) => i < 480) || part.every((i) => i > 480)))
  assert.deepEqual(
    envelopes(
      data.map((_, i) => i),
      runs,
    ),
    [],
  )
  assert.deepEqual(turningIndices([1, -1, null, 1, -1, 1]), [])
})

import { closeup, circleModel, inclineModel } from '../engine/spatial.js'
import { restoreDetail, sketchWarning } from '../math.js'
import { figureText } from '../ui/copy-text.js'
test('chord and gravity components retain their physical identities even at the endpoints', () => {
  for (const angle of [1, 30, 90, 179, 180]) {
    const { chord, distance, rise } = circleModel({ angle, radius: 5 })
    assert(Math.abs(distance ** 2 + chord ** 2 / 4 - 25) < 1e-12)
    assert(Math.abs(distance + rise - 5) < 1e-12)
  }
  for (const angle of [0, 1, 30, 89, 90]) {
    const { weight, parallel, normal } = inclineModel({ angle, mass: 2, g: 9.8 })
    assert(Math.abs(Math.hypot(parallel, normal) - weight) < 1e-12)
    if (angle === 90) assert.equal(normal, 0)
    if (angle === 0) assert.equal(parallel, 0)
  }
  const make = (p) => inlineSpec({ type: 'lesson', title: '测试', content: p })
  for (const kind of ['incline', 'chord', 'vector', 'transform']) {
    const spec = make({ kind })
    assert(figureText(spec, { view: { detail: { mode: 'sketch' } } }).includes(sketchWarning))
    assert.throws(() => make({ kind, detail: { mode: 'zoom' } }))
  }
  for (const p of [
    { kind: 'chord', radius: 0 },
    { kind: 'incline', angle: 91 },
    { kind: 'incline', mass: -1 },
    { kind: 'chord', angle: 180.1 },
  ])
    assert.throws(() => make(p))
})
test('only validated ranges, options and modes are restored', () => {
  const p = { curves: [{}, {}], x: [-1, 1] }
  assert.equal(restoreDetail(p, { mode: 'invalid' }), undefined)
  for (const x of [
    [0, 0],
    [1, 0],
    [0, Infinity],
    [-10, 1],
    ['x', 2],
  ]) {
    assert.deepEqual(restoreDetail(p, { mode: 'zoom', x, y: [0, 1], difference: [0, 2] }), {
      mode: 'zoom',
    })
  }
  assert.deepEqual(restoreDetail(p, { mode: 'zoom', x: [0, 0.5], y: [1, 3], difference: [1, 0] }), {
    mode: 'zoom',
    x: [0, 0.5],
    y: [1, 3],
    difference: [1, 0],
  })
})

test('a vanishing feature never opens a redundant sketch', () => {
  for (const angle of [0, 30, 90])
    assert.equal(closeup({ kind: 'incline' }, { angle, mass: 2, g: 9.8 }), null)
  for (const angle of [60, 90, 180]) assert.equal(closeup({ kind: 'chord' }, { angle, radius: 5 }), null)
  assert.equal(closeup({ kind: 'chord' }, { angle: 3, radius: 5 }), '放大弓高')
  assert.equal(closeup({ kind: 'incline' }, { angle: 89, mass: 2, g: 9.8 }), '放大小分量')
})

import { detailPlan } from '../engine/detail-data.js'
test('desktop oscillation case centers the suggested range on the observed gap as the slider changes', () => {
  for (const center of [0, 0.002])
    for (const a of [0.0001, 0.0002, 0.001, 0.003]) {
      const x = [-0.005, 0.005],
        xs = Array.from({ length: 1001 }, (_, i) => -0.005 + i * 0.00001)
      const data = xs.map((v) => (v === center ? null : Math.cos((2 * Math.PI * a) / (v - center))))
      const hint = crowding(xs, [{ index: 0, data }], x, [-1.2, 1.2], 748, 260)
      const p = { x, curves: [{}] }
      const detail = selection({ view: { detail: { mode: 'both' } }, spec: {} }, p, hint)
      const plan = detailPlan({ ...p, detail }, {})
      assert.equal(plan.center, center)
      assert.ok(plan.sides.every((side) => side.length > 5))
    }
})
