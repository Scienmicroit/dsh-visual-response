import { local } from './locale/language.js'
const englishUnits = { 操作: 'Operation', 访问: 'Visit', 时刻: 'Time', 周期: 'Cycle', 快照: 'Snapshot' }
// Playback positions are zero-based. A state before the first event is
// position 0, not an operation. A user-authored trace has no implied events.
const units = new Map([
  ['stack', '操作'],
  ['queue', '操作'],
  ['linked', '操作'],
  ['pv', '操作'],
  ['tree', '访问'],
  ['graph', '访问'],
  ['paging', '访问'],
  ['schedule', '时刻'],
  ['pipeline', '周期'],
  ['trace', '快照'],
])

// A static illustration of a run uses the actual end of the given input,
// independent of any saved playback position or edits in an earlier version.
export function shownFrame(spec, frame, total) {
  return spec.static ? total - 1 : Math.max(0, Math.min(frame, total - 1))
}

export function progress(kind, frame, total) {
  const unit = units.get(kind)
  if (!unit || !Number.isInteger(total) || total < 1 || !Number.isInteger(frame)) return
  const index = Math.max(0, Math.min(frame, total - 1))
  const offset = unit === '快照' ? 1 : 0
  return local(unit, englishUnits[unit]) + ' ' + (index + offset) + ' / ' + (total - 1 + offset)
}

export function predictionTarget(kind, frame, translate = local) {
  switch (units.get(kind)) {
    case '访问':
      return translate('第' + (frame + 1) + '次访问', 'Visit ' + (frame + 1))
    case '操作':
      return translate('第' + (frame + 1) + '次操作', 'Operation ' + (frame + 1))
    case '周期':
      return translate('第' + (frame + 1) + '拍', 'Cycle ' + (frame + 1))
    case '时刻':
      return translate(
        '时间段 [' + frame + ', ' + (frame + 1) + ')',
        'Interval [' + frame + ', ' + (frame + 1) + ')',
      )
    case '快照':
      return translate('第' + (frame + 2) + '张快照', 'Snapshot ' + (frame + 2))
    default:
      return translate('播放第' + (frame + 1) + '步之后', 'After step ' + (frame + 1))
  }
}

// Keep old one-based playback links. Explicit subject units take priority
// over a conflicting model-supplied step (which might omit the initial state).
export function frameFor(text, kind, cues) {
  const label = text.trim()
  const unit = units.get(kind)
  const english = /^(step|operation|visit|cycle|snapshot|time)\s+(0|[1-9]\d{0,3})\s*[·｜|]\s*\S/i.exec(
    label,
  )
  if (english) {
    const labelUnit = english[1].toLowerCase(),
      n = Number(english[2])
    if (labelUnit !== 'time' && n === 0) return null
    if (labelUnit === 'step') return n - 1
    if (labelUnit !== englishUnits[unit]?.toLowerCase()) return null
    return labelUnit === 'snapshot' ? n - 1 : n
  }
  const m = label.match(
    /^(?:播放)?第\s*([1-9]\d{0,3})\s*(步|拍|个?时钟周期|次访问|次操作|张快照)\s*[·｜]\s*\S/u,
  )
  if (m) {
    const n = Number(m[1])
    if (m[2] === '步') return n - 1
    if (m[2] === '张快照' && unit === '快照') return n - 1
    if (m[2] === '次' + unit || (unit === '周期' && /拍|周期/.test(m[2]))) return n
    return null
  }
  const clock = label.match(/^(?:时刻\s*|t\s*=\s*)(0|[1-9]\d{0,2})\s*[·｜]\s*\S/u)
  if (clock) return unit === '时刻' ? Number(clock[1]) : null
  const exact = cues?.find((c) => c.text === label)
  return exact ? exact.step - 1 : null
}

const digits = '零一二三四五六七八九'
export function cardinal(token) {
  if (/^\d+$/.test(token)) return Number(token)
  if (token === '两') return 2
  if (token.length === 1 && digits.includes(token)) return digits.indexOf(token)
  const m = /^([一二三四五六七八九]?)十([一二三四五六七八九]?)$/.exec(token)
  return m ? (m[1] ? digits.indexOf(m[1]) : 1) * 10 + digits.indexOf(m[2]) : undefined
}
