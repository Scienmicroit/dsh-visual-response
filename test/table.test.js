import test from 'node:test'
import assert from 'node:assert/strict'
import { checkTable, tableData, tableState, visibleRows, exportRows } from '../table.js'

const item = {
  kind: 'table',
  columns: ['地区', '数量'],
  rows: [
    ['北京', 0],
    ['上海', null],
  ],
}
test('data table accepts named rectangular data and isolates bad rows', () => {
  assert.deepEqual(checkTable(item), [])
  const partial = tableData({
    ...item,
    rows: [...item.rows, [], [true, false], ['a', 'x'.repeat(501)], ['b', {}], null],
  })
  assert.equal(partial.issues.length, 4)
  assert.deepEqual(partial.rows, [...item.rows, [true, false]])
  for (const patch of [
    { columns: [] },
    { columns: ['a', ' a '] },
    { title: 3 },
    { columns: ['', 'b'] },
    { columns: Array.from({ length: 13 }, (_, i) => '' + i) },
    { rows: [] },
    { rows: Array(201).fill(['a', 1]) },
    {
      rows: [
        ['a', Infinity],
        ['a', {}],
        ['a', '\u0000'],
      ],
    },
    { script: 'no' },
  ])
    assert.throws(() => checkTable({ ...item, ...patch }))
})
test('table numeric and natural ordering, missing last, stable ties, filtered export order', () => {
  const rows = [
    ['ID10', 10],
    ['ID2', '2'],
    ['ID7', null],
    ['ID8', -3],
    ['ID1', 2],
  ]
  const sort = (order, column = 1, query = '') =>
    visibleRows(rows, { column, order, query }).map((r) => r[0])
  assert.deepEqual(sort(1), ['ID8', 'ID2', 'ID1', 'ID10', 'ID7'])
  assert.deepEqual(sort(-1), ['ID10', 'ID2', 'ID1', 'ID8', 'ID7'])
  assert.deepEqual(sort(0), ['ID10', 'ID2', 'ID7', 'ID8', 'ID1'])
  assert.deepEqual(sort(1, 0), ['ID1', 'ID2', 'ID7', 'ID8', 'ID10'])
  assert.deepEqual(sort(1, 1, ' ＩＤ１ '), ['ID1', 'ID10'])
  assert.deepEqual(sort(1, 1, 'not found'), [])
  assert.deepEqual(tableState({ column: 0, order: -1, query: '甲' }, 2), {
    column: 0,
    order: -1,
    query: '甲',
  })
  assert.deepEqual(tableState({ column: 2, order: 1, query: [] }, 2), {
    column: -1,
    order: 0,
    query: '',
  })
})
test('CSV includes UTF-8 BOM, escapes quotes and contains formula-like cells as text', () => {
  assert.equal(
    exportRows(
      ['=危险', '名称'],
      [
        ['a,"b"', -7],
        [null, 'line\nbreak'],
      ],
    ),
    '\ufeff"\'=危险","名称"\r\n"a,""b""","-7"\r\n"","line\nbreak"\r\n',
  )
  for (const v of ['\t@abc', '\u200b=cmd', '\r\n-4+2', '+1', '=1', '＠xyz', '  ＝1']) {
    assert.equal(exportRows(['a'], [[v]]), '\ufeff"a"\r\n"\'' + v + '"\r\n')
  }
})

test('raw chart table includes every series, points and safe spreadsheet text', async () => {
  const { chartTable, clipboardRows, exportRows } = await import('../table.js')
  const p = {
    labels: ['=1+1', 'b'],
    series: [
      { name: 'x', data: [0, 1.123456789] },
      { name: 'y', data: [5, -8] },
    ],
  }
  for (const kind of ['line', 'pie', 'bar', 'radar']) {
    const { columns, rows } = chartTable({ ...p, kind })
    assert.deepEqual(rows, [
      ['=1+1', 0, 5],
      ['b', 1.123456789, -8],
    ])
    assert.match(exportRows(columns, rows), /"'=1\+1"/)
    assert.match(clipboardRows(columns, rows), /'=1\+1\t0\t5\nb\t1.123456789\t-8/)
  }
  const points = chartTable(
    {
      kind: 'scatter',
      series: [
        {
          name: 'A',
          data: [
            [0, 3],
            [1, 1],
          ],
        },
        { name: 'B', data: [[2, 4]] },
      ],
    },
    true,
  )
  assert.deepEqual(points.rows, [
    ['A', 0, 3],
    ['A', 1, 1],
    ['B', 2, 4],
  ])
})
