import assert from 'node:assert/strict'
import test from 'node:test'
import { inlineSpec } from '../ui/inline.js'
import { figureText } from '../ui/copy-text.js'
import { sketchWarning } from '../math.js'
import { approach } from '../engine/calculus.js'
import { limitRadius } from '../engine/math-view.js'
import {
  localGrid,
  localWindow,
  localRange,
  localSegments,
  detailPlan,
  turningSamples,
} from '../engine/detail-data.js'

const curve = (detail) =>
  inlineSpec({
    title: '示例',
    type: 'function',
    static: true,
    content: { x: [-1, 1], curves: [{ name: 'f', expr: 'sin(x)' }], detail },
  })

test('copying a sketch retains the caution even when the renderer has not loaded', () => {
  for (const make of [lesson, curve]) {
    const combined = make({ mode: 'both', x: [-0.1, 0.1] })
    assert(figureText(combined).includes(sketchWarning))
    assert(!figureText(make({ mode: 'zoom' })).includes(sketchWarning))
    assert(!figureText(make(undefined)).includes(sketchWarning))
  }
})
const lesson = (detail) =>
  inlineSpec({
    title: '示例',
    type: 'lesson',
    content: { kind: 'limit', expr: 'sin(x)/x', at: 0, k: 4, detail },
  })

test('separate cards opt in per figure and cannot suppress the sketch warning', () => {
  for (const make of [curve, lesson]) {
    for (const mode of ['zoom', 'sketch', 'both']) {
      const spec = make({ mode, only: true })
      assert.equal(JSON.parse(spec.content).detail.only, true)
      assert.equal(figureText(spec).includes(sketchWarning), mode !== 'zoom')
      assert.equal(JSON.parse(make({ mode }).content).detail.only, undefined)
    }
    for (const only of [0, 1, 'true', {}, null]) assert.throws(() => make({ mode: 'both', only }))
  }
})

test('local windows resample the requested interval and follow the lesson controls', () => {
  const x = [-1e-9, 1e-9]
  assert.deepEqual(JSON.parse(curve({ mode: 'zoom', x }).content).detail.x, x)
  const p = JSON.parse(lesson({ mode: 'zoom' }).content)
  const [a, b] = localWindow(p, { at: 0, k: 5 })
  assert(Math.abs(b - 2e-5) < 1e-18 && a === -b)
  const grid = localGrid(x)
  assert(grid.length > 900 && grid[0] === x[0] && grid.at(-1) === x[1])
  assert(grid.every((v, i) => !i || v > grid[i - 1]))
  assert.deepEqual(localGrid([1, 1 + Number.EPSILON]), [])
  assert.deepEqual(localWindow({ kind: 'derivative', detail: {} }, { at: 2, h: 0 }), [1.9, 2.1])
  assert.deepEqual(localWindow({ kind: 'integral', detail: {} }, { a: 4, b: 2 }), [2.9, 3.1])
  for (const bad of [
    null,
    [],
    { mode: 'foo' },
    { mode: 'zoom', x: [0, 0] },
    { mode: 'zoom', x: [0, 2] },
    { mode: 'zoom', raw: '<script>' },
  ])
    assert.throws(() => curve(bad))
})
test('the top plot resolves narrow oscillations without losing the k=5 and k=6 distinction', () => {
  for (const at of [0, 1]) {
    const f = (x) => Math.cos((2 * Math.PI * 1e-4) / (x - at))
    for (let k = 0; k <= 6; k++) {
      const nearby = approach(f, at, k)
      const radius = limitRadius(f, at, nearby)
      assert(Math.abs(radius - 2 * 10 ** -Math.max(3, k)) < 1e-14)
      assert.equal(nearby.estimate.reason, 'unstable')
      const p = { kind: 'limit', detail: { mode: 'both', focus: 'oscillation' } }
      assert.deepEqual(detailPlan(p, { at, k }, radius).range, [at - radius / 8, at + radius / 8])
      p.detail.x = [-0.1, 0.1]
      assert.deepEqual(detailPlan(p, { at, k }, radius).range, p.detail.x)
    }
  }
  for (const f of [(x) => Math.sin(x) / x, Math.sign, Math.sqrt])
    assert.equal(limitRadius(f, 0, approach(f, 0, 4)), 2)
  for (const f of [(x) => Math.sin(1 / x), (x) => 1 / Math.abs(x)])
    assert.equal(limitRadius(f, 0, approach(f, 0, 3)), 0.002)
})

test('zoom separates invalid samples, poles and steps without cutting continuous steep lines', () => {
  const xs = localGrid([-1, 1])
  for (const fn of [(x) => Math.sin(x) / x, (x) => 1 / (x - 0.003125), (x) => Math.sign(x)]) {
    const data = xs.map(fn)
    const [a, b] = localRange([{ data }])
    const { runs, dots } = localSegments(data, b - a)
    assert(runs.length >= 2 && dots.length > 0)
    assert(!runs.some((run) => xs[run[0]] < 0 && xs[run.at(-1)] > 0))
  }
  assert.equal(
    localSegments(
      xs.map((x) => 1e8 * x),
      2e8,
    ).runs.length,
    1,
  )
  assert.equal(localRange([{ data: [null, Infinity, NaN] }]), undefined)
})

test('oscillation sketch preserves observed alternation, with no assumed wave around a gap', () => {
  const detail = { mode: 'both', focus: 'oscillation', bounds: [-1, 1] }
  const p = JSON.parse(lesson(detail).content)
  for (const k of [0, 3, 5, 6]) {
    const plan = detailPlan(p, { at: 0, k })
    assert(plan.xs.length > 0)
    for (const [i, xs] of plan.sides.entries()) {
      assert(
        xs.every((x, j) => Math.sign(x) === (i ? 1 : -1) && (!j || Math.abs(x) < Math.abs(xs[j - 1]))),
      )
      const ys = xs.map((x) => Math.cos((2 * Math.PI * 1e-4) / x))
      const picked = turningSamples(ys)
      assert(picked.length >= 5 && picked.length <= 8)
      assert(picked.every((v, j) => ys.includes(v) && (!j || v * picked[j - 1] < 0)))
      assert.deepEqual(turningSamples(xs.map((x) => 1 / x)), [])
    }
  }
  assert.deepEqual(turningSamples([1, -1, 1, null, -1, 1, -1]), [])
  assert.deepEqual(turningSamples([1, 1 + Number.EPSILON, 1, 1 + Number.EPSILON, 1]), [])
  const one = detailPlan(
    { curves: [], detail: { mode: 'sketch', focus: 'oscillation', x: [0, 0.1] } },
    {},
  )
  assert.equal(one.sides[0].length, 0)
  assert.equal(one.xs.length, 0)
  for (const bad of [
    { mode: 'zoom', focus: 'oscillation' },
    { mode: 'sketch', focus: 'oscillation', bounds: [3, 2] },
    { mode: 'sketch', focus: 'abc' },
    { mode: 'both', warning: false },
  ])
    assert.throws(() => lesson(bad))
})
