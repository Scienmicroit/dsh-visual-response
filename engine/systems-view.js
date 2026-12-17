import { integer, pvOp, schedulers, replacement } from '../systems.js'
import { semaphore, schedule, scheduleNames, paging, pipeline, stageNames } from './systems.js'
import { el, box } from './view.js'
import css from './systems.css'

document.head.appendChild(document.createElement('style')).textContent = css
const number = (v) => Number(v.toFixed(2))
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
  const panel = box('tools system-tools')
  controls.append(panel)
  let compute
  const change = (fields, step = 0) => {
    Object.assign(s, fields)
    ctx.sequence = compute()
    ctx.jump(step, ctx.sequence.length)
  }
  if (p.kind === 'pv') {
    s.ops =
      Array.isArray(restored.ops) && restored.ops.length <= 60 && restored.ops.every(pvOp)
        ? restored.ops
        : (p.ops ?? [])
    compute = () => semaphore(p.initial ?? 1, s.ops)
    const actor = el('input', '')
    actor.type = 'text'
    actor.maxLength = 8
    actor.placeholder = '进程名'
    actor.setAttribute('aria-label', '进程名')
    actor.oninput = () => actor.setCustomValidity('')
    function run(action) {
      const op = [actor.value.trim(), action]
      const why =
        ctx.frame >= 60 ? '已记录 60 步，请回退或重置。' : !pvOp(op) ? '请填写不含空格的进程名。' : ''
      actor.setCustomValidity(why)
      if (why) return actor.reportValidity()
      change({ ops: [...s.ops.slice(0, ctx.frame), op] }, ctx.frame + 1)
    }
    panel.append(
      actor,
      btn('P 申请', () => run('P')),
      btn('V 释放', () => run('V')),
      el('small', '', '手动操作从当前步继续，替换后续步骤。'),
    )
  } else if (p.kind === 'schedule') {
    s.policy = schedulers.includes(restored.policy) ? restored.policy : (p.policy ?? 'fcfs')
    s.quantum = integer(restored.quantum, 1, 60) ? restored.quantum : (p.quantum ?? 2)
    compute = () => schedule(p.jobs, s.policy, s.quantum)
    const quantum = picker(
      '时间片',
      count(60).map((i) => i + 1),
      s.quantum,
      (v) => change({ quantum: Number(v) }),
    )
    const slice = el('span', '', '时间片 ', quantum)
    slice.hidden = s.policy !== 'rr'
    panel.append(
      '调度策略',
      picker('调度策略', schedulers, s.policy, (policy) => {
        slice.hidden = policy !== 'rr'
        change({ policy })
      }),
      slice,
    )
  } else if (p.kind === 'paging') {
    s.policy = replacement.includes(restored.policy) ? restored.policy : (p.policy ?? 'fifo')
    s.slots = integer(restored.slots, 1, 6) ? restored.slots : (p.slots ?? 3)
    compute = () => paging(p.refs, s.slots, s.policy)
    panel.append(
      '置换策略',
      picker('置换策略', replacement, s.policy, (policy) => change({ policy }, ctx.frame)),
      '页框数',
      picker('页框数', [1, 2, 3, 4, 5, 6], s.slots, (v) => change({ slots: Number(v) }, ctx.frame)),
    )
  } else {
    s.forwarding =
      typeof restored.forwarding === 'boolean' ? restored.forwarding : (p.forwarding ?? true)
    compute = () => pipeline(p.instructions, s.forwarding)
    const toggle = btn('', () => {
      change({ forwarding: !s.forwarding })
      sync()
    })
    function sync() {
      toggle.setAttribute('aria-pressed', s.forwarding)
      toggle.textContent = s.forwarding ? '数据转发已开启' : '数据转发已关闭'
    }
    sync()
    panel.append(toggle)
  }
  ctx.sequence = compute()
  // React to changes in card width, including entering full screen. Height
  // changes from fitting an inline card must not recursively trigger a draw.
  let width = innerWidth
  window.addEventListener('resize', () => {
    if (width !== innerWidth) {
      width = innerWidth
      ctx.draw()
    }
  })
}

