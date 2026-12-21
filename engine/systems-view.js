import { controlIcon } from './control-icon.js'
import { local, narrative } from '../locale/language.js'
import { pvOp, schedulers, replacement } from '../systems.js'
import { shownFrame } from '../timeline.js'
import {
  systemState,
  systemFrames,
  systemSummary,
  jobStats,
  scheduleNames,
  stageNames,
} from './systems.js'
import { el, box } from './view.js'
import css from './systems.css'

document.head.appendChild(document.createElement('style')).textContent = css
const count = (n) => Array.from({ length: n }, (_, i) => i)
const hint = (...items) => el('span', 'muted', ...items)
const heading = (a, b) => box('operation', el('strong', '', a), hint(b))
const results = (...entries) =>
  box(
    'results',
    ...entries.map(([key, value]) => box('', el('small', 'muted', key), el('b', '', value))),
  )
const chip = (text, cls = '') => el('span', 'chip ' + cls, text)
const row = (title, ...parts) => box('line', hint(title), ...parts)
function picker(name, items, selected, onChange) {
  const field = el('select', '')
  field.setAttribute('aria-label', name)
  for (const key of items) field.add(new Option(String(key).toUpperCase(), key))
  field.value = selected
  field.onchange = () => onChange(field.value)
  return field
}
function btn(label, onClick) {
  const button = el('button', '', label)
  button.type = 'button'
  button.onclick = onClick
  return button
}

export function setupSystems(ctx, restored, controls) {
  const { lesson: p, state: s } = ctx
  Object.assign(s, systemState(p, ctx.spec.static ? {} : restored))
  ctx.sequence = systemFrames(p, s)
  // Only width changes affect how many columns fit in the card.
  let width = ctx.root.clientWidth
  new ResizeObserver(() => {
    if (width !== ctx.root.clientWidth) {
      width = ctx.root.clientWidth
      ctx.draw()
    }
  }).observe(ctx.root)
  if (ctx.spec.static) return
  const panel = box('tools system-tools')
  controls.append(panel)
  const change = (fields, step = 0) => {
    Object.assign(s, fields)
    ctx.sequence = systemFrames(p, s)
    ctx.jump(step, ctx.sequence.length)
  }
  if (p.kind === 'pv') {
    const actor = el('input', '')
    actor.type = 'text'
    actor.maxLength = 8
    actor.placeholder = local('进程名', 'Process name')
    actor.setAttribute('aria-label', local('进程名', 'Process name'))
    actor.oninput = () => actor.setCustomValidity('')
    function run(action) {
      const op = [actor.value.trim(), action]
      const why =
        ctx.frame >= 60
          ? local('已记录 60 步，请回退或重置。', '60 steps recorded. Go back or reset.')
          : !pvOp(op)
            ? local('请填写不含空格的进程名。', 'Enter a process name without spaces.')
            : ''
      actor.setCustomValidity(why)
      if (why) return actor.reportValidity()
      change({ ops: [...s.ops.slice(0, ctx.frame), op] }, ctx.frame + 1)
    }
    panel.append(
      actor,
      btn(local('P 申请', 'P · Acquire'), () => run('P')),
      btn(local('V 释放', 'V · Release'), () => run('V')),
      el(
        'small',
        '',
        local(
          '手动操作从当前步继续，替换后续步骤。',
          'Manual operations continue from here and replace later steps.',
        ),
      ),
    )
  } else if (p.kind === 'schedule') {
    const quantum = picker(
      local('时间片', 'Time slice'),
      count(60).map((i) => i + 1),
      s.quantum,
      (v) => change({ quantum: Number(v) }),
    )
    const slice = el('span', '', local('时间片 ', 'Time slice '), quantum)
    slice.hidden = s.policy !== 'rr'
    panel.append(
      local('调度策略', 'Scheduling'),
      picker(local('调度策略', 'Scheduling'), schedulers, s.policy, (policy) => {
        slice.hidden = policy !== 'rr'
        change({ policy })
      }),
      slice,
    )
  } else if (p.kind === 'paging') {
    panel.append(
      local('置换策略', 'Replacement'),
      picker(local('置换策略', 'Replacement'), replacement, s.policy, (policy) =>
        change({ policy }, ctx.frame),
      ),
      local('页框数', 'Frames'),
      picker(local('页框数', 'Frames'), [1, 2, 3, 4, 5, 6], s.slots, (v) =>
        change({ slots: Number(v) }, ctx.frame),
      ),
    )
  } else {
    const toggle = btn('', () => {
      change({ forwarding: !s.forwarding })
      sync()
    })
    function sync() {
      toggle.setAttribute('aria-pressed', s.forwarding)
      toggle.textContent = s.forwarding
        ? local('数据转发已开启', 'Forwarding on')
        : local('数据转发已关闭', 'Forwarding off')
    }
    sync()
    panel.append(toggle)
  }
}

