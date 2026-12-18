import { narrative as local } from '../locale/language.js'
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
      note: local(
        'P 先减 1，结果为负就阻塞。V 先加 1，结果不大于 0 时唤醒队首。',
        'P decrements S and blocks if S becomes negative. V increments S and wakes the first waiting process if S is still zero or negative.',
      ),
    },
  ]
  for (const [actor, op] of ops) {
    const before = value
    let note, event, woken
    if (waiting.includes(actor)) {
      event = 'blocked'
      note =
        actor +
        local(' 仍在等待队列中，无法执行 ', ' is still waiting and cannot perform ') +
        op +
        local('。信号量保持不变。', '. The semaphore is unchanged.')
    } else if (op === 'P') {
      value--
      if (value < 0) {
        waiting.push(actor)
        event = 'wait'
        note =
          local('减 1 后 S < 0，', 'After decrementing, S < 0. ') +
          actor +
          local(' 阻塞，排到等待队列末尾。', ' blocks and joins the end of the queue.')
      } else {
        event = 'pass'
        note =
          local('减 1 后 S ≥ 0，', 'After decrementing, S ≥ 0. ') +
          actor +
          local(' 申请成功，继续运行。', ' acquires the resource and continues.')
      }
    } else {
      value++
      if (value <= 0) {
        woken = waiting.shift()
        event = 'wake'
        note =
          local('加 1 后 S ≤ 0，唤醒队首 ', 'After incrementing, S ≤ 0. Wake the first process ') +
          woken +
          local('。它转入就绪态，不再重复执行 P。', '. It becomes ready without repeating P.')
      } else {
        event = 'release'
        note = local(
          '加 1 后 S > 0，没有等待进程，增加一份可用资源。',
          'After incrementing, S > 0. No process is waiting. One more resource is available.',
        )
      }
    }
    if (event !== 'blocked') executed++
    steps.push({ actor, op, before, value, waiting: waiting.slice(), note, event, woken, executed })
  }
  return steps
}