function pvView(p, s, seq, i) {
  const x = seq[i]
  const op = (actor, action) => actor + ' · ' + action + '(S)'
  const history = box('events')
  const start = Math.max(0, Math.min(i - 4, s.ops.length - 8))
  for (const [index, [actor, action]] of s.ops.entries()) {
    if (index < start || index >= start + 8) continue
    const step = index + 1
    history.append(chip(step + '  ' + op(actor, action), step === i ? 'now' : step < i ? 'past' : ''))
  }
  const balance = box(
    'balance',
    box(
      '',
      hint('信号量 S'),
      box(
        'delta',
        ...(i ? [el('span', 'muted', x.before), ' → '] : []),
        el('b', x.value < 0 ? 'warn' : '', x.value),
      ),
    ),
    box('', hint('可用资源'), el('b', '', Math.max(0, x.value))),
    box('', hint('阻塞进程'), el('b', '', x.waiting.length)),
  )
  const queue = row(
    '等待队列',
    ...(x.waiting.length
      ? x.waiting.map((v, k) => chip(v + (k === 0 ? ' · 队首' : ''), k === 0 ? 'warn' : ''))
      : [hint('空')]),
  )
  const labels = {
    pass: '申请成功',
    wait: '进入等待',
    blocked: '仍在阻塞',
    wake: '唤醒 ' + x.woken,
    release: '释放资源',
  }
  return [
    heading(i ? op(x.actor, x.op) : '计数信号量', i ? labels[x.event] : '初值 S = ' + x.value),
    s.ops.length ? history : hint('输入进程名，选择 P 或 V 开始。'),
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

function cpuView(p, s, seq, i) {
  const x = seq[i]
  const name = (k) => p.jobs[k][0]
  const marker = (k) => el('span', 'pid p' + k, name(k))
  const timeline = box('gantt')
  const perRow = Math.max(8, Math.min(30, Math.floor((innerWidth - 42) / 28)))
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
      cell.title = t + '–' + (t + 1) + (t >= i ? '' : k === null ? ' 空闲' : ' ' + name(k))
      strip.append(cell)
      ticks.append(el('small', '', t))
    }
    ticks.lastElementChild.append(el('span', '', stop))
    timeline.append(strip, ticks)
  }
  const averages = [0, 0]
  const rows = p.jobs.map(([id, arrival, burst], k) => {
    const end = x.done[k],
      turnaround = end === null ? null : end - arrival
    const waiting = Math.max(0, (end ?? i) - arrival - (burst - x.left[k]))
    averages[0] += waiting
    averages[1] += turnaround ?? 0
    return [
      el('td', '', marker(k), id.length > 2 ? ' #' + (k + 1) : ''),
      arrival,
      burst,
      el('td', k === x.cpu ? 'now' : '', x.left[k]),
      waiting,
      turnaround ?? '—',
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
          ['完成时刻', i],
          ['平均等待', number(averages[0] / rows.length)],
          ['平均周转', number(averages[1] / rows.length)],
        )
      : row(
          't = ' + i,
          chip(!i ? '初态' : x.cpu === null ? 'CPU 空闲' : '刚运行 ' + name(x.cpu), 'now'),
          hint('等待 CPU'),
          ...(x.ready.length ? x.ready.map((k) => chip(name(k))) : [hint('无')]),
        )
  return [
    heading(label, '时间 ' + i + ' / ' + length),
    timeline,
    line,
    table(['进程', '到达', '服务', '剩余', '等待', '周转'], rows),
  ]
}

// Keep the current column visible on small displays. Earlier and later
// columns are reachable with the same player as every other lesson.
function columns(length, index, minWidth, firstWidth) {
  const n = Math.max(3, Math.floor((innerWidth - 40 - firstWidth) / minWidth))
  const start = Math.max(1, Math.min(length - n + 1, index - n + 3))
  return count(Math.min(length, n)).map((x) => x + start)
}
function pageView(p, s, seq, i) {
  const x = seq[i]
  const cols = columns(p.refs.length, i, 36, 52)
  const stat = row(
    '访问串',
    ...p.refs.map((v, k) => chip(v, k + 1 === i ? 'now' : k + 1 < i ? 'past' : '')),
  )
  const data = count(s.slots).map((j) => [
    '框 ' + (j + 1),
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
    '结果',
    ...cols.map((k) =>
      k > i ? '' : el('td', seq[k].hit ? 'pass' : 'miss', seq[k].hit ? '命中' : '缺页'),
    ),
  ])
  const out = [
    heading(
      s.policy.toUpperCase() + ' · ' + s.slots + ' 个页框',
      i ? '访问页 ' + x.ref + ' · 第 ' + i + ' 次' : '按从左到右的顺序访问',
    ),
    stat,
    table(['访问页', ...cols.map((k) => p.refs[k - 1])], data, 'paging'),
    results(
      ['缺页次数', x.faults],
      ['命中次数', i - x.faults],
      ['缺页率', i ? number((100 * x.faults) / i) + '%' : '—'],
    ),
  ]
  if (s.policy === 'clock')
    out.push(
      row(
        '访问位',
        ...x.bits.map((b, j) => chip((j === x.hand ? '↓ ' : '') + b, j === x.hand ? 'now' : '')),
        hint('指针指向框 ' + (x.hand + 1)),
      ),
    )
  return out
}

function pipeView(p, s, seq, i) {
  const x = seq[i],
    n = seq.length - 1
  const cols = columns(n, i, 43, 46)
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
          value === 'stall' ? '停' : value === 'hold' ? '冻' : value,
        )
      }),
    ]
  })
  return [
    heading('五级流水线 · ' + (s.forwarding ? '有转发' : '无转发'), '时钟周期 ' + i + ' / ' + n),
    instructions,
    table(['周期', ...cols], data, 'pipe'),
    row(
      ...['IF 取指', 'ID 译码', 'EX 执行', 'MEM 访存', 'WB 写回'].map((v) => hint(v)),
      chip('停顿 ' + x.stalls + ' 拍', 'warn'),
    ),
    hint('源操作数均在 EX 使用，WB 先写、ID 后读。停 = 译码等待，冻 = 取指冻结。'),
  ]
}

const views = { pv: pvView, schedule: cpuView, paging: pageView, pipeline: pipeView }
export function systemsView(ctx) {
  const { lesson: p, state: s, sequence: seq } = ctx
  const i = Math.min(ctx.frame, seq.length - 1)
  const note = seq[i].note
  const parts = views[p.kind](p, s, seq, i)
  const view = box('sequence systems', ...parts, box('note', note))
  view.dataset.frames = seq.length
  const frame = seq[i]
  ctx.summary = [
    parts[0].innerText || parts[0].textContent,
    note,
    p.kind === 'pv'
      ? 'S = ' + frame.value + '，等待 [' + frame.waiting.join(', ') + ']'
      : p.kind === 'paging'
        ? '页框 [' + frame.slots.map((v) => v ?? '空').join(', ') + ']，缺页 ' + frame.faults + ' 次'
        : p.kind === 'schedule'
          ? p.jobs.map(([id], j) => id + ' 剩余 ' + frame.left[j]).join('，')
          : frame.stages.map((v, k) => 'I' + (k + 1) + ' ' + (stageNames[v] || '—')).join('，'),
  ].join('。')
  return view
}
