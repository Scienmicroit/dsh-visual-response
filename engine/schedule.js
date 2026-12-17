import { calendarSelection, scheduleData } from '../schedule.js'
import { box, el } from './view.js'
import { colorsFor } from './palette.js'
import css from './schedule.css'

document.head.appendChild(document.createElement('style')).textContent = css

const percent = (n, total) => (100 * n) / total + '%'
const short = (s) => s.slice(5).replace('-', '/')
const dateLabel = (s) => s.slice(0, 4) + '年' + Number(s.slice(5, 7)) + '月' + Number(s.slice(8)) + '日'
function dateRange(a, b) {
  return a === b
    ? dateLabel(a)
    : dateLabel(a) + ' — ' + (a.slice(0, 4) === b.slice(0, 4) ? dateLabel(b).slice(5) : dateLabel(b))
}

function gantt(ctx, rows) {
  const first = Math.min(...rows.map((t) => t.first))
  const last = Math.max(...rows.map((t) => t.last))
  const duration = last - first + 1
  const iso = (d) => new Date(d * 86400000).toISOString().slice(0, 10)
  const sameYear = iso(first).slice(0, 4) === iso(last).slice(0, 4)
  const label = (s) => (sameYear ? short(s) : s.replaceAll('-', '/'))
  const hasProgress = rows.some((t) => t.progress !== undefined)
  const view = box(
    'sc-gantt',
    box(
      'sc-heading',
      el('strong', '', dateRange(iso(first), iso(last))),
      el('span', '', duration + ' 天'),
    ),
  )
  if (hasProgress) view.classList.add('with-progress')

  // Sample at most five day centres, independent of the total project span.
  // On a small screen only the start and end labels are needed.
  const axis = box('sc-axis')
  const count = Math.min(duration, sameYear ? 5 : 3)
  const ticks = []
  for (let i = 0; i < count; i++) {
    const day = first + Math.round(((last - first) * i) / Math.max(1, count - 1))
    const tick = el('time', '', label(iso(day)))
    tick.dateTime = iso(day)
    const at = percent(day - first + 0.5, duration)
    ticks.push(at)
    tick.style.setProperty('--day', at)
    axis.append(tick)
  }
  const head = box('sc-line sc-labels', el('span', '', '任务'), axis)
  if (hasProgress) head.append(el('span', '', '进度'))
  view.append(head)

  const palette = colorsFor(ctx.dark)
  rows.forEach(({ name, start, end, first: startDay, last: endDay, progress }, i) => {
    const dates = label(start) + (end === start ? '' : ' – ' + label(end))
    const caption = box('sc-caption', el('strong', '', name), el('span', '', dates))
    const bar = box('sc-bar')
    bar.style.left = percent(startDay - first, duration)
    bar.style.width = percent(endDay - startDay + 1, duration)
    if (progress !== undefined) {
      const done = box('sc-fill')
      done.style.width = progress + '%'
      bar.append(done)
    }
    const track = box('sc-track')
    track.setAttribute('aria-hidden', 'true')
    for (const x of ticks) {
      const guide = el('i', '')
      guide.style.left = x
      track.append(guide)
    }
    track.append(bar)
    const row = box('sc-line sc-task', caption, track)
    row.style.setProperty('--tone', ctx.colorFor(name) || palette[i % 6])
    if (hasProgress) row.append(el('span', 'sc-progress', progress === undefined ? '—' : progress + '%'))
    view.append(row)
  })
  return view
}

function calendar(ctx, rows, index) {
  const fixed = ctx.spec.static
  const key = 'calendar' + index
  const done = calendarSelection(rows, fixed ? undefined : (ctx.state[key] ?? ctx.restored?.[key]))
  const count = el('span', 'sc-count')
  count.setAttribute('role', 'status')
  const view = box(
    'sc-calendar',
    box(
      'sc-heading',
      el('strong', '', new Set(rows.map((e) => e.date)).size + ' 天 · ' + rows.length + ' 项'),
      count,
    ),
  )
  function update() {
    count.textContent = '已完成 ' + done.size + ' / ' + rows.length
    if (!fixed) ctx.state[key] = [...done].sort((a, b) => a - b)
  }
  let previous
  for (const event of rows) {
    const { date, name, start, end, overlap, index: i } = event
    if (date !== previous) {
      const weekday = '日一二三四五六'[new Date(date + 'T00:00:00Z').getUTCDay()]
      const when = el('time', 'sc-date', dateLabel(date), el('span', '', '周' + weekday))
      when.dateTime = date
      view.append(when)
      previous = date
    }
    const hours = start ? start + (end ? ' – ' + end : '') : '全天'
    const entry = el(fixed ? 'div' : 'label', 'sc-event')
    const symbol = el('span', 'sc-symbol')
    const task = el('span', 'sc-text', name)
    const control = el('input', '')
    if (!fixed) {
      control.type = 'checkbox'
      control.setAttribute('aria-label', dateLabel(date) + ' ' + hours + ' ' + name)
      control.onchange = () => {
        if (control.checked) done.add(i)
        else done.delete(i)
        paint()
        update()
        ctx.changed()
      }
      entry.append(control)
    }
    entry.append(symbol, el('span', 'sc-time', hours), task)
    if (overlap) entry.append(el('span', 'sc-overlap', '时间重叠'))
    function paint() {
      const selected = done.has(i)
      control.checked = control.defaultChecked = selected
      symbol.textContent = selected ? '✓' : fixed ? '•' : ''
      entry.classList.toggle('is-done', selected)
    }
    paint()
    view.append(entry)
  }
  update()
  return view
}

export function scheduleView(ctx, item, index) {
  const { rows, issues } = scheduleData(item)
  const view = item.kind === 'gantt' ? gantt(ctx, rows) : calendar(ctx, rows, index)
  if (issues.length) {
    const note = box('sc-issues', '已略过 ' + issues.length + ' 项无效记录，请检查日期、时间或字段。')
    note.setAttribute('role', 'status')
    view.append(note)
  }
  return view
}
