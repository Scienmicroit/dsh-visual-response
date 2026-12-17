import test from 'node:test'
import assert from 'node:assert/strict'
import { inlineSpec } from '../ui/inline.js'
import { patchSpec } from '../revisions.js'
import { semaphore, schedule, paging, pipeline } from '../engine/systems.js'
import { schedulers, replacement } from '../systems.js'
const lesson = (content) => inlineSpec({ title: '系统', type: 'lesson', content })
test('signed semaphore, blocked actors cannot run and FIFO wakeup', () => {
  const ops = [
    ['A', 'P'],
    ['B', 'P'],
    ['C', 'P'],
    ['B', 'V'],
    ['A', 'V'],
    ['B', 'V'],
    ['C', 'V'],
  ]
  lesson({ kind: 'pv', initial: 1, ops })
  const s = semaphore(1, ops)
  assert.deepEqual(
    s.map((x) => x.value),
    [1, 0, -1, -2, -2, -1, 0, 1],
  )
  assert.deepEqual(s[3].waiting, ['B', 'C'])
  assert.equal(s[4].event, 'blocked')
  assert.equal(s[5].woken, 'B')
  assert.equal(s[6].woken, 'C')
  assert.deepEqual(s.at(-1).waiting, [])
  assert.equal(semaphore(0, [['X', 'P']])[1].value, -1)
})
const jobs = [
  ['A', 0, 5],
  ['B', 1, 3],
  ['C', 2, 1],
]
const run = (p, j = jobs, q = 2) =>
  schedule(j, p, q)
    .slice(1)
    .map((f) => j[f.cpu]?.[0] ?? '-')
    .join('')
test('nonpreemptive, preemptive, arrival before RR requeue, idle gaps and ratios', () => {
  assert.equal(run('fcfs'), 'AAAAABBBC')
  assert.equal(run('sjf'), 'AAAAACBBB')
  assert.equal(run('hrrn'), 'AAAAACBBB')
  assert.equal(run('srtf'), 'ABCBBAAAA')
  assert.equal(run('rr'), 'AABBCAABA')
  assert.equal(
    run('rr', [
      ['B', 4, 1],
      ['A', 1, 1],
    ]),
    '-A--B',
  )
  assert.equal(
    run('srtf', [
      ['A', 0, 2],
      ['B', 1, 1],
    ]),
    'AAB',
  )
  assert.deepEqual(schedule(jobs, 'rr', 2).at(-1).done, [9, 8, 5])
  for (const policy of schedulers) {
    lesson({ kind: 'schedule', jobs, policy })
    const seq = schedule(jobs, policy, 2)
    assert.equal(seq.length, 10)
    assert.deepEqual(seq.at(-1).left, [0, 0, 0])
    assert.deepEqual(seq[0].left, [5, 3, 1])
  }
})
const refs = [7, 0, 1, 2, 0, 3, 0, 4, 2, 3, 0, 3, 2]
test('paging faults, FIFO hits do not reorder and CLOCK second chance', () => {
  for (const [p, n] of [
    ['fifo', 10],
    ['lru', 9],
    ['opt', 7],
  ])
    assert.equal(paging(refs, 3, p).at(-1).faults, n)
  for (const policy of replacement) {
    const card = lesson({ kind: 'paging', refs, policy })
    assert.equal(JSON.parse(patchSpec(card, '{"content":{"slots":2}}').content).slots, 2)
    assert.equal(paging([0, 0, 1], 1, policy).at(-1).victim, 0)
  }
  const clock = paging([1, 2, 3, 4, 2, 5], 3, 'clock')
  assert.deepEqual(clock[4].bits, [1, 0, 0])
  assert.deepEqual(clock[5].bits, [1, 1, 0])
  assert.equal(clock[6].victim, 3)
  assert.equal(paging([1, 2, 1, 3], 2, 'fifo').at(-1).victim, 1)
  assert.equal(paging([1, 2, 1, 3], 2, 'lru').at(-1).victim, 2)
})
test('five-stage RAW interlock and forwarding, frozen fetch, WB/ID overlap, zero register', () => {
  const instructions = ['LW R1, 0(R2)', 'ADD R3, R1, R4', 'SUB R5, R3, R6', 'SW R5, 0(R2)']
  lesson({ kind: 'pipeline', instructions })
  const a = pipeline(instructions, true),
    b = pipeline(instructions, false)
  assert.deepEqual(a[3].stages, ['EX', 'ID', 'IF', ''])
  assert.deepEqual(a[4].stages, ['MEM', 'stall', 'hold', ''])
  assert.deepEqual(a[5].stages, ['WB', 'EX', 'ID', 'IF'])
  assert.equal(a.at(-1).cycle, 9)
  assert.equal(b.at(-1).cycle, 14)
  assert.equal(b[5].stages[1], 'stall')
  assert.equal(b[6].stages[1], 'EX')
  assert.equal(pipeline(['LW X0, 0(X2)', 'ADD X1, X0, X3'], false).at(-1).stalls, 0)
  assert.equal(pipeline(['I1', 'I2', 'I3'], false).at(-1).cycle, 7)
  for (const seq of [a, b])
    for (const i of instructions.keys()) {
      assert.deepEqual(
        seq.map((f) => f.stages[i]).filter((v) => v && v !== 'hold' && v !== 'stall'),
        ['IF', 'ID', 'EX', 'MEM', 'WB'],
      )
    }
})
test('reject invalid system scenarios before rendering', () => {
  for (const c of [
    { kind: 'pv', initial: -1 },
    { kind: 'pv', ops: [['A', 'wait']] },
    { kind: 'schedule', jobs, quantum: 0 },
    { kind: 'schedule', jobs: [jobs[0], jobs[0]] },
    { kind: 'schedule', jobs: [['A', 0, 0]] },
    { kind: 'paging', slots: 0, refs },
    { kind: 'paging', refs: [-1] },
    { kind: 'pipeline', instructions: ['BEQ R1, R2, L'] },
    { kind: 'pipeline', instructions: ['LW R1'] },
    { kind: 'pipeline', instructions: ['ADD R1, R2, R3'], forwarding: 1 },
  ])
    assert.throws(() => lesson(c))
})
