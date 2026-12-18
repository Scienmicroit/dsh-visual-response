import { region } from './language.js'

// Cache only fixed formatters, never data supplied in messages.
const formatters = new Map()
function formatter(kind, build) {
  const id = region() + ':' + kind
  if (!formatters.has(id)) formatters.set(id, build(region()))
  return formatters.get(id)
}
export function numberLabel(value, money = false) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return String(value ?? '—')
  return formatter(
    money ? 'money' : 'number',
    (id) =>
      new Intl.NumberFormat(id, money ? { maximumFractionDigits: 2 } : { maximumSignificantDigits: 17 }),
  ).format(value)
}
export function compareLabels(a, b) {
  return formatter(
    'order',
    (id) => new Intl.Collator(id, { numeric: true, sensitivity: 'base' }),
  ).compare(a, b)
}
// Calendar dates have no time zone. Format at UTC midnight even on computers
// west of UTC so the selected calendar day and its weekday cannot shift.
const dateFormats = {
  long: { year: 'numeric', month: 'short', day: 'numeric' },
  short: { month: 'short', day: 'numeric' },
  axis: { month: 'numeric', day: 'numeric' },
  weekday: { weekday: 'short' },
}
export function calendarLabel(iso, style = 'long') {
  return formatter(
    style,
    (id) => new Intl.DateTimeFormat(id, { ...dateFormats[style], timeZone: 'UTC' }),
  ).format(new Date(iso + 'T00:00:00Z'))
}
