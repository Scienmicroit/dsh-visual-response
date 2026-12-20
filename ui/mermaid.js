export const decisionTreePattern =
  /(?:[决決]策|判[定断斷]|分[类類])[树樹]|\b(?:decision|classification)[ -]+trees?\b/i

export function quoteLabels(source) {
  if (!/^\s*(?:graph|flowchart)\s/.test(source)) return source
  return source.replace(/(\b\w+)\[([^"\[\]\n()<>|]+\([^"\[\]\n()<>|]*\)[^"\[\]\n()<>|]*)\]/g, '$1["$2"]')
}

// Only a sequence note or a message has an unambiguous plain-text tail.
// Quote punctuation using Mermaid's numeric entities before parsing. Never
// transform directives, links, attributes, markup or statement separators.
export function sequenceText(source) {
  if (!/^\s*sequenceDiagram\b/.test(source)) return source
  return source
    .split('\n')
    .map((line) => {
      const m = line.match(
        /^(\s*(?:note\s+(?:over|(?:right|left)\s+of)\s+[\w.-]+(?:\s*,\s*[\w.-]+)?|[\w.]+-+>>?[-+]?[\w.]+)\s*:)(.*)$/i,
      )
      if (!m || /[<>"'[\]{}]/.test(m[2].replace(/<br\s*\/?>/gi, ''))) return line
      const label = m[2].replace(/;(?=\s*<br\s*\/?>)/gi, (c, i, s) =>
        /#\w+$/.test(s.slice(0, i)) ? c : '#59;',
      )
      if (label.replace(/#\d+;/g, '').includes(';')) return line
      return m[1] + label.replace(/(^|\s)(https?):\/\/(?=[a-z0-9])/gi, '$1$2#58;//')
    })
    .join('\n')
}

// Layout cost depends on vertices (including disconnected ones), not just edges.
// Keep the cheap source bound separate from the parsed graph bound.
export function diagramBudget(source, db) {
  if (source.length > 12000 || source.split(/[;\n]/, 502).length > 500) return false
  if (!db) return true
  const size = (v) => v?.size ?? (Array.isArray(v) ? v.length : Object.keys(v || {}).length)
  const vertices = Math.max(
    ...['getVertices', 'getActors', 'getClasses', 'getEntities', 'getNodes'].map((key) =>
      typeof db[key] === 'function' ? size(db[key]()) : 0,
    ),
  )
  const edges = Math.max(
    ...['getEdges', 'getRelations', 'getMessages'].map((key) =>
      typeof db[key] === 'function' ? size(db[key]()) : 0,
    ),
  )
  return vertices <= 180 && edges <= 250 && vertices + edges <= 360
}
