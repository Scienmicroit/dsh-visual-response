import test from 'node:test'
import assert from 'node:assert/strict'
import { problems, registerRepair, visualBlocks } from '../repair.js'
import { parseInline, inlineSpec } from '../ui/inline.js'
import { layoutDetail, layoutIssues } from '../ui/feedback.js'

test('repair drafts contain bounded geometry and omit drawing text', () => {
  const target = { tag: 'text', index: 1, bounds: [-1, 2, 30, 15], label: 'do-not-copy' }
  const issue = { kind: 'clipping', number: 1, size: [320, 140], target }
  assert.equal(layoutIssues(Array(6).fill(issue)).length, 4)
  assert.deepEqual(
    layoutIssues([
      { ...issue, kind: 'unknown' },
      { ...issue, related: { ...target, tag: 'script' } },
      { ...issue, size: ['x', 1] },
    ]),
    [],
  )
  assert.equal(
    layoutDetail(issue, (k) => k, true),
    'SVG #1 320×140 · clipping · text #1 [-1, 2, 30, 15]',
  )
})

const fence = (raw) => '\n```dsh-visual\n' + raw + '\n```\n'
const broken = fence('{"title":"do-not-copy","type":"chart","content":{}}')
test('complete categorical data can render locally, including explicit stacks, without a retry', async () => {
  const frame = (content) => JSON.stringify({ title: 'Readings', type: 'chart', content })
  const data = {
    categories: ['Spring', 'Summer', 'Fall'],
    series: [{ label: 'East', values: [-3, 0, 1] }, ['West', [2, 4, 5]]],
  }
  for (const stacked of [true, false]) {
    const raw = frame({ ...data, stacked })
    assert.deepEqual(JSON.parse(parseInline(raw).content), {
      kind: 'bar',
      stacked,
      labels: data.categories,
      series: [
        { name: 'East', data: [-3, 0, 1] },
        { name: 'West', data: [2, 4, 5] },
      ],
    })
    assert.deepEqual(await problems(fence(raw)), [])
  }
  assert.equal(JSON.parse(parseInline(frame({ ...data, chartType: 'line' })).content).kind, 'line')
  for (const extra of [
    { kind: 'unsupported' },
    { type: 'unknown' },
    { kind: 'line', stacked: true },
    { stacked: 'true' },
    { labels: ['conflict'] },
    { series: [data.series[0], ['West', [2]]] },
    {
      series: [
        [
          'XY',
          [
            [1, 2],
            [3, 4],
            [5, 6],
          ],
        ],
      ],
    },
    { series: [['East', [1, '2', 3]]] },
    { series: Array(17).fill(data.series[0]) },
    { series: [{ name: 'X', data: [1, 2, 3], type: 'line' }] },
  ])
    assert.throws(() => parseInline(frame({ ...data, ...extra })))
  for (const en of [false, true]) {
    const [kind] = await problems(broken, undefined, en)
    assert.match(kind, /content\.kind.*bar.*line.*SVG/)
    const [values] = await problems(
      fence(frame({ kind: 'bar', labels: ['a'], series: [['secret', [1, 2]]] })),
      undefined,
      en,
    )
    assert.match(values, /content\.series\[0\]\.data.*labels.*SVG/)
    assert.doesNotMatch(values, /secret/)
  }
})

