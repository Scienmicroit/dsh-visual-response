import { instruction, integer, pvOp, replacement, schedulers } from '../systems.js'

// The player, transcript and repair check must simulate the same valid inputs.
// Ignore unrelated fields and invalid or stale saved settings.
export function systemState(p, saved = {}) {
  switch (p.kind) {
    case 'pv':
      return {
        ops:
          Array.isArray(saved.ops) && saved.ops.length <= 60 && saved.ops.every(pvOp)
            ? saved.ops
            : (p.ops ?? []),
      }
    case 'schedule':
      return {
        policy: schedulers.includes(saved.policy) ? saved.policy : (p.policy ?? 'fcfs'),
        quantum: integer(saved.quantum, 1, 60) ? saved.quantum : (p.quantum ?? 2),
      }
    case 'paging':
      return {
        policy: replacement.includes(saved.policy) ? saved.policy : (p.policy ?? 'fifo'),
        slots: integer(saved.slots, 1, 6) ? saved.slots : (p.slots ?? 3),
      }
    case 'pipeline':
      return {
        forwarding: typeof saved.forwarding === 'boolean' ? saved.forwarding : (p.forwarding ?? true),
      }
  }
}

export function systemFrames(p, s) {
  switch (p.kind) {
    case 'pv':
      return semaphore(p.initial ?? 1, s.ops)
    case 'schedule':
      return schedule(p.jobs, s.policy, s.quantum)
    case 'paging':
      return paging(p.refs, s.slots, s.policy)
    case 'pipeline':
      return pipeline(p.instructions, s.forwarding)
  }
}

export function semaphore(initial, ops) {
  const waiting = []
  let value = initial,
    executed = 0
  const steps = [
    {
      value,
      waiting: [],
      executed,
      note: 'P 先减 1，结果为负就阻塞。V 先加 1，结果不大于 0 时唤醒队首。',
    },
  ]
  for (const [actor, op] of ops) {
    const before = value
    let note, event, woken
    if (waiting.includes(actor)) {
      event = 'blocked'
      note = actor + ' 仍在等待队列中，无法执行 ' + op + '。信号量保持不变。'
    } else if (op === 'P') {
      value--
      if (value < 0) {
        waiting.push(actor)
        event = 'wait'
        note = '减 1 后 S < 0，' + actor + ' 阻塞，排到等待队列末尾。'
      } else {
        event = 'pass'
        note = '减 1 后 S ≥ 0，' + actor + ' 申请成功，继续运行。'
      }
    } else {
      value++
      if (value <= 0) {
        woken = waiting.shift()
        event = 'wake'
        note = '加 1 后 S ≤ 0，唤醒队首 ' + woken + '。它转入就绪态，不再重复执行 P。'
      } else {
        event = 'release'
        note = '加 1 后 S > 0，没有等待进程，增加一份可用资源。'
      }
    }
    if (event !== 'blocked') executed++
    steps.push({ actor, op, before, value, waiting: waiting.slice(), note, event, woken, executed })
  }
  return steps
}

export const scheduleNames = {
  fcfs: '先来先服务',
  sjf: '短作业优先',
  srtf: '最短剩余时间优先',
  rr: '时间片轮转',
  hrrn: '高响应比优先',
}
export function schedule(jobs, policy, quantum) {
  const left = jobs.map((j) => j[2]),
    done = jobs.map(() => null),
    ready = [],
    frames = []
  let time = 0,
    busy = 0,
    current = null,
    used = 0,
    completed = 0
  const arrivals = () =>
    jobs.forEach((j, i) => {
      if (j[1] === time) ready.push(i)
    })
  const snap = (cpu, note) =>
    frames.push({
      time,
      busy,
      idle: time - busy,
      cpu,
      note,
      ready: ready.slice(),
      left: left.slice(),
      done: done.slice(),
      current,
    })
  arrivals()
  snap(null, '每一步运行一个时间单位。到达时刻相同按输入顺序进入就绪队列。')
  const compare = (i, j) => {
    if (policy === 'hrrn') {
      // Wait / service comparison without floating point tie-breaking.
      return (time - jobs[j][1]) * jobs[i][2] - (time - jobs[i][1]) * jobs[j][2]
    }
    return left[i] - left[j]
  }
  while (completed < jobs.length) {
    const before = current
    if (ready.length && ((!['fcfs', 'rr'].includes(policy) && current === null) || policy === 'srtf')) {
      ready.sort((i, j) => compare(i, j) || jobs[i][1] - jobs[j][1] || i - j)
      if (current !== null && left[ready[0]] < left[current]) {
        ready.push(current)
        current = null
      }
    }
    if (current === null && ready.length) current = ready.shift()
    const cpu = current
    let note
    if (cpu === null) note = '没有已到达的就绪进程，CPU 空闲。'
    else {
      const [name, start, burst] = jobs[cpu]
      if (before === cpu) note = name + ' 继续运行。'
      else if (before !== null) note = name + ' 剩余时间更短，抢占 ' + jobs[before][0] + '。'
      else if (policy === 'hrrn')
        note =
          name +
          ' 的响应比最高，(等待时间 + 服务时间) / 服务时间 = ' +
          Number(((time - start + burst) / burst).toFixed(3)) +
          '。'
      else if (policy === 'sjf' || policy === 'srtf')
        note = name + ' 的' + (policy === 'sjf' ? '服务' : '剩余') + '时间最短，为 ' + left[cpu] + '。'
      else note = name + ' 从就绪队首获得 CPU。'
      left[cpu]--
      busy++
      used++
    }
    time++
    // Arrivals at the end of an RR slice join before its expired process.
    arrivals()
    if (cpu !== null) {
      if (!left[cpu]) {
        done[cpu] = time
        completed++
        current = null
        note += jobs[cpu][0] + ' 在 t = ' + time + ' 完成。'
      } else if (policy === 'rr' && used === quantum) {
        ready.push(cpu)
        current = null
        note += '时间片用完，' + jobs[cpu][0] + ' 在同期到达的进程之后排到队尾。'
      }
    }
    if (current === null) used = 0
    snap(cpu, note)
  }
  return frames
}

