import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { createStore, createTool, apply } from '../index.js'
import { validate, isId, kinds } from '../spec.js'
import { missingIds } from '../ui/tail.js'
import { examples, tangent, sort } from './examples.js'

for (const example of [...examples, sort])
  test('valid ' + example.title, () => assert.equal(validate(example), example))
test('reject malformed or oversized input', () => {
  for (const patch of [
    { content: ' ' },
    { content: '1'.repeat(64001) },
    { height: -1 },
    { previous: '../x' },
    { frames: 1e8 },
    { fps: 3 },
    { controls: null },
    { controls: [...tangent.controls, ...tangent.controls] },
    { numbers: ['a'] },
    { controls: [{ ...tangent.controls[0], key: '__proto__' }] },
    { content: '<script>1</script>' },
  ]) {
    assert.throws(() => validate({ ...tangent, ...patch }))
  }
})
test('reject charts with missing or nonnumeric values', () => {
  for (const data of [[1], [1, '2'], [null, null], [-1, 1]]) {
    assert.throws(() =>
      validate({
        title: 'pie',
        type: 'chart',
        content: JSON.stringify({ kind: 'pie', labels: ['a', 'b'], series: [{ name: 'n', data }] }),
      }),
    )
  }
})
test('reject unsafe diagram directives and links', () => {
  for (const content of ['%%{init:{}}%%', '---\nconfig: {}', 'flowchart LR\nclick A "https://test"']) {
    assert.throws(() => validate({ title: 'd', type: 'diagram', content }))
  }
})
test('guidance covers inline playback without taking over unrelated requests', () => {
  const tool = createTool({})
  assert.equal(tool.guidance.order, 'TOOL_REPORT')
  assert.match(tool.guidance.text, /纯文字/)
  assert.match(tool.guidance.text, /无需调用/)
  assert.match(tool.guidance.text, /内置播放器/)
  assert.match(tool.guidance.text, /读取指定资料/)
  assert.match(tool.guidance.text, /重试 visualize/)
  assert.doesNotMatch(JSON.stringify(tool), /插入排序|冒泡排序|7, 2, 9, 4|8, 3, 8, 6/)
  assert.match(tool.parameters.properties.frames.description, /previous, next/)
  const id = 'a'.repeat(32)
  const response = tool.output.render({}, { id, version: 1 })[0].text
  assert.match(response, /无需再调用工具/)
  assert.equal(response.split('\n').slice(1).join('\n'), '```dsh-visual\n' + id + '\n```')
})
test('persist, restore, version and isolate calls by session', async () => {
  const root = await mkdtemp(join(tmpdir(), 'vr-'))
  const store = createStore(root)
  const t = createTool(store)
  const exec = { agent: { session: { id: 'sample' } }, signal: new AbortController().signal }
  const v1 = await t.execute(tangent, exec)
  assert(isId(v1.id))
  assert.equal(t.output.render({}, v1)[0].text.split('\n')[2], v1.id)
  const v2 = await t.execute({ ...sort, previous: v1.id }, exec)
  assert.equal(v2.version, 2)
  assert.notEqual(v2.id, v1.id)
  assert.deepEqual((await createStore(root).get(v1.id)).spec, tangent)
  assert.equal((await stat(join(root, v1.id + '.json'))).mode & 0o777, 0o600)
  await assert.rejects(store.save({ ...sort, previous: v1.id }, 'other'))
  await assert.rejects(store.get('../secrets'))
  await assert.rejects(store.save(sort, 'sample', AbortSignal.abort()))
})
test('tools and only fixed asset routes mount and unmount', async () => {
  const routes = new Map()
  let dispose
  apply({
    inject(names, run) {
      assert.deepEqual(names, ['connection'])
      run(this)
    },
    on: () => {},
    tools: { guard: () => {}, include: (r) => assert.equal(r.getAll()[0].name, 'visualize') },
    systemPrompt: { section: () => {}, getSectionOrder: () => 1 },
    effect: (f) => {
      dispose = f()
    },
    connection: {
      fetch: {
        register: (r) => {
          routes.set(r.path, r)
          return () => routes.delete(r.path)
        },
      },
    },
  })
  assert.equal(routes.size, kinds.length + 6)
  assert(!routes.has('/api/dsh-visual-response/capabilities.js'))
  for (const [path, r] of routes) {
    if (path.endsWith('/storage')) {
      assert.deepEqual(r.methods, ['GET', 'POST'])
      continue
    }
    const response = await r.fetch(new Request('http://localhost' + path + '?id=bad'))
    if (path.endsWith('/preferences')) assert.equal(response.status, 200)
    else if (path.endsWith('/capabilities')) {
      assert.deepEqual(r.methods, ['GET'])
      assert.deepEqual(await response.json(), { status: 'unknown' })
    } else if (path.endsWith('/learning') || path.endsWith('/tools')) assert.equal(response.status, 400)
    else if (path.endsWith('/record')) assert.equal(response.status, 404)
    else
      assert.equal(
        await response.text(),
        await readFile('dist/' + path.split('/').pop() + '.js', 'utf8'),
      )
  }
  await dispose()
  assert.equal(routes.size, 0)
})
test('turn fallback excludes inline references, failed calls and other tools', () => {
  const a = 'a'.repeat(32),
    b = 'b'.repeat(32)
  const call = (id, name = 'visualize', isError = false) => ({ name, meta: { id }, isError })
  const nodes = [
    {
      kind: 'tool-call',
      data: {
        root: {
          ...call(a),
          subCalls: [call(b), call('c'.repeat(32), 'other'), call('d'.repeat(32), 'visualize', true)],
        },
      },
    },
    {
      kind: 'assistant-step',
      data: { blocks: [{ kind: 'text', text: 'Here\n```dsh-visual\n' + a + '\n```' }] },
    },
  ]
  assert.equal(
    missingIds({ locations: { getTurn: () => [0, 1] }, nodes: { get: (i) => nodes[i] } }, 1),
    b,
  )
})