test('regional chart language tags normalize before repair, without accepting arbitrary strings', async () => {
  const chart = {
    title: 'y = ax²',
    type: 'function',
    controls: [{ key: 'a', label: 'a', min: -2, max: 2, step: 0.1, value: 1 }],
    content: { x: [-4, 4], y: [-8, 8], curves: [{ name: 'y = ax²', expr: 'a*x**2' }] },
  }
  for (const [language, code] of [
    ['zh-CN', 'zh'],
    ['zh_Hant_TW', 'zh'],
    ['EN-us', 'en'],
  ]) {
    const raw = JSON.stringify({ ...chart, language })
    assert.deepEqual(parseInline(raw), inlineSpec({ ...chart, language: code }))
    assert.deepEqual(await problems(fence(raw)), [])
  }
  for (const language of ['fr-FR', 'zh-', 'zh-CN<script>', 'en_US\n', ['zh'], null]) {
    const raw = JSON.stringify({ ...chart, language })
    assert.throws(() => parseInline(raw), /Invalid chart language/)
    assert.match((await problems(fence(raw)))[0], /language.*"zh".*"en"/)
  }
})
test('local punctuation recovery and per-series fallback keep valid data without forging values', () => {
  const item = {
    type: 'chart',
    title: 'a',
    content: {
      kind: 'line',
      labels: ['x', 'y'],
      series: [
        { name: 'valid', data: [0, 2] },
        { name: 'invalid', data: [3] },
      ],
    },
  }
  assert.throws(() => inlineSpec(item))
  const result = parseInline(JSON.stringify(item).replace('"a"', '"A\nB"').replace(']}', '],}'))
  assert.equal(result.title, 'A\nB')
  assert.deepEqual(JSON.parse(result.content).series, [item.content.series[0]])
  assert.match(result.description, /第 2 组/)
  assert.throws(() => parseInline(JSON.stringify({ ...item, previous: 'a'.repeat(32) })))
  assert.throws(() =>
    parseInline(JSON.stringify({ ...item, content: { ...item.content, kind: 'pie' } })),
  )
})
test('repair sees only visual fences in answer text, with bounded diagnostics', async () => {
  assert.deepEqual(visualBlocks('````md' + broken + '````'), [])
  assert.deepEqual(await problems(fence('a'.repeat(32))), [])
  assert.equal((await problems('x'.repeat(16000) + broken)).length, 1)
  assert.equal((await problems(broken)).length, 1)
  assert.deepEqual(
    await problems(
      [
        'sequenceDiagram\n A->>B: ok',
        'sequenceDiagram\n AxxxB',
        'flowchart TD\n A[调用 P(S)]-->B',
        'flowchart TD\n A["a"-->B',
      ]
        .map((content) => fence(JSON.stringify({ title: 't', type: 'diagram', content })))
        .join(''),
    ),
    [
      '第2幅 检查 Mermaid 语法、括号和连线，流程图可改用 drawing',
      '第4幅 检查 Mermaid 语法、括号和连线，流程图可改用 drawing',
    ],
  )
})
test('one repair per turn and session, never on cancellation, other sources or replay', async () => {
  let stop,
    active = true,
    plain = false
  const messages = []
  function register() {
    registerRepair(
      {
        on: (name, fn) => {
          assert.equal(name, 'agent/turn-stopping')
          stop = fn
        },
      },
      () => active,
      () => ({ turn: 3, plain }),
    )
  }
  register()
  const data = {
    turn: 3,
    message: {
      content: [
        { type: 'reasoning', text: broken },
        { type: 'text', text: 'ok' },
      ],
    },
  }
  const events = [
    { type: 'user/message', data: { source: { kind: 'user' } } },
    { type: 'assistant/message', data },
  ]
  const session = { header: { version: 4 }, surface: { nodes: [0, 1] }, eventAt: (i) => events[i] }
  const agent = { session, inbox: { nextStep: [] }, steer: (m) => messages.push(m) }
  const run = (turn = 3, signal) => stop({ turn, agent, signal })
  await run()
  data.message.content[1].text = broken
  await run(3, AbortSignal.abort())
  await run(2)
  plain = true
  await run()
  plain = false
  active = false
  await run()
  active = true
  session.header.parentSession = 'parent'
  await run()
  delete session.header.parentSession
  agent.inbox.nextStep.push(1)
  await run()
  agent.inbox.nextStep.pop()
  data.interrupted = true
  await run()
  delete data.interrupted
  assert.equal(messages.length, 0)
  await Promise.all([run(), run()])
  await run()
  assert.equal(messages.length, 1)
  assert.doesNotMatch(messages[0].content[0].text, /do-not-copy/)
  assert.equal(messages[0].source.kind, 'plugin:dsh-visual-response')
  events.splice(1, 0, { type: 'user/message', data: messages[0] })
  session.surface.nodes.push(2)
  register()
  await run()
  assert.equal(messages.length, 1)
})
test('headless flow checks reach syntax errors after a correctly labeled node', async () => {
  const { checkDiagrams } = await import('../repair.js')
  assert.deepEqual(
    await checkDiagrams([
      'flowchart TD\nA[ok]-->B[ok]\nB --> C[未闭合',
      'flowchart TD\nA["甲"]-->B["乙"',
      'flowchart LR\n A["调用 P(S)<br/>申请资源"] --> B{"S < 0 ?"}\nB -->|是| C["进程阻塞"]\nB -->|否| D["申请成功"]',
      'flowchart LR\n A[调用 P(S)] --> B[继续执行]',
      'flowchart TB\nA[(数据库)] --> B((操作))\nB -->|继续| A',
      'sequenceDiagram\nA->>B: one\nB-->>A: two',
    ]),
    [0, 1],
  )
})
test('audit long and multi-figure answers, deduplicate references and preserve transient failures', async () => {
  const valid = fence('{"title":"X","type":"formula","content":"x"}')
  const report = await problems(
    'a'.repeat(20001) + valid.repeat(16) + broken + valid.repeat(20) + broken,
  )
  assert.equal(report.length, 2)
  assert.match(report[0], /第17幅/)
  assert.match(report[1], /第38幅/)
  let calls = 0
  const missing = fence('e'.repeat(32))
  const result = await problems(missing + missing, undefined, false, undefined, async () => {
    calls++
    throw Object.assign(Error(), { code: 'ENOENT' })
  })
  assert.equal(calls, 1)
  assert.equal(result.length, 2)
  assert.deepEqual(
    await problems(missing, undefined, false, undefined, async () => {
      throw Error()
    }),
    [],
  )
})
test('repair a single unambiguous wrapper locally without changing values or inventing data', () => {
  const spec = { type: 'formula', title: 'simple', content: 'a+b' }
  for (const value of [{ spec }, [spec], JSON.stringify(spec)])
    assert.deepEqual(parseInline(JSON.stringify(value)), spec)
  assert.throws(() => parseInline(JSON.stringify({ spec, previous: 'a'.repeat(32) })))
  assert.throws(() => parseInline(JSON.stringify([spec, spec])))
  assert.equal(
    parseInline(JSON.stringify({ type: 'mermaid', title: 'A', content: 'flowchart TB\nA-->B' })).type,
    'diagram',
  )
  assert.throws(() => parseInline(JSON.stringify({ spec: { ...spec, type: 'interactive' } })))
})
test('audit but do not displace a long answer with a fragment or an expensive resend', async () => {
  const text = 'a'.repeat(20001) + broken
  const session = {
    surface: { nodes: [1] },
    eventAt: () => ({
      type: 'assistant/message',
      data: { turn: 1, message: { content: [{ type: 'text', text }] } },
    }),
  }
  let stop,
    attempts = 0
  const logs = []
  registerRepair(
    { on: (n, f) => (stop = f) },
    () => true,
    () => ({ turn: 1 }),
    undefined,
    (code) => logs.push(code),
  )
  await stop({ agent: { session, steer: () => attempts++ }, turn: 1 })
  assert.equal(attempts, 0)
  assert.deepEqual(logs, ['repair-local'])
})

