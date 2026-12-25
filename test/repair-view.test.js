import test from 'node:test'
import assert from 'node:assert/strict'
import { repairPair } from '../ui/tail.js'

const plugin = 'dsh-visual-response'
function turnState() {
  const step = (step) => ({
    kind: 'assistant-step',
    data: { status: 'settled', turn: 3, step, blocks: [{ kind: 'text', text: 'answer ' + step }] },
  })
  const notice = { kind: 'context', data: { source: { kind: 'plugin:' + plugin, form: 'notice' } } }
  const nodes = new Map([
    ['first', step(1)],
    ['notice', notice],
    ['final', step(2)],
    ['tail', { kind: 'turn-tail' }],
  ])
  const timeline = {
    end: { data: { reason: { kind: 'completed' } } },
    data: new Map([['turn-tail', { closing: { ...nodes.get('final').data } }]]),
  }
  const snapshot = {
    locations: { getTurn: () => [...nodes.keys()] },
    nodes,
    timeline: { turns: new Map([[3, timeline]]) },
  }
  return { snapshot, timeline, nodes, notice }
}
test('an explicit visual repair notice links only its two settled steps', () => {
  const { snapshot, notice } = turnState()
  assert.deepEqual(JSON.parse(repairPair(snapshot, 3)), ['first', 'final'])
  assert.equal(repairPair(snapshot, 4), undefined)
  notice.data.source = { kind: 'plugin', plugin, form: 'notice' }
  assert.deepEqual(JSON.parse(repairPair(snapshot, 3)), ['first', 'final'])
})
test('never collapse a user follow-up, unrelated context, interrupted or incomplete response', () => {
  for (const mutate of [
    ({ timeline }) => delete timeline.end,
    ({ timeline }) => (timeline.end.data.reason.kind = 'cancelled'),
    ({ timeline }) => (timeline.data.get('turn-tail').closing.step = 3),
    ({ notice }) => (notice.kind = 'user'),
    ({ notice }) => (notice.data.source.kind = 'plugin:other'),
    ({ notice }) => (notice.data.source.form = 'snapshot'),
    ({ nodes }) => nodes.delete('notice'),
    ({ nodes }) => (nodes.get('first').data.turn = 2),
    ({ nodes }) => (nodes.get('first').data.step = 0),
    ({ nodes }) => (nodes.get('final').data.status = 'running'),
    ({ nodes }) => (nodes.get('first').data.blocks = []),
    ({ nodes }) => (nodes.get('final').data.blocks[0].text = '  '),
    ({ nodes }) => (nodes.get('final').data.blocks[0].kind = 'reasoning'),
    ({ nodes }) => (nodes.get('final').kind = 'tool-call'),
  ]) {
    const data = turnState()
    mutate(data)
    assert.equal(repairPair(data.snapshot, 3), undefined)
  }
})

test('a live repair starts at the first reply text and yields to the completed turn', () => {
  const { snapshot, timeline, nodes, notice } = turnState()
  const current = nodes.get('final').data
  const live = () => repairPair(snapshot, 3, true)
  assert.equal(live(), undefined)
  delete timeline.end
  current.status = 'running'
  current.blocks = [{ kind: 'reasoning', text: 'thinking' }]
  assert.equal(live(), undefined)
  current.blocks.push({ kind: 'text', text: 'second' })
  assert.deepEqual(JSON.parse(live()), ['first', 'final'])
  current.status = 'interrupted'
  assert.equal(live(), undefined)
  current.status = 'settled'
  assert.deepEqual(JSON.parse(live()), ['first', 'final'])
  notice.data.source.kind = 'plugin:other'
  assert.equal(live(), undefined)
})

test('a short marked correction stays with its source, complete redraws still switch', () => {
  const { snapshot, notice, nodes } = turnState()
  notice.data.source.summary = '核对图卡数据'
  nodes.get('final').data.blocks[0].text = '**更正：** 共比较 4 次。'
  assert.equal(repairPair(snapshot, 3), undefined)
  assert.deepEqual(JSON.parse(repairPair(snapshot, 3, false, true)), ['first', 'final'])
  nodes.get('final').data.blocks[0].text = '新的完整回答'
  assert.deepEqual(JSON.parse(repairPair(snapshot, 3)), ['first', 'final'])
})