export function paging(refs, count, policy) {
  const slots = Array(count).fill(null),
    recent = Array(count).fill(-1),
    bits = Array(count).fill(0)
  let hand = 0,
    hits = 0,
    faults = 0,
    replacements = 0
  const snapshot = () => ({
    slots: slots.slice(),
    bits: bits.slice(),
    hand,
    faults,
    hits,
    replacements,
    rate: hits + faults ? Number(((100 * faults) / (hits + faults)).toFixed(2)) + '%' : '—',
  })
  const frames = [{ ...snapshot(), note: '页框初始为空。访问的页不在内存中就会缺页，即使还有空页框。' }]
  for (const [t, ref] of refs.entries()) {
    let index = slots.indexOf(ref),
      victim = null,
      reason
    const hit = index >= 0
    if (hit) {
      hits++
      reason = '页 ' + ref + ' 已在页框 ' + (index + 1) + '，本次命中。'
    } else {
      faults++
      index = slots.indexOf(null)
      if (index >= 0) reason = '还有空位，直接装入页框 ' + (index + 1) + '。'
      else {
        if (policy === 'fifo') {
          index = hand
          reason = '最早装入，命中不会改变装入次序'
        } else if (policy === 'lru') {
          index = recent.indexOf(Math.min(...recent))
          reason = '上次访问在第 ' + (recent[index] + 1) + ' 次，距现在最久'
        } else if (policy === 'opt') {
          const next = slots.map((v) => {
            const i = refs.indexOf(v, t + 1)
            return i < 0 ? Infinity : i
          })
          index = next.indexOf(Math.max(...next))
          reason =
            next[index] === Infinity
              ? '后续不再访问（并列时选较小的页框号）'
              : '下次在第 ' + (next[index] + 1) + ' 次才访问，距现在最远'
        } else {
          let cleared = 0
          while (bits[hand]) {
            bits[hand] = 0
            cleared++
            hand = (hand + 1) % count
          }
          index = hand
          reason = (cleared ? '指针先清除 ' + cleared + ' 个访问位，' : '') + '在此遇到访问位 0'
        }
        victim = slots[index]
        replacements++
        reason = '淘汰页 ' + victim + '，' + reason + '。装入页 ' + ref + '。'
      }
      slots[index] = ref
      hand = (index + 1) % count
    }
    bits[index] = 1
    recent[index] = t
    frames.push({ ...snapshot(), index, ref, victim, hit, note: reason })
  }
  return frames
}