test('safe aliases use the common validator before retry and reject conflicts or invalid data', async () => {
  const { validate } = await import('../spec.js')
  const content = {
    chartType: 'bar',
    categories: ['Q1', 'Q2'],
    series: [{ label: 'A', values: [0, -3] }],
  }
  const raw = { title: 'Totals', type: 'chart', content }
  const parsed = inlineSpec(raw)
  assert.deepEqual(validate({ ...raw, content: JSON.stringify(content) }), parsed)
  assert.deepEqual(JSON.parse(parsed.content), {
    kind: 'bar',
    labels: ['Q1', 'Q2'],
    series: [{ name: 'A', data: [0, -3] }],
  })
  assert.deepEqual(await problems(fence(JSON.stringify(raw))), [])
  assert.deepEqual(inlineSpec({ ...raw, content: { ...content, kind: 'bar' } }), parsed)
  for (const extra of [
    { kind: 'line' },
    { labels: ['other'] },
    { series: [{ name: 'B', label: 'A', values: [1, 2] }] },
    { series: [{ label: 'A', values: ['1', 2] }] },
  ])
    assert.throws(() => inlineSpec({ ...raw, content: { ...content, ...extra } }))
  assert.equal(content.kind, undefined)
  const curve = inlineSpec({
    title: 'F',
    type: 'function',
    content: { curves: [{ label: 'f', expression: 'x*x' }] },
  })
  assert.equal(JSON.parse(curve.content).curves[0].expr, 'x*x')
})

test('a lone repaired fence replaces only one invalid card, leaving other versions intact', async () => {
  const { repairParts, answerParts } = await import('../ui/copy.js')
  const good = fence(JSON.stringify({ title: 'Ok', type: 'formula', content: 'x+y' }))
  const blocks = [{ kind: 'text', text: 'Before\n' + good + '\nMiddle\n' + broken + '\nAfter' }]
  const result = repairParts(blocks, answerParts(good))
  assert.deepEqual(
    result.tokens.filter((p) => p.raw).map((p) => p.raw),
    [result.raw, result.raw],
  )
  assert.deepEqual(
    result.tokens.filter((p) => typeof p === 'string').map((p) => p.trim()),
    ['Before', 'Middle', 'After'],
  )
  assert.equal(repairParts(blocks, answerParts(broken)), null)
  assert.equal(repairParts(blocks, answerParts('New answer\n' + good)), undefined)
  assert.equal(repairParts([...blocks, ...blocks], answerParts(good)), undefined)
})