const fallbackFor = (blocks, inline = '') => {
  const nodes = blocks.map((block) => ({
    kind: 'tool-call',
    data: { root: { name: 'visualize', ...block } },
  }))
  nodes.push({ kind: 'assistant-step', data: { blocks: [{ kind: 'text', text: inline }] } })
  return missingIds({ locations: { getTurn: () => nodes.keys() }, nodes: { get: (i) => nodes[i] } }, 1)
}
const first = '1'.repeat(32),
  second = '2'.repeat(32),
  third = '3'.repeat(32)
test('same-turn revisions in prior transcripts omit the replaced fallback', () => {
  const a = { meta: { id: first } },
    b = { meta: { id: second }, call: { argsRaw: JSON.stringify({ previous: first }) } }
  assert.equal(fallbackFor([a, b], '正文\n```dsh-visual\n' + second + '\n```'), '')
  assert.equal(fallbackFor([a, b], '正文\n```dsh-vis\n' + second + '\n```'), '')
  assert.equal(fallbackFor([a, b]), second)
  assert.equal(fallbackFor([a]), first)
})
test('retain independent results, handle chains regardless of traversal order', () => {
  const a = { meta: { id: first } },
    b = { meta: { id: second, previous: first } },
    c = { meta: { id: third, previous: second } }
  assert.equal(fallbackFor([c, b, a]), third)
  assert.equal(fallbackFor([b, a, { meta: { id: third } }]), [second, third].join(','))
  assert.deepEqual(
    createTool({}).output.presentationMeta({ previous: first }, { id: second, version: 2 }),
    { id: second, version: 2, previous: first },
  )
})
test('failed or malformed revisions do not hide an earlier good result', () => {
  const a = { meta: { id: first } },
    b = { meta: { id: second, previous: first }, isError: true }
  assert.equal(fallbackFor([a, b]), first)
  assert.equal(
    fallbackFor([a, { meta: { id: third }, call: { argsRaw: '{"previous":' } }]),
    first + ',' + third,
  )
})

test('static SVG needs dimensions and cannot request active content', () => {
  const svg = {
    type: 'svg',
    title: '坐标',
    content: '<svg viewBox="0 0 60 40"><text x="2" y="22">A</text></svg>',
  }
  assert.equal(validate(svg), svg)
  for (const content of [
    '<svg/>',
    '<svg viewBox="0 0 0 20"><rect/></svg>',
    ...['<script/>', '<rect onload="bad()"/>', '<image href="a"/>', '<animate/>'].map((tag) =>
      svg.content.replace('</svg>', tag + '</svg>'),
    ),
  ]) {
    assert.throws(() => validate({ ...svg, content }))
  }
  assert.throws(() => validate({ ...svg, frames: 3 }))
  assert.throws(() => validate({ ...svg, controls: tangent.controls }))
})
test('static plots use the same data schema without interactive controls', () => {
  const chart = { ...examples.find((v) => v.type === 'chart'), static: true }
  assert.equal(validate(chart), chart)
  assert.throws(() => validate({ ...chart, static: 1 }))
  assert.throws(() => validate({ ...tangent, static: true }))
  assert.throws(() => validate({ ...examples[1], static: true }))
})
test('learning guidance supports mixed illustrations and independent placement', () => {
  const t = createTool({})
  assert.match(t.guidance.text, /图文并茂/)
  assert.match(t.guidance.text, /原创简图/)
  assert.match(t.guidance.text, /静态图/)
  assert.match(t.guidance.text, /交互演示/)
  assert.doesNotMatch(JSON.stringify(t), /盒图|Nassi|Shneiderman/)
  const calls = [{ meta: { id: first } }, { meta: { id: second } }]
  const text = '解释 A\n```dsh-visual\n' + first + '\n```\n观察 B\n```dsh-visual\n' + second + '\n```'
  assert.equal(fallbackFor(calls, text), '')
  assert.equal(fallbackFor(calls), first + ',' + second)
})

test('unitless charts accept an empty unit and still reject invalid units', () => {
  const chart = (unit) =>
    validate({
      type: 'chart',
      title: '计数',
      content: JSON.stringify({
        kind: 'line',
        labels: ['A', 'B'],
        series: [{ name: '值', data: [1, 0] }],
        unit,
      }),
    })
  assert.doesNotThrow(() => chart(''))
  assert.throws(() => chart(42))
  assert.throws(() => chart('x'.repeat(25)))
})
