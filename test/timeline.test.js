import test from 'node:test'
import assert from 'node:assert/strict'
import { frameFor, predictionTarget, progress } from '../timeline.js'
import { inlineSpec } from '../ui/inline.js'
import { figureText } from '../ui/copy-text.js'
import { question } from '../ui/question.js'
import { problems } from '../repair.js'
import { sceneFor, sceneText } from '../scenes.js'
import { jobStats, paging, systemFrames, systemState } from '../engine/systems.js'
import { linearSteps, structureState } from '../engine/traversal.js'
import { replacement, schedulers } from '../systems.js'
import { treeOrders, graphOrders } from '../lessons.js'

const lesson = (content) => inlineSpec({ type: 'lesson', title: '示例', content })
test('static snapshots keep explicit ordinals and empty sequences without inventing operations or values', () => {
  const first = { note: '初始', values: [] }
  const steps = [first, { note: '第1次出队失败', values: [] }, { note: '第3次操作后', values: [0, 5] }]
  const content = { kind: 'trace', steps }
  const spec = inlineSpec({ title: '示例', type: 'lesson', content, static: true })
  const text = figureText(spec)
  assert.match(text, /\[\]\n初始[\s\S]*\[\]\n第1次出队失败[\s\S]*\[0, 5\]\n第3次操作后/)
  assert.doesNotMatch(text, /快照|第 2|第 3/)
  for (const values of [null, undefined, '', {}, [...Array(51).fill(1)]]) {
    assert.throws(() => lesson({ ...content, steps: [{ ...first, values }] }))
  }
  assert.throws(() => lesson({ ...content, steps: [{ ...first, focus: 0 }] }))
  assert.throws(() => lesson({ ...content, names: ['必填变量'] }))
})
const queue = { kind: 'queue', ops: [['dequeue'], ['enqueue', 0], ['enqueue', 5], ['dequeue']] }
const pv = {
  kind: 'pv',
  ops: [
    ['A', 'P'],
    ['B', 'P'],
    ['B', 'V'],
    ['A', 'V'],
  ],
}
const graph = {
  kind: 'graph',
  nodes: ['A', 'B', 'C', 'D'],
  edges: [
    [0, 1],
    [1, 0],
    [2, 3],
  ],
  directed: true,
}
const tree = { kind: 'tree', nodes: ['A', null, 'B', 'C'] }
const pagingCase = { kind: 'paging', slots: 1, refs: [0, 0, 1, 0] }
const jobs = {
  kind: 'schedule',
  jobs: [
    ['A', 2, 2],
    ['B', 6, 1],
  ],
}
const pipe = { kind: 'pipeline', instructions: ['LW R1, 0(R2)', 'ADD R3, R1, R4'] }

test('the end of the provided sequence is distinct from a hypothetical continuation', async () => {
  const check = (p, text) =>
    problems(
      text +
        '\n~~~dsh-visual\n' +
        JSON.stringify({ type: 'lesson', title: '过程', content: p }) +
        '\n~~~',
    )
  assert.match((await check(pv, '最终 S = 1。'))[0], /最终 S = 0/)
  assert.deepEqual(await check(pv, '最终 S = 0。'), [])
  assert.deepEqual(await check(pv, '如果之后 B 执行 V，最终 S = 1。'), [])
  assert.deepEqual(await check({ ...pv, ops: pv.ops.slice(0, 3) }, '最终 S = −1。'), [])
  assert.match((await check(queue, '最终队列长度为 2。'))[0], /最终长度 1/)
  assert.deepEqual(await check(queue, '最终队列剩下 5。'), [])
  for (const q of ['讲讲信号量的 P、V 操作', '队列的入队和出队过程', '能解释一下快速排序吗？']) {
    assert.match(sceneText(sceneFor(q), true, true), /最后一次操作.*不能自行追加操作/)
  }
  assert.doesNotMatch(sceneText(sceneFor('周末吃什么'), true, false), /最后一次操作/)
})

