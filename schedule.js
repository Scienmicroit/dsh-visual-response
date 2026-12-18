import { local } from './locale/language.js'
// Use UTC day numbers for calendar dates. A local time zone or a daylight
// saving transition must never move a label or change an inclusive duration.
const day = 86400000
const object = (v) => !!v && typeof v === 'object' && !Array.isArray(v)
const known = (item, keys) => Object.keys(item).every((k) => keys.includes(k))
const text = (s) =>
  typeof s === 'string' &&
  s.trim() &&
  s.length <= 160 &&
  !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/u.test(s)
function dateNumber(s) {
  if (typeof s !== 'string' || !/^(?!0000)\d{4}-\d\d-\d\d$/.test(s)) return null
  const d = new Date(s + 'T00:00:00Z')
  return Number.isFinite(d.getTime()) && d.toISOString().startsWith(s) ? d.getTime() / day : null
}
const clock = (s) => typeof s === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(s)

function task(row, index) {
  const first = dateNumber(row.start),
    last = dateNumber(row.end)
  if (
    !known(row, ['name', 'start', 'end', 'progress']) ||
    first === null ||
    last === null ||
    last < first ||
    (row.progress !== undefined &&
      !(Number.isFinite(row.progress) && row.progress >= 0 && row.progress <= 100))
  )
    return
  return { ...row, index, first, last }
}
function event(row, index) {
  const { start, end, done } = row
  if (
    !known(row, ['name', 'date', 'start', 'end', 'done']) ||
    dateNumber(row.date) === null ||
    (done !== undefined && typeof done !== 'boolean') ||
    (start !== undefined && !clock(start)) ||
    (end !== undefined && (!start || (!clock(end) && end !== '24:00') || end <= start))
  )
    return
  return { ...row, index }
}
function flagConflicts(rows) {
  // Adjacent half-open appointments can touch. A lone start is a point,
  // and a date-only reminder does not reserve all 24 hours of the day.
  for (let i = 0; i < rows.length; i++) {
    const a = rows[i]
    if (!a.start) continue
    for (let j = i + 1; j < rows.length; j++) {
      const b = rows[j]
      if (a.date !== b.date || (a.end ? b.start >= a.end : b.start !== a.start)) break
      a.overlap = b.overlap = true
    }
  }
}
export function scheduleData(item) {
  const gantt = item?.kind === 'gantt'
  const key = gantt ? 'tasks' : 'events'
  const source = item?.[key]
  if (
    !object(item) ||
    (!gantt && item.kind !== 'calendar') ||
    !known(item, ['kind', 'title', key]) ||
    (item.title !== undefined && !text(item.title)) ||
    !Array.isArray(source) ||
    !source.length ||
    source.length > 48
  )
    throw Error(local('请提供 1–48 项 ', 'Provide 1–48 entries ') + key)
  const issues = [],
    rows = []
  const guide = gantt
    ? local(
        '需要 name、起止日期 start/end 和可选的 0–100 进度 progress',
        ' requires a name, start and end dates, and optional progress between 0 and 100',
      )
    : local(
        '需要 name、日期 date 和可选的同日时间 start/end',
        ' requires a name, date and optional same-day start/end times',
      )
  source.forEach((row, index) => {
    const record = object(row) && text(row.name) && (gantt ? task(row, index) : event(row, index))
    if (record) rows.push(record)
    else issues.push(key + '[' + index + '] ' + guide)
  })
  if (!rows.length)
    throw Error(
      local('无有效项目。', 'No valid entries.') +
        guide +
        local('，日期用 YYYY-MM-DD，时间用 HH:mm', '. Use YYYY-MM-DD for dates and HH:mm for times'),
    )
  if (!gantt) {
    rows.sort((a, b) => a.date.localeCompare(b.date) || (a.start || '').localeCompare(b.start || ''))
    flagConflicts(rows)
  }
  return { rows, issues }
}

export const checkSchedule = (item) => scheduleData(item).issues

// Stored positions refer to the original events, never the filtered and
// chronologically sorted view. An empty selection is a valid saved state.
export function calendarSelection(rows, saved) {
  const ids = new Set(rows.map((r) => r.index))
  if (
    Array.isArray(saved) &&
    saved.length <= rows.length &&
    saved.every((i) => ids.has(i)) &&
    new Set(saved).size === saved.length
  )
    return new Set(saved)
  return new Set(rows.filter((r) => r.done).map((r) => r.index))
}