function pvView(p, s, seq, i, ctx) {
  const fixed = ctx.spec.static
  const x = seq[i]
  const op = (actor, action) => actor + ' · ' + action + '(S)'
  const history = box('events')
  const start = fixed ? 0 : Math.max(0, Math.min(i - 4, s.ops.length - 8))
  for (const [index, [actor, action]] of s.ops.entries()) {
    if (!fixed && (index < start || index >= start + 8)) continue
    const step = index + 1
    const skipped = step <= i && seq[step].event === 'blocked'
    history.append(
      chip(
        step + '  ' + op(actor, action) + (skipped ? narrative(' 未执行', ' Skipped') : ''),
        skipped ? 'warn' : step === i ? 'now' : step < i ? 'past' : '',
      ),
    )
  }
  const balance = box(
    'balance',
    box(
      '',
      hint(narrative('信号量 S', 'Semaphore S')),
      box(
        'delta',
        ...(i ? [el('span', 'muted', x.before), controlIcon('forward', 16)] : []),
        el('b', x.value < 0 ? 'warn' : '', x.value),
      ),
    ),
    box('', hint(narrative('可用资源', 'Available')), el('b', '', Math.max(0, x.value))),
    box('', hint(narrative('阻塞进程', 'Blocked')), el('b', '', x.waiting.length)),
  )
  const queue = row(
    narrative('等待队列', 'Wait queue'),
    ...(x.waiting.length
      ? x.waiting.map((v, k) =>
          chip(v + (k === 0 ? narrative(' · 队首', ' · Front') : ''), k === 0 ? 'warn' : ''),
        )
      : [hint(narrative('空', 'Empty'))]),
  )
  const labels = {
    pass: narrative('申请成功', 'Acquired'),
    wait: narrative('进入等待', 'Wait'),
    blocked: narrative('仍在阻塞', 'Still blocked'),
    wake: narrative('唤醒 ', 'Wake ') + x.woken,
    release: narrative('释放资源', 'Release'),
  }
  return [
    heading(
      i ? op(x.actor, x.op) : narrative('计数信号量', 'Counting semaphore'),
      i ? labels[x.event] : narrative('初值 S = ', 'Initial S = ') + x.value,
    ),
    s.ops.length
      ? history
      : hint(
          fixed
            ? narrative('尚无操作', 'No operations yet')
            : narrative(
                '输入进程名，选择 P 或 V 开始。',
                'Enter a process name and select P or V to start.',
              ),
        ),
    ...(x.executed < i
      ? [
          hint(
            narrative('操作记录 ', 'Operation log ') +
              i +
              narrative(' 次，实际执行 ', ', executed ') +
              x.executed +
              narrative(' 次', ''),
          ),
        ]
      : []),
    balance,
    queue,
  ]
}

function table(headers, rows, cls = '') {
  const header = el('tr', '', ...headers.map((h) => el('th', '', h)))
  const body = el('tbody', '')
  for (const cells of rows)
    body.append(el('tr', '', ...cells.map((c) => (c instanceof Element ? c : el('td', '', c)))))
  return el('table', 'sys-table ' + cls, el('thead', '', header), body)
}