test('playback, copy, follow-up and links agree on the initial state and each event', () => {
  for (const [p, unit, total, link] of [
    [queue, '操作', 4, '第 1 次操作'],
    [pv, '操作', 4, '第 1 次操作'],
    [{ kind: 'stack', ops: [['push', 0], ['pop']] }, '操作', 2, '第 1 次操作'],
    [{ kind: 'linked', ops: [['find', 0]] }, '操作', 1, '第 1 次操作'],
    [graph, '访问', 2, '第 1 次访问'],
    [tree, '访问', 3, '第 1 次访问'],
    [pagingCase, '访问', 4, '第 1 次访问'],
    [jobs, '时刻', 7, 't=1'],
    [pipe, '周期', 7, '第 1 拍'],
  ]) {
    const spec = lesson(p)
    const fixed = inlineSpec({ title: '示例', type: 'lesson', static: true, content: p })
    const stale = {
      state: { ops: [], start: 3, order: 'dfs', slots: 6, policy: 'opt', forwarding: false },
      frame: 0,
      total: 1,
    }
    assert.equal(figureText(fixed, stale), figureText(spec, { frame: total }), p.kind)
    for (let frame = total; frame >= 0; frame--) {
      const expected = unit + ' ' + frame + ' / ' + total
      const snapshot = { frame, total: total + 1 }
      assert.equal(progress(p.kind, frame, snapshot.total), expected)
      assert.equal(figureText(spec, snapshot).split('\n')[1], expected)
      assert(question({ spec, version: 1 }, snapshot).includes(expected))
    }
    const text = link + ' · 观察'
    assert.equal(frameFor(text, p.kind, [{ text, step: 1 }]), 1)
    assert.equal(frameFor('第 1 步 · 旧链接', p.kind), 0)
    assert.equal(frameFor('第 2 步 · 旧链接', p.kind), 1)
    assert.equal(
      predictionTarget(p.kind, 0),
      p.kind === 'schedule' ? '时间段 [0, 1)' : link.replaceAll(' ', ''),
    )
  }
  assert.equal(progress('trace', 0, 3), '快照 1 / 3')
  assert.equal(frameFor('第 2 张快照 · 观察', 'trace'), 1)
  assert.equal(frameFor('第 1 次操作 · 观察', 'trace'), null)
  assert.equal(progress('interactive', 0, 3), undefined)
})

test('a failed attempt consumes a record, not an execution; a blocking P still executes', () => {
  for (const [p, executed] of [
    [queue, [0, 0, 1, 2, 3]],
    [pv, [0, 1, 2, 2, 3]],
    [{ kind: 'stack', ops: [['pop'], ['push', 0], ['pop']] }, [0, 0, 1, 2]],
    [
      {
        kind: 'linked',
        ops: [
          ['insert', 1, 7],
          ['find', 7],
          ['insert', 0, 7],
          ['remove', 1],
        ],
      },
      [0, 0, 1, 2, 2],
    ],
  ]) {
    const seq = p.kind === 'pv' ? systemFrames(p, systemState(p)) : linearSteps(p, p.ops)
    assert.deepEqual(
      seq.map((x) => x.executed),
      executed,
    )
    assert(figureText(lesson(p), { frame: 99 }).includes('已执行 ' + executed.at(-1) + ' 次'))
  }
  assert.match(
    figureText(lesson(queue), { state: { ops: [['enqueue', 0]] }, frame: 4 }),
    /操作 1 \/ 1\nenqueue\(0\)\n\[0\]/,
  )
  assert.deepEqual(structureState(queue, { ops: [['pop']] }).ops, queue.ops)
  assert.deepEqual(systemState(pv, { ops: [['P']] }).ops, pv.ops)
  assert.match(figureText(lesson(queue), { state: { ops: [] }, frame: 4 }), /操作 0 \/ 0\n初始状态/)
})

test('visits exclude null slots, repeated vertices and unreachable components for every order', () => {
  for (const order of treeOrders)
    assert.match(figureText(lesson(tree), { frame: 3, state: { order } }), /访问 3 \/ 3/)
  for (const order of graphOrders) {
    assert.match(
      figureText(lesson(graph), { frame: 2, state: { order } }),
      /已访问 A → B\n另有 2 个不可达/,
    )
    assert.match(
      figureText(lesson(graph), { frame: 2, state: { order, start: 3 } }),
      /访问 1 \/ 1[\s\S]*已访问 D\n另有 3 个不可达/,
    )
    assert.deepEqual(structureState(graph, { order, start: 100 }), { order, start: 0 })
  }
})

