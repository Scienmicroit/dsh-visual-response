import { quizPrompts, quizState } from '../engine/quiz-state.js'
import { plainDiagramLabel } from './diagram-labels.js'
import { local } from '../locale/language.js'
import { boardItems } from '../board.js'
import { normalizeDrawing } from '../drawing.js'
import { geography } from '../geography.js'
import { compile, lessonControls, detailNote, localizedSketchWarning, restoreDetail } from '../math.js'
import { linear, sorts } from '../lessons.js'
import { systems, checkSystem } from '../systems.js'
import { progress as positionLabel, shownFrame } from '../timeline.js'
import { systemFrames, systemState, systemSummary } from '../engine/systems.js'
import { calendarSelection, scheduleData } from '../schedule.js'
import { tableData, tableState, visibleRows } from '../table.js'
import { chartRanges, pieNotice } from '../engine/range.js'
import { sortTree, sortRun, sortRows, sortStage, sortTotal, validSortInput } from '../engine/steps.js'
import { graphTrace, linearSteps, treeTrace, structureState } from '../engine/traversal.js'

const lines = (...parts) => parts.filter(Boolean).join('\n')
const step = (i, n) => local('第 ', 'Step ') + (i + 1) + ' / ' + n + local(' 步', '')
const cell = (v) =>
  String(v ?? '—')
    .replace(/\r?\n/g, ' ')
    .replaceAll('|', '\\|')
function table(columns, rows) {
  const row = (a) => '| ' + a.map(cell).join(' | ') + ' |'
  return lines(row(columns), row(columns.map(() => '---')), ...rows.map(row))
}

function panel(item, index, state) {
  const { kind, title } = item
  if (kind === 'metric')
    return lines((item.label || title) + ' ' + item.value + (item.unit || ''), item.detail)
  if (kind === 'compare')
    return lines(title, ...item.options.map((o) => o.name + ' · ' + o.points.join(local('；', '. '))))
  if (kind === 'table') {
    const { columns } = item
    const query = tableState(state['table' + index], columns.length)
    const rows = visibleRows(tableData(item).rows, query)
    return lines(
      title,
      query.query && local('筛选「', 'Filter “') + query.query + local('」', '” '),
      query.order &&
        local('按', 'By ') +
          columns[query.column] +
          (query.order === 1 ? local('升序', ' (ascending)') : local('降序', ' (descending)')),
      rows.length ? table(columns, rows) : local('没有匹配的行', 'No matching rows'),
    )
  }
  if (kind === 'map')
    return lines(
      title,
      ...geography(item).points.map((p) =>
        lines(
          p.name +
            local('（纬度 ', ' (latitude ') +
            p.lat +
            local('°，经度 ', '°, longitude ') +
            p.lon +
            local('°）', '°)'),
          p.note,
        ),
      ),
    )
  const { rows } = scheduleData(item)
  const done = calendarSelection(rows, state['calendar' + index])
  return lines(
    title,
    ...rows.map((r) =>
      [
        r.date && (done.has(r.index) ? '[x]' : '[ ]'),
        r.date,
        [r.start, r.end].filter(Boolean).join(' – '),
        r.name,
        r.progress != null && r.progress + '%',
        r.overlap && local('时间重叠', 'Overlapping times'),
      ]
        .filter(Boolean)
        .join(' '),
    ),
  )
}

function drawing(p, language) {
  const { nodes, edges, root } = normalizeDrawing(p, language)
  if (root) return nodes.map((n) => '  '.repeat(n.depth) + n.label).join('\n')
  const labels = new Map(nodes.map((n) => [n.id, n.label]))
  const isolated = new Map(labels)
  const links = edges.map(({ from, to, label, arrow }) => {
    isolated.delete(from)
    isolated.delete(to)
    return (
      labels.get(from) +
      (label ? local('（', ' (') + label + local('）', ')') : '') +
      (arrow ? ' → ' : ' — ') +
      labels.get(to)
    )
  })
  return lines(...links, ...isolated.values())
}

// Turn only the arithmetic subset accepted by the lesson grammar into math.
// Never run the function program in the host, even if the renderer failed.
function curve({ name, expr }, values) {
  try {
    if (expr.includes('^')) return name // XOR in the custom function runtime
    const math = expr.replace(/\b[a-zA-Z]\w*\b/g, (id) =>
      values.has(id) ? '(' + values.get(id) + ')' : id,
    )
    compile(math)
    return name + ' · y = ' + math.replaceAll('Math.', '').replaceAll('**', '^')
  } catch {
    return name
  }
}

