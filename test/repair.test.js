import test from 'node:test'
import assert from 'node:assert/strict'
import { problems, registerRepair, visualBlocks } from '../repair.js'
import { parseInline, inlineSpec } from '../ui/inline.js'

const fence = (raw) => '\n```dsh-visual\n' + raw + '\n```\n'
const broken = fence('{"title":"do-not-copy","type":"chart","content":{}}')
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
  assert.deepEqual(await problems('x'.repeat(16000) + broken), [])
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