function cpuView(p, s, seq, i, ctx) {
  const x = seq[i]
  const name = (k) => p.jobs[k][0]
  const marker = (k) => el('span', 'pid p' + k, name(k))
  const timeline = box('gantt')
  const perRow = Math.max(8, Math.min(30, Math.floor((ctx.root.clientWidth - 42) / 28)))
  const length = seq.length - 1
  for (let start = 0; start < length; start += perRow) {
    const stop = Math.min(start + perRow, length)
    const strip = box('strip'),
      ticks = box('ticks')
    strip.style.gridTemplateColumns = ticks.style.gridTemplateColumns =
      'repeat(' + (stop - start) + ',minmax(0,1fr))'
    for (let t = start; t < stop; t++) {
      const k = seq[t + 1].cpu
      const cell = box(
        (t >= i ? 'future' : k === null ? 'idle' : 'p' + k) + (t === i - 1 ? ' here' : ''),
        t >= i ? '' : k === null ? '–' : name(k).length <= 2 ? name(k) : '#' + (k + 1),
      )
      cell.title =
        t + '–' + (t + 1) + (t >= i ? '' : k === null ? narrative(' 空闲', ' Idle') : ' ' + name(k))
      strip.append(cell)
      ticks.append(el('small', '', t))
    }
    ticks.lastElementChild.append(el('span', '', stop))
    timeline.append(strip, ticks)
  }
  const stats = jobStats(p.jobs, x)
  const rows = p.jobs.map(([id, arrival, burst], k) => {
    return [
      el('td', '', marker(k), id.length > 2 ? ' #' + (k + 1) : ''),
      arrival,
      burst,
      el('td', k === x.cpu ? 'now' : '', x.left[k]),
      stats.waiting[k],
      stats.turnaround[k] ?? '—',
    ]
  })
  const label =
    s.policy.toUpperCase() +
    ' · ' +
    scheduleNames[s.policy] +
    (s.policy === 'rr' ? ' (q = ' + s.quantum + ')' : '')
  const line =
    i === length
      ? results(
          [narrative('完成时刻', 'Completion'), i],
          [narrative('平均等待', 'Avg. wait'), stats.averageWaiting],
          [narrative('平均周转', 'Avg. turnaround'), stats.averageTurnaround],
        )
      : row(
          't = ' + i,
          chip(
            !i
              ? narrative('初态', 'Initial state')
              : x.cpu === null
                ? narrative('CPU 空闲', 'CPU idle')
                : narrative('刚运行 ', 'Last running ') + name(x.cpu),
            'now',
          ),
          hint(narrative('等待 CPU', 'Waiting for CPU')),
          ...(x.ready.length ? x.ready.map((k) => chip(name(k))) : [hint(narrative('无', 'None'))]),
        )
  return [
    heading(
      label,
      narrative('时间 ', 'Time ') +
        x.time +
        ' / ' +
        length +
        narrative(' · 运行 ', ' · Running ') +
        x.busy +
        narrative(' · 空闲 ', ' · Idle ') +
        x.idle,
    ),
    timeline,
    line,
    table(
      [
        narrative('进程', 'Process '),
        narrative('到达', 'Arrival'),
        narrative('服务', 'Burst'),
        narrative('剩余', 'Remaining'),
        narrative('等待', 'Waiting'),
        narrative('周转', 'Turnaround'),
      ],
      rows,
    ),
  ]
}

// Keep the current column visible on small displays. Earlier and later
// columns are reachable with the same player as every other lesson.
function columns(width, length, index, minWidth, firstWidth) {
  const n = Math.max(3, Math.floor((width - 40 - firstWidth) / minWidth))
  const start = Math.max(1, Math.min(length - n + 1, index - n + 3))
  return count(Math.min(length, n)).map((x) => x + start)
}
function pageView(p, s, seq, i, ctx) {
  const x = seq[i]
  const cols = columns(ctx.root.clientWidth, p.refs.length, i, 36, 52)
  const stat = row(
    narrative('访问串', 'References'),
    ...p.refs.map((v, k) => chip(v, k + 1 === i ? 'now' : k + 1 < i ? 'past' : '')),
  )
  const data = count(s.slots).map((j) => [
    narrative('框 ', 'Frame ') + (j + 1),
    ...cols.map((k) => {
      if (k > i) return '·'
      const state = seq[k]
      return el(
        'td',
        state.index === j ? (state.hit ? 'pass' : 'miss') : k === i ? 'past' : '',
        state.slots[j] ?? '—',
      )
    }),
  ])
  data.push([
    narrative('结果', 'Result'),
    ...cols.map((k) =>
      k > i
        ? ''
        : el(
            'td',
            seq[k].hit ? 'pass' : 'miss',
            seq[k].hit ? narrative('命中', 'Hit') : narrative('缺页', 'Fault'),
          ),
    ),
  ])
  const out = [
    heading(
      s.policy.toUpperCase() + ' · ' + s.slots + narrative(' 个页框', ' frames'),
      i
        ? narrative('访问页 ', 'Page ') +
            x.ref +
            narrative(' · 第 ', ' · Reference ') +
            i +
            narrative(' 次', '')
        : narrative('按从左到右的顺序访问', 'Follow the reference string from left to right'),
    ),
    stat,
    table([narrative('访问页', 'Page '), ...cols.map((k) => p.refs[k - 1])], data, 'paging'),
    results(
      [narrative('缺页次数', 'Faults'), x.faults],
      [narrative('命中次数', 'Hits'), x.hits],
      [narrative('缺页率', 'Fault rate'), x.rate],
    ),
  ]
  out.push(
    hint(
      narrative('装入空框 ', 'Free-frame loads ') +
        (x.faults - x.replacements) +
        narrative(' 次 · 置换 ', ' · Replacements ') +
        x.replacements +
        narrative(' 次', ''),
    ),
  )
  if (s.policy === 'clock')
    out.push(
      row(
        narrative('访问位', 'Reference bits'),
        ...x.bits.map((b, j) => {
          const bit = chip(String(b), j === x.hand ? 'now' : '')
          if (j === x.hand) bit.prepend(controlIcon('down'))
          return bit
        }),
        hint(narrative('指针指向框 ', 'Pointer at frame ') + (x.hand + 1)),
      ),
    )
  return out
}