function plot(type, p, { hidden = [], zoom, visibleX }, values) {
  const shown = ({ name }) => !hidden.includes(name)
  if (
    !Array.isArray(zoom) ||
    zoom.length !== 2 ||
    !(zoom[0] >= 0 && zoom[1] <= 100 && zoom[0] < zoom[1])
  )
    zoom = undefined
  const window =
    zoom &&
    (p.kind === 'bar'
      ? local('类别显示范围 ', 'Visible category range ')
      : local('横轴显示范围 ', 'Visible x range ')) +
      zoom.map((n) => Number(n.toFixed(2)) + '%').join(local(' 至 ', ' to '))
  if (type === 'function')
    return lines(
      window,
      'x ∈ [' + (p.x || [-10, 10]).join(', ') + ']',
      p.curves
        .filter(shown)
        .map((c) => curve(c, values))
        .join('\n') || local('没有显示的曲线', 'No curves shown'),
    )
  const series = p.kind === 'pie' ? p.series : p.series.filter(shown)
  if (!series.length) return local('没有显示的数据系列', 'No series shown')
  const unit = p.unit && local('单位 ', 'Unit ') + p.unit
  if (p.kind === 'scatter') {
    const xs = series.flatMap((s) => s.data.map(([x]) => x))
    const [lo, hi] = chartRanges(p).x ?? [Math.min(...xs), Math.max(...xs)]
    const [a, b] =
      Array.isArray(visibleX) &&
      visibleX.length === 2 &&
      visibleX.every(Number.isFinite) &&
      visibleX[0] <= visibleX[1]
        ? visibleX
        : (zoom ?? [0, 100]).map((n) => (n === 100 ? hi : lo + (n / 100) * (hi - lo)))
    const points = series.map((s) => {
      const shown = s.data.filter(([x]) => a <= x && x <= b)
      return (
        shown.length &&
        s.name + '  ' + shown.map(([x, y]) => '(' + x + ', ' + y + ')').join(local('、', ', '))
      )
    })
    return lines(unit, window, lines(...points) || local('没有显示的数据', 'No data shown'))
  }
  const [first, last] =
    zoom && ['line', 'bar'].includes(p.kind)
      ? zoom.map((n) => Math.round((n / 100) * (p.labels.length - 1)))
      : [0, p.labels.length - 1]
  const rows = []
  for (let i = first; i <= last; i++) {
    if (p.kind === 'pie' && hidden.includes(String(p.labels[i]))) continue
    rows.push([p.labels[i], ...series.map((s) => s.data[i])])
  }
  return lines(
    unit,
    window,
    p.kind === 'pie' && rows.length && pieNotice(p, hidden),
    rows.length
      ? table([local('类别', 'Category'), ...series.map((s) => s.name)], rows)
      : local('没有显示的数据', 'No data shown'),
  )
}

function blocks(items, pad = '') {
  if (!items?.length) return pad + local('跳过', 'Skip')
  const next = (a) => blocks(a, pad + '  ')
  return lines(
    ...items.map((b) => {
      if (typeof b === 'string') return pad + b
      if (b.call) return pad + local('调用 ', 'Call ') + b.call
      if (b.if)
        return lines(
          pad + local('如果 ', 'If ') + b.if,
          next(b.then),
          pad + local('否则', 'Else'),
          next(b.else),
        )
      if (b.switch)
        return lines(
          pad + local('按 ', 'Switch on ') + b.switch + local(' 选择', ''),
          ...b.cases.map(([k, a]) =>
            lines(pad + local('  分支 ', '  Case ') + k, blocks(a, pad + '    ')),
          ),
        )
      if (b.until)
        return lines(
          pad + local('重复', 'Repeat'),
          next(b.body),
          pad + local('直到 ', 'Until ') + b.until,
        )
      return lines(
        pad + (b.while ? local('当 ', 'While ') + b.while : local('循环 ', 'For ') + b.for),
        next(b.body),
      )
    }),
  )
}

