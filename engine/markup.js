import { local } from '../locale/language.js'

export const maxElements = 2500
export const maxDepth = 128
export const maxCoordinates = 16000
const svgTags = new Set(
  'svg g defs title desc metadata symbol path line polygon polyline circle ellipse rect text tspan textpath marker clippath mask pattern lineargradient radialgradient stop switch view'.split(
    ' ',
  ),
)
export const svgElement = (name) => svgTags.has(name.toLowerCase())
const empty = new Set('area base br col embed hr img input link meta param source track wbr'.split(' '))
export function tooComplex() {
  throw Error(
    local(
      '图形元素过多或结构过于复杂，请拆分图形。',
      'Too many elements or too much nesting. Split the figure.',
    ),
  )
}

export function coordinates(value, remaining) {
  for (const _ of value.matchAll(/[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/gi)) {
    if (--remaining < 0) tooComplex()
  }
  return remaining
}

// Cheap linear scan before creating a DOM. This is a budget estimate, never
// the sanitizer. Count the actual parsed nodes and path data again in the frame.
export function preflight(source, staticSvg = false, visit) {
  if (source.length > 220000) tooComplex()
  let count = 0,
    remaining = maxCoordinates
  const stack = []
  const start = /<(\/?)([a-z][\w:-]*)/iy
  for (let pos = 0; pos < source.length;) {
    pos = source.indexOf('<', pos)
    if (pos < 0) break
    if (source.startsWith('<!--', pos)) {
      const end = source.indexOf('-->', pos + 4)
      if (end === -1) break
      pos = end + 3
      continue
    }
    start.lastIndex = pos
    const match = start.exec(source)
    if (!match || match.index !== pos) {
      pos++
      continue
    }
    const name = match[2].toLowerCase()
    const from = start.lastIndex
    let quote = ''
    pos = from
    for (; pos < source.length; pos++) {
      const c = source[pos]
      if (quote) {
        if (c === quote) quote = ''
      } else if (c === '"' || c === "'") quote = c
      else if (c === '>') break
    }
    const attrs = source.slice(from, pos++)
    if (match[1]) {
      const idx = stack.lastIndexOf(name)
      if (idx !== -1) stack.length = idx
      continue
    }
    if (++count > maxElements || stack.length >= maxDepth) tooComplex()
    if (
      staticSvg &&
      ((!svgElement(name) && name !== 'br') ||
        /[\s/](?:on[\w:-]+|href|xlink:href|src|data-action|accesskey)\s*=/i.test(attrs) ||
        /url\s*\((?!\s*["']?#[\w.:-]+["']?\s*\))/i.test(attrs))
    )
      throw Error(local('请仅使用静态 SVG 图形与文字。', 'Use static SVG shapes and labels only.'))
    if (['path', 'polyline', 'polygon'].includes(name)) remaining = coordinates(attrs, remaining)
    visit?.(name, attrs, stack.length, source.slice(pos, pos + 120).split('<', 1)[0])
    if (!empty.has(name) && !attrs.trimEnd().endsWith('/')) stack.push(name)
  }
}