function pipeView(p, s, seq, i, ctx) {
  const x = seq[i],
    n = seq.length - 1
  const cols = columns(ctx.root.clientWidth, n, i, 43, 46)
  const instructions = box('isa')
  const data = p.instructions.map((text, k) => {
    const stage = x.stages[k]
    instructions.append(
      box(
        'inst',
        el('strong', '', 'I' + (k + 1)),
        el('code', '', text),
        stage ? chip(stageNames[stage], stage) : hint('—'),
      ),
    )
    return [
      'I' + (k + 1),
      ...cols.map((j) => {
        const value = j <= i ? seq[j].stages[k] : ''
        return el(
          'td',
          value + (j === i ? ' here' : ''),
          value === 'stall'
            ? narrative('停', 'Stall')
            : value === 'hold'
              ? narrative('冻', 'Hold')
              : value,
        )
      }),
    ]
  })
  return [
    heading(
      narrative('五级流水线 · ', 'Five-stage pipeline · ') +
        (s.forwarding ? narrative('有转发', 'Forwarding') : narrative('无转发', 'No forwarding')),
      narrative('时钟周期 ', 'Clock cycle ') + i + ' / ' + n,
    ),
    instructions,
    table([narrative('周期', 'Cycle'), ...cols], data, 'pipe'),
    row(
      ...[
        narrative('IF 取指', 'IF Fetch'),
        narrative('ID 译码', 'ID Decode'),
        narrative('EX 执行', 'EX Execute'),
        narrative('MEM 访存', 'MEM Memory'),
        narrative('WB 写回', 'WB Write back'),
      ].map((v) => hint(v)),
      hint(
        narrative('已完成 ', 'Done ') +
          x.completed +
          ' / ' +
          p.instructions.length +
          narrative(' 条', ' instructions'),
      ),
      chip(narrative('停顿 ', 'Stalls ') + x.stalls + narrative(' 拍', ' cycles'), 'warn'),
    ),
    hint(
      narrative(
        '源操作数均在 EX 使用，WB 先写、ID 后读。停 = 译码等待，冻 = 取指冻结。',
        'Operands are used in EX. WB writes before ID reads. Stall = waiting in decode. Hold = fetch frozen.',
      ),
    ),
  ]
}

const views = { pv: pvView, schedule: cpuView, paging: pageView, pipeline: pipeView }
export function systemsView(ctx) {
  const { lesson: p, state: s, sequence: seq } = ctx
  const i = shownFrame(ctx.spec, ctx.frame, seq.length)
  const note = seq[i].note
  // Base the width on the timeline, not the subset visible at this step.
  const count = seq.length - 1
  if (p.kind === 'pv') ctx.preferredWidth = Math.max(520, 48 + 96 * Math.min(8, count))
  if (p.kind === 'schedule') ctx.preferredWidth = Math.max(550, 64 + 40 * count)
  if (p.kind === 'paging') ctx.preferredWidth = Math.max(520, 92 + 63 * p.refs.length)
  if (p.kind === 'pipeline') ctx.preferredWidth = Math.max(640, 92 + 57 * count)
  const parts = views[p.kind](p, s, seq, i, ctx)
  const view = box('sequence systems', ...parts, box('note', note))
  view.dataset.frames = seq.length
  ctx.summary = systemSummary(p, s, seq[i])
  return view
}
