import { controlIcon } from './control-icon.js'
import { narrative as local } from '../locale/language.js'
import { setupSet, setView } from './quiz-set.js'
import { everydayKinds, everydayState } from '../everyday.js'
import { everydayView } from './everyday-view.js'
import { softwareKinds } from '../software.js'
import { softwareView, watchSoftware } from './software-view.js'
import { setupPractice, setupQuiz, quiz } from './practice.js'
import { sortTree, sortRun, sortRows, sortStage, sortTotal } from './steps.js'
import css from './lesson.css'
export { png } from './snapshot.js'

import { el, box } from './view.js'
import { nsView } from './ns.js'
import { linear, timed } from '../lessons.js'
import { progress } from '../timeline.js'
import { systems } from '../systems.js'
import { setupSystems, systemsView } from './systems-view.js'
import { structureControls, structureView } from './structures.js'
import { lessonControls, mathKinds, compile } from '../math.js'
import { mathView } from './math-view.js'
document.head.appendChild(document.createElement('style')).textContent = css
const structures = [...linear, 'tree', 'graph']
render.setup = (ctx, restored, controls) => {
  const p = ctx.lesson
  if (p.kind === 'quizSet') {
    setupSet(ctx, restored)
    return false
  }
  if (p.kind === 'quiz') {
    setupQuiz(ctx, restored)
    return false
  }
  if (ctx.spec.static && (p.kind === 'trace' || ctx.spec.numbers)) return false
  if (everydayKinds.includes(p.kind)) {
    Object.assign(ctx.state, everydayState(p, ctx.spec.static ? {} : restored))
    return false
  }
  if (softwareKinds.includes(p.kind)) watchSoftware(ctx)
  if (p.expr) ctx.fn = compile(p.expr)
  const sliders = lessonControls(p)
  if (!ctx.spec.static) ctx.spec.controls = sliders
  else for (const { key, value } of sliders) ctx.state[key] = value
  if (systems.includes(p.kind)) setupSystems(ctx, restored, controls)
  if (structures.includes(p.kind)) structureControls(ctx, restored, controls)
  if (ctx.spec.static || !timed.includes(p.kind)) return false
  setupPractice(ctx, restored)
  return true
}