function quiz(p, state) {
  const { q, choice, chosen, reveal } = quizState(p, state)
  const together = p.kind === 'quizSet' && ['vertical', 'horizontal'].includes(p.layout)
  const prompts = together && quizPrompts(p.questions)
  const hint = state.hintOpen === true && !reveal && !(chosen && p.grading === 'chat')
  const letter = (n) => String.fromCharCode(65 + n)
  return (together ? p.questions : [q])
    .map((item, i) => {
      if (together && !reveal && Array.isArray(state.retry) && !state.retry.includes(i)) return ''
      const selected = together ? state.answers?.[i] : choice
      const feedback = reveal && item.feedback?.[selected]
      return lines(
        together ? i + 1 + '. ' + prompts[i] : item.question,
        item.diagram && blocks(item.diagram.blocks),
        ...item.options.map((option, n) => letter(n) + '. ' + option),
        (reveal || (p.kind !== 'quizSet' && chosen)) &&
          local('我的选择 ', 'My answer ') + letter(selected),
        hint && (!together || state.current === i) && item.hint,
        together &&
          reveal &&
          (selected === item.answer ? local('答对了', 'Correct') : local('答错了', 'Incorrect')),
        feedback && feedback !== item.why && feedback,
        reveal && local('正确选项 ', 'Correct answer ') + letter(item.answer),
        reveal && item.why,
      )
    })
    .filter(Boolean)
    .join('\n\n')
}

function lesson(spec, p, state, frame, fallback) {
  if (spec.static) state = {}
  if (p.kind === 'matrix') return lines(...p.rows.map((row) => '[ ' + row.join('  ') + ' ]'))
  if (p.kind === 'ns') return blocks(p.blocks)
  if (p.kind === 'quiz' || p.kind === 'quizSet') return quiz(p, state)
  if (systems.includes(p.kind)) {
    // A failed preview can supply an incomplete scenario. Bound the workload
    // before attempting to recover the transcript from the saved data.
    checkSystem(
      p,
      () => {},
      (ok, message) => {
        if (!ok) throw Error(message)
      },
    )
    const s = systemState(p, state)
    const seq = systemFrames(p, s)
    const i = shownFrame(spec, frame, seq.length)
    return lines(positionLabel(p.kind, i, seq.length), systemSummary(p, s, seq[i]))
  }
  if (p.kind === 'tree' || p.kind === 'graph') {
    const { order, start } = structureState(p, state)
    const tree = p.kind === 'tree' && treeTrace(p.nodes, order)
    const nodes = tree ? tree.nodes.map((n) => n.value) : p.nodes
    const edges = tree ? tree.edges : p.edges
    const visits = tree ? tree.visits : graphTrace(p, order, start).map((v) => v.current)
    const position = shownFrame(spec, frame, visits.length + 1)
    const visited = visits.slice(0, position).map((i) => nodes[i])
    return lines(
      positionLabel(p.kind, position, visits.length + 1),
      tree
        ? {
            preorder: local('前序', 'Preorder'),
            inorder: local('中序', 'Inorder'),
            postorder: local('后序', 'Postorder'),
            level: local('层序', 'Level-order'),
          }[order] + local('遍历', ' traversal')
        : order.toUpperCase() + local(' · 起点 ', ' · Start ') + nodes[start],
      local('节点 ', 'Nodes ') + nodes.join(local('、', ', ')),
      edges
        .map(([a, b]) => {
          const link = tree
            ? tree.nodes[a].left === b
              ? local(' 左→ ', ' Left → ')
              : local(' 右→ ', ' Right → ')
            : p.directed
              ? ' → '
              : ' — '
          return nodes[a] + link + nodes[b]
        })
        .join(local('，', ', ')),
      visited.length
        ? local('已访问 ', 'Visited ') + visited.join(' → ')
        : local('尚未访问', 'Unvisited'),
      position === visits.length &&
        position < nodes.length &&
        local('另有 ', 'Also ') + (nodes.length - position) + local(' 个不可达', ' unreachable'),
    )
  }
  // A failed initial frame may still have untrusted progress from local
  // storage. Keep the same limits as the player before generating steps.
  if (spec.static && sorts.includes(p.kind) && p.view === 'tree') {
    const tree = sortTree(sortRun(p.kind, spec.numbers))
    const label = (n) => (n.pivot ? local('枢轴 ', 'Pivot ') : '') + '[' + n.values.join(', ') + ']'
    function branch(n) {
      return n.children.length
        ? lines(
            '#' + n.pass + ' ' + label(n) + ' → ' + n.children.map(label).join(' | '),
            ...n.children.map(branch),
          )
        : ''
    }
    return branch(tree) || label(tree)
  }
  let sequence, run
  if (spec.static && (sorts.includes(p.kind) || p.kind === 'trace')) {
    sequence = sortRows(spec, p) ?? p.steps
  } else if (sorts.includes(p.kind)) {
    const a = state.numbers
    run = sortRun(p.kind, validSortInput(p.kind, a) ? a : spec.numbers)
    sequence = run.frames
  } else if (linear.includes(p.kind)) {
    sequence = linearSteps(p, structureState(p, state).ops)
  } else if (p.kind === 'trace') sequence = p.steps
  if (!sequence) return
  function describe({ values, note, key, hole, op, badge, executed, code }, i) {
    const text = p.names
      ? values.map((v, k) => p.names[k] + ' = ' + v).join(local('，', ', '))
      : '[' + values.join(', ') + ']'
    return lines(
      sortStage(p.kind, sequence, i),
      badge ??
        (spec.static ? '' : (positionLabel(p.kind, i, sequence.length) ?? step(i, sequence.length))),
      op,
      text,
      key != null && 'key = ' + key,
      hole != null && local('待写下标 ', 'Next write index ') + hole,
      note,
      spec.static && sorts.includes(p.kind) && code,
      executed < i &&
        local('已执行 ', 'Completed ') +
          executed +
          local(' 次，未执行 ', ', pending ') +
          (i - executed) +
          local(' 次。', '.'),
    )
  }
  if (spec.static && linear.includes(p.kind)) {
    const last = shownFrame(spec, frame, sequence.length)
    return lines(positionLabel(p.kind, last, sequence.length), describe(sequence[last], last))
  }
  if (spec.static || fallback) {
    if (!spec.static && sequence.length > 80) {
      const last = sequence.length - 1
      return lines(
        describe(sequence[0], 0),
        local('共 ', 'Total ') +
          sequence.length +
          local(' 个画面，此处列出初始和最终状态。', ' frames. Initial and final states shown.'),
        describe(sequence[last], last),
      )
    }
    return sequence.map(describe).join('\n\n')
  }
  const i = Math.min(frame, sequence.length - 1)
  return lines(
    p.diagram && blocks(p.diagram.blocks),
    run?.count && sequence[i].phase !== 'complete' && sortTotal(run),
    describe(sequence[i], i),
  )
}

