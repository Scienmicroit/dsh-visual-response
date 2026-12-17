import test from 'node:test'
import assert from 'node:assert/strict'
import { softwareExamples } from './software.mjs'
import { inlineSpec } from '../ui/inline.js'
import { patchSpec } from '../revisions.js'
import { softwareLayout } from '../engine/software-layout.js'
const parse = (content) => inlineSpec({ title: '软件工程', type: 'lesson', static: true, content })
test('software diagrams accept inline records and revalidate revisions', () => {
  for (const [, , content] of softwareExamples) {
    const spec = parse(content)
    assert.deepEqual(JSON.parse(spec.content), content)
    assert.deepEqual(patchSpec(spec, JSON.stringify({ content })), spec)
  }
  const dfd = parse(softwareExamples.find(([k]) => k === 'dfd')[2])
  assert.throws(() => patchSpec(dfd, JSON.stringify({ content: { processes: ['别的加工'] } })))
})
test('software labels keep authored breaks and exact endpoints through layout and revision', () => {
  const name = '支付\n网关'
  const p = {
    kind: 'uml',
    classes: [{ name, fields: ['交易\r\n编号'], methods: ['processOrder\n(id)'] }, { name: '账本' }],
    relations: [[name, '账本', 'association', '写入\n记录']],
  }
  const spec = parse(p)
  assert.deepEqual(JSON.parse(spec.content), p)
  const changed = { relations: [['支付网关', '账本', 'association']] }
  assert.throws(() => patchSpec(spec, JSON.stringify({ content: changed })), /endpoints/)
  for (const width of [320, 700]) {
    const { nodes, paths } = softwareLayout(p, width, (t, s) => {
      assert.doesNotMatch(t, /[\r\n]/)
      return t.length * s
    })
    const source = nodes.find((n) => n.id === paths[0].a)
    assert.equal(source.title.text, name)
    assert.deepEqual(source.title.lines, ['支付', '网关'])
    assert.equal(source.title.width, 30)
    assert.equal(source.title.height, 42)
    const rows = source.rows.filter((r) => r.row)
    assert.deepEqual(rows[0].row.lines, ['交易', '编号'])
    assert.deepEqual(
      rows[1].row.lines,
      width < 520 ? ['processOr', 'der', '(id)'] : ['processOrder', '(id)'],
    )
    assert.deepEqual(paths[0].caption.lines, ['写入', '记录'])
    assert.equal(paths[0].height, 44)
  }
})
test('skip blank label lines while keeping control characters and empty fields invalid', () => {
  const p = {
    kind: 'dfd',
    processes: ['核对', '登记'],
    flows: [['核对', '登记', '输入' + '\n'.repeat(24) + '输出']],
  }
  parse(p)
  const layout = softwareLayout(p, 700, (t, s) => t.length * s)
  assert.deepEqual(layout.paths[0].caption.lines, ['输入', '输出'])
  for (const label of [
    '\r\n \n',
    'a\rb',
    'a\tb',
    'a\u0000b',
    'a\n\u001fb',
    'a\u007fb',
    'a\u0085b',
    '长'.repeat(33),
  ])
    assert.throws(() => parse({ ...p, flows: [['核对', '登记', label]] }))
})
test('Chen relationship attributes attach to the diamond, not an entity', () => {
  const p = {
    kind: 'er',
    notation: 'chen',
    entities: [{ name: '学生' }, { name: '课程' }],
    relations: [['学生', '课程', '选修', 'M', 'N', ['成绩', '选课时间']]],
  }
  parse(p)
  const { nodes, paths } = softwareLayout(p, 700, (t, s) => t.length * s)
  const diamond = nodes.find((n) => n.type === 'relationship')
  assert.equal(paths.filter((e) => e.type === 'attribute' && e.a === diamond.id).length, 2)
  assert.throws(() => parse({ ...p, notation: 'table' }))
})
test('reject ambiguous endpoints, invalid notation, missing data, malformed control blocks', () => {
  for (const p of [
    { kind: 'uml', classes: [{ name: 'x' }, { name: 'x' }] },
    { kind: 'uml', classes: [{ name: 'x' }], relations: [['x', 'y', 'inheritance']] },
    { kind: 'uml', classes: [{ name: 'x', methods: 'x' }] },
    { kind: 'usecase', actors: ['a'], cases: ['b'], system: 'c', relations: [['a', 'b', 'extend']] },
    { kind: 'er', entities: [{ name: 'x' }], relations: [['x', 'x', '带领', '5..2', '1']] },
    { kind: 'er', entities: [{ name: 'x' }], notation: 'script' },
    { kind: 'dfd', external: ['a'], processes: ['b'], stores: ['c'], flows: [['a', 'c', '直接存取']] },
    { kind: 'dfd', processes: ['a', 'b'], flows: [['a', 'b', '']] },
    { kind: 'ns', blocks: [{ for: 'i', while: 'x', body: ['a'] }] },
    {
      kind: 'ns',
      blocks: [
        {
          switch: 'value',
          cases: [
            ['x', ['a']],
            ['x', ['b']],
          ],
        },
      ],
    },
  ])
    assert.throws(() => parse(p))
})
test('layout supports multiple and self edges without using labels as IDs', () => {
  const samples = [
    ...softwareExamples.slice(0, -1).map((e) => e[2]),
    {
      kind: 'uml',
      classes: [{ name: '__proto__' }, { name: 'constructor' }],
      relations: [
        ['__proto__', '__proto__', 'association', '管理', '1', 'N'],
        ['constructor', '__proto__', 'inheritance'],
      ],
    },
    {
      kind: 'er',
      notation: 'chen',
      entities: [{ name: '职员' }],
      relations: [['职员', '职员', '管理', '1', 'N']],
    },
    {
      kind: 'dfd',
      processes: ['核对信息'],
      stores: ['D1 名单'],
      flows: [
        ['核对信息', 'D1 名单', '申请'],
        ['D1 名单', '核对信息', '验证'],
        ['核对信息', 'D1 名单', '结果'],
      ],
    },
  ]
  for (const p of samples) {
    parse(p)
    for (const size of [320, 700]) {
      const { nodes, paths, width, height } = softwareLayout(p, size, (t, s) => t.length * s)
      assert(width > 0 && height > 0)
      for (const e of paths)
        for (const { x, y } of e.points) assert(Number.isFinite(x) && Number.isFinite(y))
      for (const a of nodes)
        for (const b of nodes)
          if (a !== b)
            assert(
              Math.abs(a.x - b.x) >= (a.width + b.width) / 2 ||
                Math.abs(a.y - b.y) >= (a.height + b.height) / 2,
            )
    }
  }
})
