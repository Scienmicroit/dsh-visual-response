const kinds = [
  'collision',
  'lineText',
  'lineBox',
  'outsideBox',
  'clipping',
  'contrast',
  'whitespace',
  'controlOverlap',
]
const dimensions = (v, n) =>
  Array.isArray(v) && v.length === n && v.every((x) => Number.isSafeInteger(x) && Math.abs(x) <= 1e7)
const validObject = (o) =>
  o &&
  [
    'text',
    'rect',
    'path',
    'line',
    'polyline',
    'svg',
    'button',
    'g',
    'div',
    'span',
    'circle',
    'polygon',
    'ellipse',
  ].includes(o.tag) &&
  Number.isInteger(o.index) &&
  o.index > 0 &&
  o.index <= 480 &&
  dimensions(o.bounds, 4) &&
  typeof o.label === 'string' &&
  o.label.length <= 32

export function layoutIssues(data) {
  if (!Array.isArray(data)) return []
  return data
    .slice(0, 4)
    .filter(
      (v) =>
        v &&
        kinds.includes(v.kind) &&
        Number.isInteger(v.number) &&
        v.number >= 0 &&
        v.number <= 12 &&
        dimensions(v.size, 2) &&
        validObject(v.target) &&
        (!v.related || validObject(v.related)),
    )
}

// Text comes from the drawing. Only fixed codes, ordinals and geometry
// belong in the model's repair request.
export function layoutDetail(issue, t, forModel = false) {
  const describe = (o) =>
    o.tag +
    ' #' +
    o.index +
    (!forModel && o.label ? ' “' + o.label + '”' : '') +
    ' [' +
    o.bounds.join(', ') +
    ']'
  return [
    (issue.number ? 'SVG #' + issue.number + ' ' : '') + issue.size.join('×'),
    t(issue.kind),
    describe(issue.target),
    issue.related && describe(issue.related),
  ]
    .filter(Boolean)
    .join(' · ')
}