test('all 4,356 short paging runs conserve visits, initial fills, hits and evictions at every prefix', () => {
  let runs = 0
  for (const policy of replacement)
    for (let slots = 1; slots <= 3; slots++)
      for (let n = 1; n <= 5; n++)
        for (let seq = 0; seq < 3 ** n; seq++) {
          const refs = Array.from({ length: n }, (_, i) => Math.floor(seq / 3 ** i) % 3)
          const frames = paging(refs, slots, policy)
          assert.equal(frames[0].rate, '—')
          let evictions = 0
          for (const [i, x] of frames.entries()) {
            if (x.victim != null) evictions++
            assert.equal(x.hits + x.faults, i)
            assert.equal(x.replacements, evictions)
            assert.equal(x.faults, x.replacements + x.slots.filter((v) => v != null).length)
            if (i) assert.equal(x.hit, frames[i - 1].slots.includes(refs[i - 1]))
          }
          runs++
        }
  assert.equal(runs, 4356)
  assert.match(
    figureText(lesson(pagingCase), { frame: 4 }),
    /缺页 3 次，命中 1 次，置换 2 次，缺页率 75%/,
  )
  assert.match(
    figureText(lesson(pagingCase), { frame: 4, state: { slots: 2, policy: 'opt' } }),
    /缺页 2 次，命中 2 次，置换 0 次，缺页率 50%/,
  )
  assert.match(figureText(lesson(pagingCase), { frame: 0 }), /缺页率 —/)
})

test('CPU work, elapsed time and waiting time differ; count a stall once and completion only at WB', () => {
  for (const policy of schedulers) {
    const seq = systemFrames(jobs, systemState(jobs, { policy }))
    for (const [t, x] of seq.entries()) {
      assert.equal(x.time, t)
      assert.equal(x.busy + x.idle, t)
      assert.deepEqual(jobStats(jobs.jobs, x).waiting, [0, 0])
    }
    assert.deepEqual([seq.at(-1).busy, seq.at(-1).idle, seq.at(-1).time], [3, 4, 7])
  }
  for (const forwarding of [true, false]) {
    const frames = systemFrames(pipe, systemState(pipe, { forwarding }))
    let stalls = 0,
      done = 0
    for (const x of frames) {
      if (x.stages.includes('stall')) stalls++
      if (x.stages.includes('WB')) done++
      assert.equal(x.stalls, stalls)
      assert.equal(x.completed, done)
    }
    const n = forwarding ? 7 : 8
    assert.equal(frames.at(-1).cycle, n)
    assert.equal(done, 2)
    assert(
      figureText(lesson(pipe), { state: { forwarding }, frame: 20 }).includes('周期 ' + n + ' / ' + n),
    )
  }
  const invalid = {
    type: 'lesson',
    title: '错误',
    content: JSON.stringify({ kind: 'schedule', jobs: [['A', -1, 1]] }),
  }
  assert.equal(figureText(invalid), '错误')
})

test('one unambiguous lesson can flag mismatched totals, never partial steps or other policies', async () => {
  const fence = (p) =>
    '\n~~~dsh-visual\n' + JSON.stringify({ type: 'lesson', title: '示例', content: p }) + '\n~~~\n'
  for (const [p, wrong, right, expected] of [
    [pagingCase, '一共访问了五次。', '一共访问了四次。', '访问 4 次'],
    [pagingCase, '总计置换 3 次。', '共置换 2 次。', '置换 2 次'],
    [tree, '共访问 4 个节点。', '共访问三个节点。', '访问 3 次'],
    [graph, '共访问四个顶点。', '共访问两个顶点。', '访问 2 次'],
    [queue, '共5次操作。', '共4次操作。', '操作记录 4 次'],
    [pv, '共执行四次操作。', '实际执行三次操作。', '实际执行 3 次'],
    [pipe, '共需要8个时钟周期。', '共需7拍。', '总周期 7 拍'],
    [jobs, 'CPU 共工作了7个时间单位。', 'CPU共工作了3个时间单位。', '运行 3'],
  ]) {
    const [issue] = await problems(wrong + fence(p))
    assert(issue?.includes(expected), wrong + ' → ' + issue)
    assert.deepEqual(await problems(right + fence(p)), [])
  }
  for (const text of [
    '前两次共缺页1次。',
    '第 2 次访问。',
    '总计置换3次？',
    '如果增加页框，总共命中2次。',
    'LRU 共缺页4次。',
    '> 共访问5次。',
    '共访问5次。' + fence(tree),
  ]) {
    assert.deepEqual(await problems(text + fence(pagingCase)), [], text)
  }
  assert.deepEqual(await problems('没有转发共需8拍。' + fence(pipe)), [])
})
