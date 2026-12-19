// Both ends of the frame protocol enforce the same viewport budget.
export const maxInlineHeight = 4096
export const maxFrameWidth = 8192
export const inlineHeight = (n) => (Number.isSafeInteger(n) && n > 0 ? Math.min(n, maxInlineHeight) : 0)

// Check individual dimensions on the detached, parsed DOM, before any layout.
// Drop an invalid declaration rather than changing mathematical coordinates.
const token = /[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?(%|[a-z]*)/gi
const relative = /(?:^|\d|\.)(?:[sld]?v(?:h|b|min|max)|cq(?:h|b|min|max))\b/i
const maxTracks = 128
function gridTracks(value) {
  // CSSOM keeps repeat() unexpanded. Count tracks in the repeated fragment too.
  const simple = value.replace(/(?:minmax|fit-content)\([^()]*\)/gi, 'one')
  let total = 0
  const rest = simple.replace(/repeat\((\d+)\s*,\s*([^()]+)\)/gi, (_, n, list) => {
    total += Number(n) * list.trim().split(/\s+/).length
    return ' '
  })
  return !/repeat\(/i.test(rest) && total + rest.split(/\s+/).filter(Boolean).length <= maxTracks
}
export function withinBudget(prop, value) {
  if (!value) return true
  if (
    !/^(?:height|width|max-width|font-size|line-height|gap|transform|padding|margin|border.*width|flex-basis|stroke-width|grid-template-)/.test(
      prop,
    )
  )
    return true
  if (
    relative.test(value) ||
    /(?:calc|var|env|attr|pow|exp|hypot|anchor-size|tan)\s*\(|[*/\\]/i.test(value)
  )
    return false
  const grid = prop.startsWith('grid-template-')
  if (grid && (value.length > 2048 || !gridTracks(value))) return false
  const font = prop === 'font-size' || prop === 'line-height'
  for (const m of value.matchAll(token)) {
    const unit = m[1].toLowerCase()
    const n = Math.abs(parseFloat(m[0]))
    const limit =
      unit === '%'
        ? font
          ? 400
          : 1000
        : /^(?:em|rem|lh|rlh|ex|ch|cap|ic)$/.test(unit)
          ? font
            ? 6
            : 128
          : unit === 'px' || unit === 'pt' || unit === ''
            ? prop === 'line-height' && !unit
              ? 8
              : font
                ? 192
                : maxFrameWidth
            : /^(?:deg|rad|turn|grad)$/.test(unit)
              ? 3600
              : unit === 'fr'
                ? maxTracks
                : 0
    if (!Number.isFinite(n) || n > limit) return false
  }
  return true
}