function flowText(content) {
  const [header, ...lines] = content.trim().split(/\r?\n/)
  if (!/^(graph|flowchart)\s+(?:TD|TB|LR|RL|BT)\s*;?$/.test(header)) return
  const nodes = new Map(),
    links = [],
    used = new Set()
  for (const row of lines) {
    if (!row.trim() || /^\s*(?:%%|style\s|class(?:Def)?\s|linkStyle\s)/.test(row)) continue
    const parts = row
      .trim()
      .replace(/;$/, '')
      .split(/\s*-->\s*(?:\|([^|]+)\|\s*)?/)
    let last
    for (let i = 0; i < parts.length; i += 2) {
      const m = /^([a-zA-Z_]\w*)(?:\[([^\[\]]+)\]|\{([^{}]+)\}|\(([^()]+)\)|\(\(([^()]+)\)\))?$/.exec(
        parts[i],
      )
      if (!m) return
      const id = m[1]
      const label = plainDiagramLabel((m[2] || m[3] || m[4] || m[5] || '').replace(/^"|"$/g, ''))
      if (label) nodes.set(id, label)
      else if (!nodes.has(id)) nodes.set(id, id)
      if (last) {
        links.push([last, plainDiagramLabel(parts[i - 1] || ''), id])
        used.add(last)
        used.add(id)
      }
      last = id
    }
  }
  if (!links.length) return
  return [
    ...links.map(
      ([a, c, b]) =>
        nodes.get(a) + (c ? local('（', ' (') + c + local('）', ')') : '') + ' → ' + nodes.get(b),
    ),
    ...[...nodes].filter(([id]) => !used.has(id)).map(([, name]) => name),
  ].join('\n')
}