export const scheduleNames = {
  get fcfs() {
    return local('先来先服务', 'First come, first served')
  },
  get sjf() {
    return local('短作业优先', 'Shortest job first')
  },
  get srtf() {
    return local('最短剩余时间优先', 'Shortest remaining time first')
  },
  get rr() {
    return local('时间片轮转', 'Round robin')
  },
  get hrrn() {
    return local('高响应比优先', 'Highest response ratio next')
  },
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
  snap(
    null,
    local(
      '每一步运行一个时间单位。到达时刻相同按输入顺序进入就绪队列。',
      'Each step is one time unit. Simultaneous arrivals enter the ready queue in input order.',
    ),
  )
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
    if (cpu === null)
      note = local('没有已到达的就绪进程，CPU 空闲。', 'No ready process has arrived. The CPU is idle.')
    else {
      const [name, start, burst] = jobs[cpu]
      if (before === cpu) note = name + local(' 继续运行。', ' continues running.')
      else if (before !== null)
        note =
          name +
          local(' 剩余时间更短，抢占 ', ' has a shorter remaining time and preempts ') +
          jobs[before][0] +
          local('。', '. ')
      else if (policy === 'hrrn')
        note =
          name +
          local(
            ' 的响应比最高，(等待时间 + 服务时间) / 服务时间 = ',
            ' has the highest response ratio (wait + burst) / burst = ',
          ) +
          Number(((time - start + burst) / burst).toFixed(3)) +
          local('。', '. ')
      else if (policy === 'sjf' || policy === 'srtf')
        note =
          name +
          local(' 的', ' has the shortest ') +
          (policy === 'sjf' ? local('服务', 'burst') : local('剩余', 'remaining')) +
          local('时间最短，为 ', ' time of ') +
          left[cpu] +
          local('。', '. ')
      else note = name + local(' 从就绪队首获得 CPU。', ' takes the CPU from the front of the queue.')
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
        note =
          note.trimEnd() +
          local('', ' ') +
          jobs[cpu][0] +
          local(' 在 t = ', ' finishes at t = ') +
          time +
          local(' 完成。', '.')
      } else if (policy === 'rr' && used === quantum) {
        ready.push(cpu)
        current = null
        note =
          note.trimEnd() +
          local('', ' ') +
          local('时间片用完，', 'The time slice expires. ') +
          jobs[cpu][0] +
          local(
            ' 在同期到达的进程之后排到队尾。',
            ' joins the end of the queue after simultaneous arrivals.',
          )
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
  const frames = [
    {
      ...snapshot(),
      note: local(
        '页框初始为空。访问的页不在内存中就会缺页，即使还有空页框。',
        'Frames start empty. A reference to an absent page causes a fault even if a frame is free.',
      ),
    },
  ]
  for (const [t, ref] of refs.entries()) {
    let index = slots.indexOf(ref),
      victim = null,
      reason
    const hit = index >= 0
    if (hit) {
      hits++
      reason =
        local('页 ', 'Page ') +
        ref +
        local(' 已在页框 ', ' is in frame ') +
        (index + 1) +
        local('，本次命中。', '. Hit.')
    } else {
      faults++
      index = slots.indexOf(null)
      if (index >= 0)
        reason =
          local('还有空位，直接装入页框 ', 'Free space available. Load into frame ') +
          (index + 1) +
          local('。', '. ')
      else {
        if (policy === 'fifo') {
          index = hand
          reason = local(
            '最早装入，命中不会改变装入次序',
            'was loaded first. Hits do not change this order',
          )
        } else if (policy === 'lru') {
          index = recent.indexOf(Math.min(...recent))
          reason =
            local('上次访问在第 ', 'was last used at reference ') +
            (recent[index] + 1) +
            local(' 次，距现在最久', ', the least recent')
        } else if (policy === 'opt') {
          const next = slots.map((v) => {
            const i = refs.indexOf(v, t + 1)
            return i < 0 ? Infinity : i
          })
          index = next.indexOf(Math.max(...next))
          reason =
            next[index] === Infinity
              ? local(
                  '后续不再访问（并列时选较小的页框号）',
                  'will not be used again (ties go to the lower frame index)',
                )
              : local('下次在第 ', 'will next be used at reference ') +
                (next[index] + 1) +
                local(' 次才访问，距现在最远', ', the farthest in the future')
        } else {
          let cleared = 0
          while (bits[hand]) {
            bits[hand] = 0
            cleared++
            hand = (hand + 1) % count
          }
          index = hand
          reason =
            (cleared
              ? local('指针先清除 ', 'has a zero reference bit after clearing ') +
                cleared +
                local(' 个访问位，', cleared === 1 ? ' reference bit' : ' reference bits')
              : '') + local('在此遇到访问位 0', cleared ? '' : 'has a zero reference bit')
        }
        victim = slots[index]
        replacements++
        reason =
          local('淘汰页 ', 'Evict page ') +
          victim +
          local('，', ', which ') +
          reason +
          local('。装入页 ', '. Load page ') +
          ref +
          local('。', '. ')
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
  get IF() {
    return local('取指', 'Fetch')
  },
  get ID() {
    return local('译码', 'Decode')
  },
  get EX() {
    return local('执行', 'Execute')
  },
  get MEM() {
    return local('访存', 'Memory')
  },
  get WB() {
    return local('写回', 'Write back')
  },
  get hold() {
    return local('取指冻结', 'Fetch held')
  },
  get stall() {
    return local('译码停顿', 'Decode stalled')
  },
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
          local(' 需要 I', ' needs I') +
          (wait.index + 1) +
          local(' 的 ', ' with value ') +
          wait.reg +
          local('。', '. ') +
          (forwarding
            ? local(
                '加载结果在访存结束才可用，即使转发也要停顿一拍。',
                'Load data is ready only after MEM. Forwarding still requires a one-cycle stall.',
              )
            : local(
                '未开启转发，译码阶段要等到写回周期才能读寄存器。',
                'Without forwarding, ID must wait for WB to read the register.',
              )) +
          local('本拍 EX 插入气泡。', 'Insert a bubble in EX this cycle.')
        return 'stall'
      }
      return ['EX', 'MEM', 'WB'][cycle - ex]
    })
    if (!cycle)
      note = local(
        '五级顺序单发射。每列一个时钟周期，白格表示该指令未占用流水级。',
        'Five stages, single issue, in order. Each column is one cycle. Blank cells are inactive.',
      )
    else if (cycle === total)
      note =
        local('共 ', 'Total ') +
        total +
        local(' 拍，理想用时 ', ' cycles. Ideal time ') +
        (instructions.length + 4) +
        local(' 拍，数据相关引入 ', ' cycles. Data hazards add ') +
        stalls +
        local(' 拍停顿。', ' stall cycles.')
    else if (!note) {
      focus = stages.indexOf('EX')
      const lead = focus >= 0 ? focus : stages.findIndex(Boolean)
      note =
        'I' + (lead + 1) + local(' 进入', ' enters ') + stageNames[stages[lead]] + local('阶段。', '.')
      if (focus >= 0 && rows[focus].wait)
        note +=
          local('所需的 ', ' needs ') + rows[focus].wait.reg + local(' 已可用。', ', now available.')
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
        local('已执行 ', 'Completed ') +
          x.executed +
          local(' 次', x.executed === 1 ? ' time' : ' times'),
        local('等待 [', 'Waiting [') + x.waiting.join(', ') + ']',
        x.note,
      ]
        .filter(Boolean)
        .join(local('。', '. '))
    case 'paging':
      return [
        s.policy.toUpperCase() + ' · ' + s.slots + local(' 个页框', ' frames'),
        x.ref != null && local('访问页 ', 'Page ') + x.ref,
        local('页框 [', 'Frames [') + x.slots.map((v) => v ?? local('空', 'Empty')).join(', ') + ']',
        local('缺页 ', 'Faults ') +
          x.faults +
          local(' 次，命中 ', ', hits ') +
          x.hits +
          local(' 次，置换 ', ', replacements ') +
          x.replacements +
          local(' 次，缺页率 ', ', fault rate ') +
          x.rate,
        s.policy === 'clock' &&
          local('访问位 [', 'Reference bits [') +
            x.bits.join(', ') +
            local(']，指针指向框 ', '], pointer at frame ') +
            (x.hand + 1),
        x.note,
      ]
        .filter(Boolean)
        .join(local('。', '. '))
    case 'schedule': {
      const stats = jobStats(p.jobs, x)
      return [
        s.policy.toUpperCase() + (s.policy === 'rr' ? ' (q = ' + s.quantum + ')' : ''),
        't = ' + x.time + local('，运行 ', ', running ') + x.busy + local('，空闲 ', ', idle ') + x.idle,
        stats.averageWaiting != null &&
          local('平均等待 ', 'Avg. wait ') +
            stats.averageWaiting +
            local('，平均周转 ', ', mean turnaround ') +
            stats.averageTurnaround,
        ...p.jobs.map(
          ([id], i) =>
            id +
            local(' 剩余 ', ' Remaining ') +
            x.left[i] +
            local('，等待 ', ', wait ') +
            stats.waiting[i] +
            local('，周转 ', ', turnaround ') +
            (stats.turnaround[i] ?? '—'),
        ),
        x.note,
      ]
        .filter(Boolean)
        .join(local('。', '. '))
    }
    case 'pipeline':
      return [
        s.forwarding ? local('有转发', 'Forwarding') : local('无转发', 'No forwarding'),
        local('已完成 ', 'Done ') +
          x.completed +
          local(' 条，停顿 ', ' instructions, stalls ') +
          x.stalls +
          local(' 拍', ' cycles'),
        x.stages.map((v, k) => 'I' + (k + 1) + ' ' + (stageNames[v] || '—')).join(local('，', ', ')),
        x.note,
      ].join(local('。', '. '))
  }
}