function sine({ lesson, state }) {
  const a = state.a ?? lesson.a ?? 1,
    w = state.w ?? lesson.w ?? 1
  const fmt = (x) => Number(x.toFixed(3))
  const label = 'y = ' + (a === 1 ? '' : a + ' ') + 'sin(' + (w === 1 ? '' : w) + 'x)'
  const view = box(
    'wave',
    box('legend', el('strong', '', label), el('span', '', local('基准  sin(x)', 'Reference sin(x)'))),
  )
  const ns = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(ns, 'svg')
  svg.setAttribute('viewBox', '0 0 620 260')
  svg.setAttribute('role', 'img')
  svg.setAttribute('aria-label', label)
  const add = (tag, attrs, t = '') => {
    const n = document.createElementNS(ns, tag)
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v)
    n.textContent = t
    svg.append(n)
  }
  const scale = 100 / Math.max(2, a)
  for (let i = 0; i <= 4; i++) {
    const x = 45 + i * 140
    add('path', { d: 'M' + x + ' 12v210', stroke: 'var(--rule)' })
    add(
      'text',
      { x, y: 245, 'text-anchor': 'middle', fill: 'currentColor' },
      ['0', 'π', '2π', '3π', '4π'][i],
    )
  }
  for (const v of [-a, 0, a]) {
    const y = 118 - v * scale
    add('path', {
      d: 'M45 ' + y + 'h560',
      stroke: v ? 'var(--rule)' : 'var(--muted)',
      'stroke-dasharray': v ? '5 3' : 'none',
    })
    if (!v && a < 0.4) continue
    add(
      'text',
      {
        x: 38,
        y: y + 5 + (a < 0.2 ? -Math.sign(v) * 5 : 0),
        'text-anchor': 'end',
        fill: 'currentColor',
      },
      v,
    )
  }
  for (const base of [true, false]) {
    const d = Array.from(
      { length: 841 },
      (_, i) =>
        fmt(45 + (i * 2) / 3) +
        ',' +
        fmt(118 - scale * (base ? 1 : a) * Math.sin(((i * Math.PI) / 210) * (base ? 1 : w))),
    )
    add('path', {
      d: 'M' + d.join(' '),
      stroke: base ? 'var(--muted)' : 'var(--accent)',
      'stroke-width': base ? 1.35 : 1.8,
      'vector-effect': 'non-scaling-stroke',
      'stroke-dasharray': base ? '5 4' : 'none',
      fill: 'none',
    })
  }
  view.append(
    svg,
    box(
      'readout',
      local('振幅 ', 'Amplitude ') +
        a +
        local('　角频率 ', ' Angular frequency ') +
        w +
        local('　周期 ≈ ', ' Period ≈ ') +
        fmt((2 * Math.PI) / w) +
        local('　频率 ≈ ', ' Frequency ≈ ') +
        fmt(w / (2 * Math.PI)),
    ),
  )
  return view
}
function emptySequence() {
  return el('span', 'empty-sequence', local('[] 空序列', '[] Empty sequence'))
}
function traceOverview({ steps, names, lines }, colorFor) {
  const list = el('ol', 'trace-overview')
  if (steps[0].badge) list.classList.add('sort-overview')
  // Share the column count across steps, even as the number of items changes.
  list.style.setProperty('--columns', Math.max(1, ...steps.map((s) => s.values.length)))
  steps.forEach(({ note, code, values, focus, line, badge, sorted }) => {
    if (lines) code = line + '  ' + lines[line - 1]
    const caption = box('trace-caption', el('strong', '', note))
    if (code) caption.append(el('code', '', code))
    const cells = box('trace-values')
    if (!values.length) cells.append(emptySequence())
    values.forEach((v, i) => {
      const cell = box('trace-value', el('small', '', names?.[i] ?? '[' + i + ']'), el('b', '', v))
      if (names && colorFor(names[i])) cell.firstChild.style.color = colorFor(names[i])
      if (i === focus || (sorted > 0 && i < sorted) || (sorted < 0 && i >= values.length + sorted))
        cell.classList.add('focused')
      cells.append(cell)
    })
    // A selection of snapshots may skip operations, include setup, or
    // combine many events. Only the simulation can supply a step badge.
    const row = el('li', '', caption, cells)
    if (badge) row.prepend(el('span', 'trace-number', badge))
    list.append(row)
  })
  return list
}
// Each step is a complete snapshot. Rewinding or seeking never depends on
// which frame was last painted, and source lines are only displayed as text.
function linkedTrace(ctx, i) {
  const { steps, lines, diagram, names } = ctx.lesson
  const { note, line, block, code, values, focus } = steps[i]
  const stage = box('sequence linked-trace')
  stage.dataset.frames = steps.length
  const panes = box('panes')
  if (diagram) {
    const view = nsView(diagram)
    view.querySelector('[data-block="' + block + '"]').setAttribute('aria-current', 'step')
    panes.append(view)
  }
  if (lines) {
    const program = el('ol', 'program')
    for (const [n, source] of lines.entries()) {
      const item = el('li', '', el('small', '', n + 1), el('code', '', source))
      item.dataset.line = n + 1
      if (n + 1 === line) item.setAttribute('aria-current', 'step')
      program.append(item)
    }
    panes.append(program)
  }
  if (panes.childElementCount) stage.append(panes)
  if (code && !lines) stage.append(box('operation', el('code', '', code)))
  const vars = box('variables')
  const summary = []
  if (!values.length) {
    vars.append(emptySequence())
    summary.push(local('空序列 []', 'Empty sequence []'))
  }
  values.forEach((value, n) => {
    const name = names?.[n] ?? '[' + n + ']'
    const cell = box('variable', el('code', '', name))
    if (ctx.colorFor(name)) cell.firstChild.style.color = ctx.colorFor(name)
    if (steps[i - 1] && steps[i - 1].values[n] !== value && n < steps[i - 1].values.length) {
      cell.classList.add('changed')
      cell.append(el('span', '', steps[i - 1].values[n], controlIcon('forward')))
    }
    if (n === focus) cell.classList.add('focused')
    cell.append(el('b', '', value))
    vars.append(cell)
    summary.push(name + ' = ' + value)
  })
  stage.append(vars, box('note', note))
  ctx.summary = [
    line ? local('第 ', 'Line ') + line + local(' 行', '') : code,
    block ? local('图块 ', 'Block ') + block : '',
    summary.join(local('，', ', ')),
    note,
  ]
    .filter(Boolean)
    .join(local('。', '. '))
  return stage
}

