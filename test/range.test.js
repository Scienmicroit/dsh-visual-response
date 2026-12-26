import test from 'node:test'
import assert from 'node:assert/strict'
import { validate } from '../spec.js'
import { chartRanges, functionRange, splitSteps } from '../engine/range.js'

const curve = (fn) => ({
  data: Array.from({ length: 501 }, (_, i) => {
    const x = (i - 250) / 25
    const y = fn(x)
    return [x, Number.isFinite(y) ? y : null]
  }),
})
const wave = (a) => curve((x) => a * Math.sin(x))
const chart = (p) => validate({ title: '图形', type: 'chart', content: JSON.stringify(p) })
test('explicit numeric domains require two finite increasing values', () => {
  const scatter = {
    kind: 'scatter',
    series: [
      {
        name: 'a',
        data: [
          [1, 10],
          [2, 30],
        ],
      },
    ],
  }
  const line = { kind: 'line', labels: ['a', 'b'], series: [{ name: 'a', data: [10, 30] }] }
  for (const bad of [[3, 1], [0, 0], [0, '3'], null, [], [1], [1, 2, 3], [-1, Infinity]]) {
    assert.throws(() => chart({ ...line, y: bad }), /Invalid domain for y/)
    assert.throws(() => chart({ ...scatter, x: bad }), /Invalid domain for x/)
    assert.throws(() => chart({ ...scatter, y: bad }), /Invalid domain for y/)
    assert.throws(
      () =>
        validate({
          title: '函数',
          type: 'function',
          content: JSON.stringify({ curves: [{ name: 'f', expr: 'x' }], x: bad }),
        }),
      /Invalid domain for x/,
    )
  }
  assert.doesNotThrow(() => chart({ ...scatter, x: [0, 1], y: [1, 2] }))
})
test('amplitude changes fit fresh samples without overwriting the suggested range', () => {
  const y = Object.freeze([-2.6, 2.6])
  const bounds = (a) => functionRange([wave(1), wave(a), curve((x) => Math.sin(2 * x))], y)
  assert.deepEqual(bounds(2), y)
  const [min, max] = bounds(3)
  assert(min < -3 && max > 3)
  assert.deepEqual(bounds(1), y)
  assert.equal(functionRange([wave(2)], undefined), undefined)
  const root = functionRange([curve(Math.sqrt)], [-1, 2])
  assert(root[0] === -1 && root[1] > Math.sqrt(10))
  assert(functionRange([curve(() => 12)], [-1, 1])[1] > 12)
  assert(functionRange([curve((x) => x * x)], [-1, 1])[1] > 100)
})
test('finite samples around poles do not swallow other curves or bridge opposite infinities', () => {
  const y = [-3, 3]
  assert.deepEqual(functionRange([curve((x) => 1 / x)], y), y)
  const gap = curve((x) => 1 / (x - 0.01))
  const [lo, hi] = functionRange([gap, wave(5)], y)
  assert(lo < -5 && hi > 5 && hi < 6 && lo > -6)
  assert(gap.data.some(([, v]) => v === null))
  const wide = curve((x) => 1 / (x - 0.01))
  assert.deepEqual(functionRange([wide], [-1000, 1000]), [-1000, 1000])
  assert(wide.data.some(([, v]) => v === null))
  const even = curve((x) => 1 / (x - 0.02) ** 2)
  const original = even.data.slice()
  functionRange([even], [-1, 1e6])
  assert(even.data.some(([x, y]) => x === 0.02 && y === null))
  assert.deepEqual(
    even.data.filter(([, y]) => y !== null),
    original,
  )
  const ranged = functionRange([curve(Math.tan)])
  assert(ranged.every((v) => Number.isFinite(v) && Math.abs(v) < 50))
  assert(functionRange([curve((x) => 10 + 1 / x ** 2)], y)[1] > 10)
  assert.deepEqual(
    functionRange(
      [
        {
          data: [
            [0, null],
            [1, NaN],
            [2, Infinity],
            [3, -Infinity],
          ],
        },
      ],
      y,
    ),
    y,
  )
})
test('split sampled steps, preserve finite samples and continuous steep curves', () => {
  for (const fn of [Math.sign, Math.floor, (x) => 1e-9 * Math.sign(x - 0.005)]) {
    const { data } = curve(fn)
    const split = splitSteps(data)
    assert(split.length > data.length)
    assert.deepEqual(
      split.filter(([, y]) => y !== null),
      data,
    )
  }
  for (const fn of [Math.sin, (x) => x * 1e6, (x) => x * x, Math.sqrt]) {
    const { data } = curve(fn)
    assert.deepEqual(splitSteps(data), data)
  }
})
test('scatter fits both dimensions and category plots preserve real outliers', () => {
  const p = {
    kind: 'scatter',
    x: [0, 1],
    y: [-1, 1],
    series: [
      {
        data: [
          [2, 3],
          [1, 0],
        ],
      },
      { data: [[-4, -6]] },
    ],
  }
  const { x, y } = chartRanges(p)
  assert(x[0] < -4 && x[1] > 2 && y[0] < -6 && y[1] > 3)
  assert.deepEqual(p.x, [0, 1])
  assert.deepEqual(p.y, [-1, 1])
  assert.deepEqual(chartRanges({ ...p, x: undefined, y: undefined }), {})
  for (const kind of ['line', 'bar']) {
    const series = [{ data: [1, 2, 4, 1e9] }]
    const r = chartRanges({ kind, series, y: [1, 5] })
    assert.equal(r.y[0], kind === 'bar' ? 0 : 1)
    assert(r.y[1] > 1e9)
  }
  assert.deepEqual(chartRanges({ kind: 'bar', y: [-5, -1], series: [{ data: [-3, -1] }] }).y, [-5, 0])
  const stacked = chartRanges({
    kind: 'bar',
    stacked: true,
    y: [-5, 5],
    series: [{ data: [5, -4] }, { data: [3, -2] }, { data: [-1, 1] }],
  })
  assert(stacked.y[0] <= -6 && stacked.y[1] >= 8)
  for (const kind of ['pie', 'radar']) assert.deepEqual(chartRanges({ ...p, kind }), {})
})
