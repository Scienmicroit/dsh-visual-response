import { boardItems } from '../board.js'
import { textSpan as span } from '../engine/measure.js'
import { nsSize } from '../engine/ns.js'
import { scheduleData } from '../schedule.js'
import { svgViewBox } from '../spec.js'
import { tableData } from '../table.js'

// Conservative label estimates for the first layout. The frame still owns
// text wrapping, precise measurements and the entire vertical dimension.
const longest = (items) => items.reduce((w, item) => Math.max(w, span(item)), 0)

function chartWidth({ kind, labels = [], series }, height = 376) {
  const count = Math.max(...series.map((s) => s.data.length))
  const legend = (kind === 'pie' ? labels : series.map((s) => s.name)).reduce(
    (w, name) => w + span(name) + 44,
    20,
  )
  const label = kind === 'scatter' ? 0 : longest(labels)
  if (kind === 'pie' || kind === 'radar') {
    // The outer labels of a pie include percentages. Keep room on both sides.
    const sides = label + (kind === 'pie' ? 94 : 42)
    return Math.max(460, legend, Math.ceil(height * 0.7) + 2 * sides)
  }
  // Preserve wide grids for dense series, grouped columns and long categories.
  const step = Math.max(label + 32, kind === 'bar' ? 44 + 52 * series.length : 78)
  return Math.max(520, Math.ceil(height * 1.4), legend, 104 + count * step)
}

function boardWidth(data) {
  const cards = boardItems(data).map((entry) => entry.item)
  if (cards.every((item) => item?.kind === 'metric')) {
    const columns = Math.min(data.columns || 4, cards.length)
    const cell = Math.max(200, ...cards.map((m) => 60 + 2 * span(m.value) + span(m.unit)))
    // Keep three or four metrics on one row above the board's breakpoint.
    return Math.max(400, columns * cell + 24 + 10 * (columns - 1))
  }
  if (cards.length !== 1) return
  const item = cards[0]
  if (item.kind === 'compare') {
    const points = item.options.flatMap((option) => [option.name, ...option.points])
    return 24 + item.options.length * Math.max(240, longest(points) + 64)
  }
  if (item.kind === 'calendar' || item.kind === 'gantt') {
    const { rows } = scheduleData(item)
    const label = longest(rows.map((row) => row.name))
    if (item.kind === 'calendar') return Math.max(520, label + 288)
    const days = Math.max(...rows.map((r) => r.last)) - Math.min(...rows.map((r) => r.first)) + 1
    // Leave the date scale, task name and progress on one line when possible.
    return Math.max(620, (label + 20) / 0.28, 300 + days * 40)
  }
  if (item.kind === 'table') {
    const { rows } = tableData(item)
    const widths = item.columns.map((label, i) =>
      Math.max(152, span(label) + 64, longest(rows.map((row) => row[i])) + 40),
    )
    return Math.max(464, 24 + widths.reduce((a, b) => a + b))
  }
}

// Hints are upper bounds on the inline slot. Fullscreen has its own viewport.
// Leave mixed layouts, authored HTML and data-heavy panels their available width.
export function figureWidth(spec, lesson) {
  if (spec.type === 'svg') {
    const width = svgViewBox(spec.content)?.[2]
    if (width > 0) return Math.max(340, Math.ceil(width + 24))
  }
  if (spec.type === 'chart') return chartWidth(JSON.parse(spec.content), spec.height)
  if (spec.type === 'function' && spec.content) {
    const { detail } = JSON.parse(spec.content)
    if (detail?.only && detail.mode !== 'both' && !detail.difference) return 574
  }
  if (spec.type === 'surface') return Math.max(520, Math.ceil((spec.height || 376) * 1.5))
  if (spec.type === 'board') return boardWidth(JSON.parse(spec.content))
  if (['chord', 'incline'].includes(lesson?.kind)) return 574
  if (lesson?.kind === 'ns') return nsSize(lesson.blocks).width + 24
  if (lesson?.kind === 'plan') {
    const labels = lesson.stages.flatMap((stage) => [stage.name, ...stage.tasks])
    return Math.max(520, Math.min(700, longest(labels) + 168))
  }
  if (lesson?.kind === 'decision') {
    const labels = [...lesson.criteria, ...lesson.options.map((o) => o.name)]
    return Math.max(556, lesson.criteria.length * 184, longest(labels) * 2 + 128)
  }
  if (lesson?.kind === 'budget') {
    return Math.max(560, longest(lesson.items.map(([name]) => name)) + 300)
  }
  if (lesson?.kind === 'quiz' || lesson?.kind === 'quizSet') {
    const questions = lesson.kind === 'quiz' ? [lesson] : lesson.questions
    if (lesson.layout === 'horizontal') return Math.min(824, 286 * questions.length)
    const text = questions.flatMap((q) => [q.question, ...q.options])
    return Math.max(488, Math.min(680, longest(text) + 88), questions.some((q) => q.diagram) ? 584 : 0)
  }
}
