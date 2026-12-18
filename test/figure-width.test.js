import test from 'node:test'
import assert from 'node:assert/strict'
import { figureWidth } from '../ui/figure-width.js'

const width = (type, content, height) => figureWidth({ type, content: JSON.stringify(content), height })
const chart = (kind, labels, groups = 1, height) =>
  width(
    'chart',
    {
      kind,
      labels,
      series: Array.from({ length: groups }, (_, i) => ({
        name: '组' + i,
        data: labels.map((_, j) => j + 1),
      })),
    },
    height,
  )

test('simple charts use less space and leave room for labels, series and taller plots', () => {
  const labels = ['甲', '乙', '丙', '丁']
  for (const kind of ['line', 'bar', 'pie', 'radar']) {
    const compact = chart(kind, labels)
    assert(compact < 600)
    assert(
      chart(
        kind,
        labels.map((label) => label + '类的完整中文标签'),
      ) > compact,
    )
    assert(chart(kind, labels, 1, 640) > compact)
  }
  assert(chart('bar', labels, 3) > 824)
  assert(chart('line', [...labels, ...labels, ...labels]) > 824)
  // Scatter series need not have the same length, or any category labels.
  const xy = { name: '一组', data: [[0, 1]] }
  const longer = { name: '另一组', data: Array.from({ length: 12 }, (_, i) => [i, i]) }
  assert(width('chart', { kind: 'scatter', labels: null, series: [xy, longer] }) > 824)
})

test('standalone boards use their actual valid cells, mixed boards keep the available space', () => {
  const metric = { kind: 'metric', label: '得分', value: 72 }
  const table = {
    kind: 'table',
    columns: ['项目', '得分'],
    rows: [
      ['语文', 91],
      ['数学', 89],
    ],
  }
  const board = (...items) => width('board', { items })
  assert(board(metric) < board(metric, metric, metric))
  assert(board(table) < 500)
  assert.equal(board({ ...table, rows: [...table.rows, [{ toString: null }, 5]] }), board(table))
  assert(board({ ...table, rows: [['这是一段比较长的课程名称，保留阅读空间', 87]] }) > board(table))
  assert.equal(board(table, metric), undefined)
  assert.equal(board(table, {}), undefined)
  const gantt = (end) => board({ kind: 'gantt', tasks: [{ name: '设计', start: '2026-12-10', end }] })
  assert(gantt('2026-12-12') < gantt('2026-12-31'))
  assert(board({ kind: 'calendar', events: [{ name: '评审', date: '2026-12-18' }] }) < 600)
})

test('respect authored SVG bounds and leave detailed plots and custom content at full width', () => {
  assert.equal(figureWidth({ type: 'svg', content: '<svg viewBox="0 0 300 180"></svg>' }), 340)
  for (const type of ['function', 'interactive']) assert.equal(figureWidth({ type }), undefined)
  const lesson = (kind, data) => figureWidth({ type: 'lesson' }, { kind, ...data })
  assert.equal(lesson('vector'), undefined)
  assert(lesson('plan', { stages: [{ name: '周末', tasks: ['看书'] }] }) < 600)
  assert(lesson('decision', { criteria: ['成本', '时间'], options: [{ name: '方案' }] }) < 600)
  assert(lesson('budget', { items: [['交通', 100]] }) < 600)
})

test('only a single standalone inset gets a compact function card', () => {
  const size = (detail) => width('function', { detail })
  for (const mode of ['zoom', 'sketch']) {
    assert.equal(size({ mode, only: true }), 574)
    assert.equal(size({ mode }), undefined)
  }
  assert.equal(size({ mode: 'both', only: true }), undefined)
  assert.equal(size({ mode: 'zoom', difference: [0, 1], only: true }), undefined)
})
