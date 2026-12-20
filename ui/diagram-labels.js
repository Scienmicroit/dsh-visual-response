// Only decode comparison entities, never arbitrary user-supplied markup. Mermaid
// 12 protects #...; entities with internal delimiters before parsing the grammar.
const entities = {
  lt: '<',
  gt: '>',
  le: '≤',
  ge: '≥',
  ne: '≠',
  equals: '=',
  60: '<',
  61: '=',
  62: '>',
  8800: '≠',
  8804: '≤',
  8805: '≥',
}
function comparisons(text) {
  return text.replace(
    /(?:&?#|&|&?ﬂ°°?)(lt|gt|le|ge|ne|equals|60|61|62|880[045])(?:;|¶ß)/g,
    (_, name) => entities[name],
  )
}

// Called on parsed SVG labels only. Never scan diagram source for angle
// brackets: they are also arrows, shape delimiters and relationship markers.
export function escapeDiagramLabel(text) {
  return comparisons(text).replace(/<br\s*\/?>|[<>]/gi, (part) =>
    part === '<' ? '&lt;' : part === '>' ? '&gt;' : part,
  )
}

export function plainDiagramLabel(text) {
  return comparisons(text.replace(/<br\s*\/?>/gi, ' '))
}