function sequence(ctx) {
  const { lesson: p, frame, state } = ctx
  if (!ctx.sequence || ctx.input !== state.numbers) {
    ctx.input = state.numbers
    ctx.sort = p.steps ? null : sortRun(p.kind, state.numbers)
    ctx.sequence = p.steps || ctx.sort.frames
  }
  const seq = ctx.sequence
  if (p.names || p.diagram || p.lines) return linkedTrace(ctx, Math.min(frame, seq.length - 1))
  const columns = p.steps ? Math.max(...p.steps.map((s) => s.values.length)) : state.numbers.length
  ctx.preferredWidth = Math.max(500, columns * 102 + 36)
  const index = Math.min(frame, seq.length - 1)
  const { note, code, focus, peer, key, hole, values } = seq[index]
  const label = sortStage(p.kind, seq, index)
  const row = box('cells')
  if (!values.length) row.append(emptySequence())
  values.forEach((v, i) =>
    row.append(
      box(
        'cell' +
          (i === focus ? ' active' : '') +
          (i === peer ? ' peer' : '') +
          (i === hole ? ' hole' : ''),
        el('b', '', v),
        el('small', '', '[' + i + ']' + (i === hole ? local(' 待写', ' pending') : '')),
      ),
    ),
  )
  const head = box(
    'operation',
    el(
      'code',
      '',
      code ||
        progress(p.kind, index, seq.length) ||
        local('第 ', 'Step ') + (index + 1) + local(' 步', ''),
    ),
  )
  const total = ctx.sort?.count && seq[index].phase !== 'complete' ? sortTotal(ctx.sort) : ''
  if (label) {
    const position = box('sort-progress', el('strong', 'sort-stage', label))
    if (total) position.append(el('small', 'sort-total', total))
    head.prepend(position)
  }
  if (['insertion', 'shell'].includes(p.kind)) head.append(el('strong', 'held', 'key = ' + (key ?? '—')))
  const stage = box('sequence', head, row, box('note', note))
  stage.dataset.frames = seq.length
  ctx.summary =
    (label ? label + local('，', ', ') : '') +
    (total ? total + local('，', ', ') : '') +
    local('数组 [', 'Array [') +
    values.join(', ') +
    ']' +
    (key === undefined ? '' : local('，key = ', ', key = ') + key) +
    (hole === undefined ? '' : local('，待写下标 ', ', write index ') + hole) +
    local('。', '. ') +
    (code || '') +
    local('。', '. ') +
    note
  return stage
}
function recursionTree(ctx) {
  const { kind } = ctx.lesson
  const run = sortRun(kind, ctx.spec.numbers)
  const tree = sortTree(run)
  function draw(node) {
    const tag = node.pivot ? local('枢轴', 'Pivot') : node.pass ? '#' + node.pass : ''
    const label = box('sort-label', el('b', '', node.values.join(', ')))
    if (tag) label.append(el('small', '', tag))
    const group = box('sort-branch' + (node.pivot ? ' sort-pivot' : ''), label)
    group.style.flexGrow = String(node.values.length)
    if (node.children.length) {
      const row = box('sort-children', ...node.children.map(draw))
      row.style.setProperty('--first', (50 * node.children[0].values.length) / node.values.length + '%')
      row.style.setProperty(
        '--last',
        (50 * node.children.at(-1).values.length) / node.values.length + '%',
      )
      group.append(row)
    }
    return group
  }
  const note =
    kind === 'merge'
      ? local(
          '从上往下拆分，奇数段左侧多一个。# 表示合并顺序。',
          'Split downwards. Odd ranges have one extra item on the left. # marks merge order.',
        )
      : local(
          '每段取末项为枢轴，归位后分治两侧。# 表示分区顺序。',
          'Partition around the last element, then recurse on either side. # marks partition order.',
        )
  ctx.preferredWidth = Math.max(530, tree.values.length * 68 + 48)
  const chart = box('sort-tree', draw(tree))
  return box('sort-figure', chart, box('note', tree.children.length ? note : sortTotal(run)))
}

export function render(ctx) {
  const { root, lesson: p } = ctx
  let view
  if (everydayKinds.includes(p.kind)) view = everydayView(ctx)
  else if (mathKinds.includes(p.kind)) view = mathView(ctx)
  else if (systems.includes(p.kind)) view = systemsView(ctx)
  else if (structures.includes(p.kind)) view = structureView(ctx)
  else if (p.kind === 'sine') view = sine(ctx)
  else if (softwareKinds.includes(p.kind)) view = softwareView(ctx)
  else if (p.kind === 'ns') view = nsView(p)
  else if (p.kind === 'matrix') {
    view = box('matrix', ...p.rows.flat().map((v) => el('span', '', v)))
    view.style.gridTemplateColumns = 'repeat(' + p.rows[0].length + ',minmax(24px,1fr))'
  } else if (p.kind === 'quizSet') view = setView(ctx)
  else if (p.kind === 'quiz') view = quiz(ctx)
  else if (ctx.spec.static && ctx.spec.numbers && p.view === 'tree') view = recursionTree(ctx)
  else if (ctx.spec.static && (p.kind === 'trace' || ctx.spec.numbers)) {
    const rows = sortRows(ctx.spec, p) ?? p.steps
    view = traceOverview({ ...p, steps: rows }, ctx.colorFor)
    ctx.preferredWidth = Math.max(520, 200 + 96 * Math.max(...rows.map((s) => s.values.length)))
  } else view = sequence(ctx)
  ctx.practiceView?.(view)
  root.replaceChildren(view)
  if (p.kind === 'matrix') ctx.preferredWidth = view.scrollWidth + 56
}
