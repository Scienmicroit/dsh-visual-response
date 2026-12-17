import { pipeline, paging, schedule, semaphore } from '../engine/systems.js'
import { schedulers, replacement } from '../systems.js'
import { prediction } from '../engine/predict.js'
import assert from 'node:assert/strict'
let state = 52
const int = (max) => {
  state = (Math.imul(1664525, state) + 1013904223) >>> 0
  return Math.floor((state / 2 ** 32) * max)
}
const list = (n, f) => Array.from({ length: n }, (_, k) => f(k))
let predictions = 0
function verify(lesson, state, sequence) {
  for (let frame = 0; frame < sequence.length - 1; frame++) {
    const { prompt, options, answer, why } = prediction({ lesson, state, sequence, frame })
    assert(
      prompt &&
        why &&
        options[answer]?.label &&
        !/undefined|NaN/.test(why + prompt + options[answer].label),
    )
    assert(options.length >= 2 && options.every((v, k) => v.label && (answer === k || v.feedback)))
    predictions++
  }
}
for (let t = 0; t < 400; t++) {
  const jobs = list(1 + int(8), (i) => ['J' + i, int(13), int(12) + 1])
  for (const policy of schedulers) {
    const seq = schedule(jobs, policy, 1 + int(6))
    const executed = list(jobs.length, () => 0)
    for (const s of seq.slice(1)) {
      if (s.cpu !== null) {
        assert(jobs[s.cpu][1] < s.time)
        executed[s.cpu]++
      } else assert(jobs.every((j, k) => j[1] >= s.time || executed[k] === j[2]))
      for (const [i, j] of jobs.entries()) assert.equal(s.left[i] + executed[i], j[2])
      assert.equal(new Set(s.ready).size, s.ready.length)
      assert(!s.ready.includes(s.current))
    }
    assert.deepEqual(
      executed,
      jobs.map((j) => j[2]),
    )
    verify({ kind: 'schedule', jobs }, { policy }, seq)
  }
  const refs = list(1 + int(48), () => int(9)),
    slots = int(6) + 1
  const opt = paging(refs, slots, 'opt').at(-1).faults
  for (const policy of replacement) {
    const seq = paging(refs, slots, policy)
    assert(opt <= seq.at(-1).faults)
    verify({ kind: 'paging' }, { policy }, seq)
  }
  const inst = list(int(8) + 1, () =>
    int(2)
      ? 'LW R' + int(4) + ', 0(R' + int(4) + ')'
      : 'ADD R' + int(4) + ', R' + int(4) + ', R' + int(4),
  )
  for (const forward of [false, true]) {
    const seq = pipeline(inst, forward)
    assert.equal(seq.at(-1).cycle, inst.length + 4 + seq.at(-1).stalls)
    for (let i = 0; i < inst.length; i++) {
      assert.deepEqual(
        seq.map((s) => s.stages[i]).filter((v) => !!v && !['hold', 'stall'].includes(v)),
        ['IF', 'ID', 'EX', 'MEM', 'WB'],
      )
    }
    verify({ kind: 'pipeline' }, {}, seq)
  }
  const ops = list(int(60) + 1, () => ['P' + int(8), int(2) ? 'P' : 'V'])
  const ss = semaphore(int(5), ops)
  assert(ss.every((s) => s.waiting.length === Math.max(0, -s.value)))
  verify({ kind: 'pv' }, {}, ss)
}
console.log('PASS 400 generated groups, 4800 system scenarios, ' + predictions + ' predictions')
