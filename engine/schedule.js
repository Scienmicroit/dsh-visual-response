import { controlIcon } from './control-icon.js'
import { calendarLabel } from '../locale/format.js'
import { local } from '../locale/language.js'
import { calendarSelection, scheduleData } from '../schedule.js'
import { box, el } from './view.js'
import { colorsFor } from './palette.js'
import css from './schedule.css'

document.head.appendChild(document.createElement('style')).textContent = css

const percent = (n, total) => (100 * n) / total + '%'
function dateRange(a, b) {
  if (a === b) return calendarLabel(a)
  return calendarLabel(a) + ' — ' + calendarLabel(b, a.slice(0, 4) === b.slice(0, 4) ? 'short' : 'long')
}
const days = (n) => n + local(' 天', n === 1 ? ' day' : ' days')
function gantt(ctx, rows) {
  const first = Math.min(...rows.map((t) => t.first))
  const last = Math.max(...rows.map((t) => t.last))
  const duration = last - first + 1
  const iso = (d) => new Date(d * 86400000).toISOString().slice(0, 10)
  const sameYear = iso(first).slice(0, 4) === iso(last).slice(0, 4)
  const label = (s) => (sameYear ? calendarLabel(s, 'axis') : calendarLabel(s))
  const hasProgress = rows.some((t) => t.progress !== undefined)
  const view = box(
    'sc-gantt',
    box(
      'sc-heading',
      el('strong', '', dateRange(iso(first), iso(last))),
      el('span', '', days(duration)),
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
  const head = box('sc-line sc-labels', el('span', '', local('任务', 'Task')), axis)
  if (hasProgress) head.append(el('span', '', local('进度', 'Progress')))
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
      el(
        'strong',
        '',
        days(new Set(rows.map((e) => e.date)).size) +
          ' · ' +
          rows.length +
          local(' 项', rows.length === 1 ? ' item' : ' items'),
      ),
      count,
    ),
  )
  function update() {
    count.textContent = local('已完成 ', 'Done ') + done.size + ' / ' + rows.length
    if (!fixed) ctx.state[key] = [...done].sort((a, b) => a - b)
  }
  let previous
  for (const event of rows) {
    const { date, name, start, end, overlap, index: i } = event
    if (date !== previous) {
      const when = el(
        'time',
        'sc-date',
        calendarLabel(date),
        el('span', '', calendarLabel(date, 'weekday')),
      )
      when.dateTime = date
      view.append(when)
      previous = date
    }
    const hours = start ? start + (end ? ' – ' + end : '') : local('全天', 'All day')
    const entry = el(fixed ? 'div' : 'label', 'sc-event')
    const symbol = el('span', 'sc-symbol', controlIcon(fixed && !done.has(i) ? 'dot' : 'check'))
    const task = el('span', 'sc-text', name)
    const control = el('input', '')
    if (!fixed) {
      control.type = 'checkbox'
      control.setAttribute('aria-label', calendarLabel(date) + ' ' + hours + ' ' + name)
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
    if (overlap) entry.append(el('span', 'sc-overlap', local('时间重叠', 'Overlap')))
    function paint() {
      const selected = done.has(i)
      control.checked = control.defaultChecked = selected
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
    const note = box(
      'sc-issues',
      local('已略过 ', 'Skipped ') +
        issues.length +
        local(
          ' 项无效记录，请检查日期、时间或字段。',
          ' invalid entries. Check dates, times and fields.',
        ),
    )
    note.setAttribute('role', 'status')
    view.append(note)
  }
  return view
}