export const stageNames = {
  IF: '取指',
  ID: '译码',
  EX: '执行',
  MEM: '访存',
  WB: '写回',
  hold: '取指冻结',
  stall: '译码停顿',
}
export function pipeline(instructions, forwarding) {
  const writers = new Map(),
    rows = []
  for (const [i, text] of instructions.entries()) {
    const { reads, write, load } = instruction(text)
    const fetch = i < 2 ? i + 1 : rows[i - 2].ex,
      decode = i === 0 ? 2 : rows[i - 1].ex
    let ex = decode + 1,
      wait
    for (const r of reads) {
      const writer = writers.get(r)
      if (!writer) continue
      // With no bypass, WB writes before ID reads in the same cycle.
      const need = writer.ex + (forwarding ? (writer.load ? 2 : 1) : 3)
      if (need > ex) {
        ex = need
        wait = { index: writer.i, reg: r }
      }
    }
    const row = { text, i, load, fetch, decode, ex, wait }
    rows.push(row)
    if (write) writers.set(write, row)
  }
  const total = rows.at(-1).ex + 2
  const frames = []
  let stalls = 0
  for (let cycle = 0; cycle <= total; cycle++) {
    let note, focus
    const stages = rows.map(({ i, fetch, decode, ex, wait }) => {
      if (!cycle || cycle < fetch || cycle > ex + 2) return ''
      if (cycle === fetch) return 'IF'
      if (cycle < decode) return 'hold'
      if (cycle === decode) return 'ID'
      if (cycle < ex) {
        focus = i
        stalls++
        note =
          'I' +
          (i + 1) +
          ' 需要 I' +
          (wait.index + 1) +
          ' 的 ' +
          wait.reg +
          '。' +
          (forwarding
            ? '加载结果在访存结束才可用，即使转发也要停顿一拍。'
            : '未开启转发，译码阶段要等到写回周期才能读寄存器。') +
          '本拍 EX 插入气泡。'
        return 'stall'
      }
      return ['EX', 'MEM', 'WB'][cycle - ex]
    })
    if (!cycle) note = '五级顺序单发射。每列一个时钟周期，白格表示该指令未占用流水级。'
    else if (cycle === total)
      note =
        '共 ' +
        total +
        ' 拍，理想用时 ' +
        (instructions.length + 4) +
        ' 拍，数据相关引入 ' +
        stalls +
        ' 拍停顿。'
    else if (!note) {
      focus = stages.indexOf('EX')
      const lead = focus >= 0 ? focus : stages.findIndex(Boolean)
      note = 'I' + (lead + 1) + ' 进入' + stageNames[stages[lead]] + '阶段。'
      if (focus >= 0 && rows[focus].wait) note += '所需的 ' + rows[focus].wait.reg + ' 已可用。'
    }
    frames.push({
      cycle,
      stages,
      note,
      stalls,
      focus,
      completed: rows.filter((r) => r.ex + 2 <= cycle).length,
    })
  }
  return frames
}

export function jobStats(jobs, x) {
  const turnaround = x.done.map((end, i) => (end === null ? null : end - jobs[i][1]))
  const waiting = jobs.map(([, arrival, burst], i) =>
    Math.max(0, (x.done[i] ?? x.time) - arrival - (burst - x.left[i])),
  )
  const mean = (values) => Number((values.reduce((a, b) => a + b, 0) / jobs.length).toFixed(2))
  const complete = !turnaround.includes(null)
  return {
    waiting,
    turnaround,
    averageWaiting: complete ? mean(waiting) : null,
    averageTurnaround: complete ? mean(turnaround) : null,
  }
}

export function systemSummary(p, s, x) {
  switch (p.kind) {
    case 'pv':
      return [
        x.actor && x.actor + ' · ' + x.op + '(S)',
        'S = ' + x.value,
        '已执行 ' + x.executed + ' 次',
        '等待 [' + x.waiting.join(', ') + ']',
        x.note,
      ]
        .filter(Boolean)
        .join('。')
    case 'paging':
      return [
        s.policy.toUpperCase() + ' · ' + s.slots + ' 个页框',
        x.ref != null && '访问页 ' + x.ref,
        '页框 [' + x.slots.map((v) => v ?? '空').join(', ') + ']',
        '缺页 ' +
          x.faults +
          ' 次，命中 ' +
          x.hits +
          ' 次，置换 ' +
          x.replacements +
          ' 次，缺页率 ' +
          x.rate,
        s.policy === 'clock' && '访问位 [' + x.bits.join(', ') + ']，指针指向框 ' + (x.hand + 1),
        x.note,
      ]
        .filter(Boolean)
        .join('。')
    case 'schedule': {
      const stats = jobStats(p.jobs, x)
      return [
        s.policy.toUpperCase() + (s.policy === 'rr' ? ' (q = ' + s.quantum + ')' : ''),
        't = ' + x.time + '，运行 ' + x.busy + '，空闲 ' + x.idle,
        stats.averageWaiting != null &&
          '平均等待 ' + stats.averageWaiting + '，平均周转 ' + stats.averageTurnaround,
        ...p.jobs.map(
          ([id], i) =>
            id +
            ' 剩余 ' +
            x.left[i] +
            '，等待 ' +
            stats.waiting[i] +
            '，周转 ' +
            (stats.turnaround[i] ?? '—'),
        ),
        x.note,
      ]
        .filter(Boolean)
        .join('。')
    }
    case 'pipeline':
      return [
        s.forwarding ? '有转发' : '无转发',
        '已完成 ' + x.completed + ' 条，停顿 ' + x.stalls + ' 拍',
        x.stages.map((v, k) => 'I' + (k + 1) + ' ' + (stageNames[v] || '—')).join('，'),
        x.note,
      ].join('。')
  }
}
