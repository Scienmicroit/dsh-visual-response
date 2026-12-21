import test from 'node:test'
import assert from 'node:assert/strict'
import { repairPair } from '../ui/tail.js'

const plugin = 'dsh-visual-response'
function turnState() {
  const step = (step) => ({ kind: 'assistant-step', data: { status: 'settled', turn: 3, step } })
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
    ({ nodes }) => (nodes.get('final').data.status = 'streaming'),
    ({ nodes }) => (nodes.get('final').kind = 'tool-call'),
  ]) {
    const data = turnState()
    mutate(data)
    assert.equal(repairPair(data.snapshot, 3), undefined)
  }
})
