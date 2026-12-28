import { test } from 'node:test'
import assert from 'node:assert/strict'
import { answerParts, unavailable } from '../ui/copy.js'
const raw = '{"title":"图 1","description":"日期分布"}'
const block = '```dsh-visual\n' + raw + '\n```'
test('仅转换可视化围栏，保持前后文、普通围栏及引用示例不变', () => {
  const intro = '定义\n\n````md\n' + block + '\n````\n'
  const id = 'b'.repeat(32)
  assert.deepEqual(
    answerParts(intro + '\n' + block + '\n解释\n~~~dsh-vis\r\n' + id + '\r\n~~~\n结论', 'c'.repeat(32)),
    [intro, { raw }, '解释', { raw: id }, '结论', { raw: 'c'.repeat(32) }],
  )
  assert.deepEqual(answerParts('正文\n```dsh-visual\n例子\n```'), ['正文\n```dsh-visual\n例子\n```'])
})
test('无法解析时只读标题与说明，不把原始数据交给剪贴板', () => {
  assert.equal(unavailable(raw), '图 1\n日期分布')
  assert.doesNotMatch(unavailable('{"title":"坏图","content":{"reveal":"秘密"}}'), /秘密/)
  assert.doesNotMatch(unavailable('{"title":"坏图","content":"秘密'), /秘密/)
})

test('copy, audit, repair and revisions agree on code examples, wrapped cards and split references', async () => {
  const { repairParts, replyParts } = await import('../ui/copy.js')
  const { missingIds } = await import('../ui/tail.js')
  const { problems, visualBlocks } = await import('../repair.js')
  const { inlineParent } = await import('../revisions.js')
  const spec = { type: 'formula', title: 'Energy', content: 'E=mc^2' }
  const id = 'b'.repeat(32)
  const wrap = (raw) => '  ~~~~ dsh-vis\r\n' + raw + '\r\n  ~~~~~'
  const example = '````md\n```dsh-visual\n' + id + '\n```\n````'
  const messages = [{ kind: 'tool-call', data: { root: { name: 'visualize', meta: { id } } } }]
  const parts = (s) => [
    { kind: 'text', text: s.slice(0, -11) },
    { kind: 'reasoning', text: 'ignore' },
    { kind: 'text', text: s.slice(-11) },
  ]
  const missing = (s) => {
    const nodes = [...messages, { kind: 'assistant-step', data: { blocks: parts(s) } }]
    return missingIds({ locations: { getTurn: () => nodes.keys() }, nodes: { get: (i) => nodes[i] } }, 1)
  }
  assert.equal(missing(example), id)
  assert.deepEqual(visualBlocks(example), [])
  assert.equal(missing(wrap(id)), '')
  assert.equal(missing(wrap(id).replace('~~~~~', '~~~')), id)
  assert.deepEqual(replyParts(parts(wrap(id))), [{ raw: id }])
  const broken = JSON.stringify([{ title: 'Broken', type: 'formula', content: '' }])
  for (const value of [[spec], { spec }, JSON.stringify(spec)]) {
    const data = JSON.stringify(value)
    const source = [example, wrap(data)].join('\n')
    assert.deepEqual(visualBlocks(source, true), [data])
    assert.deepEqual(answerParts(source), [example, { raw: data }])
    assert.deepEqual(await problems(source), [])
    const result = repairParts(parts(wrap(broken)), answerParts(wrap(data)))
    assert.equal(result?.raw, data)
    const content = parts(source).map(({ kind: type, text }) => ({ type, text }))
    const session = {
      id: 's',
      surface: { nodes: [1] },
      eventAt: () => ({ type: 'assistant/message', data: { message: { content } } }),
    }
    assert.deepEqual(inlineParent(session, spec.title), spec)
  }
  assert.equal(unavailable(broken), 'Broken')
  const unfinished = '{"kind":"quizSet","answer":1,"why":"secret'
  const [token] = answerParts('~~~dsh-vis\n' + unfinished)
  assert.equal(token.raw, unfinished)
  assert.doesNotMatch(unavailable(token.raw), /secret|answer/i)
  assert.deepEqual(await problems('```dsh-vis\n例子\n```'), [])
  let invalid
  assert.equal(
    (await problems(wrap(broken), null, false, null, null, null, null, (i) => (invalid = i))).length,
    1,
  )
  assert.equal(invalid, 0)
})