// For a failed image, only unambiguous labels are useful. Do not echo the
// diagram source, comments, styles, definitions or hidden text.
function labels({ type, content }) {
  if (type === 'svg' && typeof DOMParser !== 'undefined' && !/<!DOCTYPE/i.test(content)) {
    const doc = new DOMParser().parseFromString(content, 'image/svg+xml')
    if (doc.documentElement.localName !== 'svg' || doc.querySelector('parsererror')) return
    for (const el of doc.querySelectorAll('*')) {
      if (
        !['svg', 'g', 'text', 'tspan'].includes(el.localName) ||
        el.matches(
          '[hidden],[aria-hidden="true"],[display="none"],[visibility="hidden"],[opacity="0"],[fill="none"]',
        ) ||
        /(?:display\s*:\s*none|visibility\s*:\s*hidden|opacity\s*:\s*0(?:\.0+)?(?:\s*;|\s*$))/i.test(
          el.getAttribute('style'),
        )
      )
        el.remove()
    }
    return lines(...Array.from(doc.querySelectorAll('text'), (e) => e.textContent.trim()))
  }
  if (type !== 'diagram') return
  const [header, ...body] = content.trim().split(/\r?\n/)
  const names = []
  function add(label) {
    // Allow comparison expressions but keep markup out of text-only fallbacks.
    const text = plainDiagramLabel(label.trim())
    if (!/<(?:[!?/]|[a-z][\w:-]*(?:\s+[^<>]*)?\/?>)/i.test(text)) names.push(text)
  }
  for (const line of body) {
    if (/^\s*(?:click|class|style|linkStyle|subgraph|end)/i.test(line) || line.includes('%%')) continue
    if (/^sequenceDiagram\b/.test(header)) {
      const m =
        /^\s*(?:participant\s+\S+\s+as\s+|(?:Note\s+[^:]+|\S+[-=]+>>?[+-]?\S+)\s*:\s*)(.+)$/i.exec(line)
      if (m) add(m[1])
    } else if (/^(graph|flowchart)\s/.test(header)) {
      const nodes = /\b[\w-]{1,80}(?:\[([^\[\]]+)\]|\{([^{}]+)\}|\(([^()]+)\))/g
      for (const m of line.matchAll(nodes)) {
        const label = (m[1] || m[2] || m[3]).trim().replace(/^"(.*)"$/, '$1')
        add(label)
      }
    }
  }
  return lines(...new Set(names))
}

// Only serialize known fields. Other renderers supply visible, filtered text
// from the current frame. A failed render must never fall back to raw content.
export function figureText(spec, snapshot = {}, visible = '', fallback = false) {
  const { total, view = {} } = snapshot || {}
  const state = snapshot?.state || {}
  const frame = Number.isInteger(snapshot?.frame) && snapshot.frame >= 0 ? snapshot.frame : 0
  let text,
    detail,
    sliders = spec.controls || [],
    progress = total ? step(frame, total) : ''
  const value = (c) => (Number.isFinite(state[c.key]) ? state[c.key] : c.value)
  try {
    if (['board', 'chart', 'function', 'drawing', 'lesson'].includes(spec.type)) {
      const p = typeof spec.content === 'string' ? JSON.parse(spec.content) : spec.content
      if (spec.type === 'function' || spec.type === 'lesson') {
        const selected = !spec.static && restoreDetail(p, view.detail)
        if (selected?.mode !== 'original' && !(visible && ['chord', 'incline'].includes(p.kind)))
          detail = detailNote(selected ? { ...p.detail, ...selected } : p.detail)
      }
      if (spec.type === 'board')
        text = boardItems(p)
          .filter((e) => e.item)
          .map(({ item, index }) => panel(item, index, spec.static ? {} : state))
          .join('\n\n')
      else if (spec.type === 'drawing') text = drawing(p, spec.language)
      else if (spec.type === 'lesson') {
        sliders = lessonControls(p)
        text = lesson(spec, p, state, frame, fallback)
        if (!text && !visible && p.expr) {
          compile(p.expr)
          text = 'f(x) = ' + p.expr.replaceAll('Math.', '').replaceAll('**', '^')
        }
        if (text) progress = ''
      } else
        text = plot(
          spec.type,
          p,
          spec.static ? {} : view,
          new Map(sliders.map((c) => [c.key, value(c)])),
        )
    } else if (spec.type === 'formula') text = '$$\n' + spec.content + '\n$$'
    else if (spec.type === 'diagram') text = flowText(spec.content) || visible || labels(spec)
    else if (!visible) text = labels(spec)
  } catch {
    // A partial or invalid spec may reach the text-only fallback.
  }
  const controls = sliders.map((c) => c.label + ' = ' + value(c))
  const body = text || visible
  return lines(
    spec.title,
    progress,
    controls.join(local('，', ', ')),
    body,
    !body.includes(localizedSketchWarning()) && detail,
    spec.description,
  ).trim()
}
