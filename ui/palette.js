// Only associate figures that share a Markdown answer. No application-wide
// or session-wide registry: two replies can use the same term differently.
const answers = new WeakMap()
function names(spec) {
  if (spec.palette) return spec.palette
  if (spec.type === 'diagram') {
    return Array.from(
      spec.content.matchAll(/^\s*(?:participant|actor)\s+(\S+)(?:[ \t]+as[ \t]+([^\n;]+))?/gim),
      (m) => m[2]?.trim() || m[1],
    )
  }
  if (spec.type === 'svg')
    return Array.from(spec.content.matchAll(/\sdata-key\s*=\s*["']([^"']{1,80})["']/gi), (m) => m[1])
  if (spec.type === 'drawing')
    return (JSON.parse(spec.content).nodes || [])
      .map((n) => n?.label)
      .filter((k) => typeof k === 'string' && k.length <= 80)
  if (!['chart', 'function', 'lesson'].includes(spec.type)) return []
  const p = JSON.parse(spec.content)
  if (spec.type === 'chart') {
    if (p.kind === 'pie' || (p.kind === 'bar' && p.series.length === 1 && p.labels.length <= 12))
      return p.labels.map(String)
    return p.series.map((s) => s.name)
  }
  if (spec.type === 'function') return p.curves.map((s) => s.name)
  if (p.kind === 'uml' || p.kind === 'er') return (p.classes || p.entities).map((x) => x.name)
  if (p.kind === 'trace') return p.names || []
  return []
}
export function answerColors(root, spec) {
  const keys = names(spec).slice(0, 24)
  if (!keys.length || (!root && !spec.palette)) return []
  const table = root ? (answers.get(root) ?? new Map()) : new Map()
  if (root) answers.set(root, table)
  const used = new Set(keys.map((k) => table.get(k)).filter((i) => i !== undefined))
  return keys.map((k, i) => {
    let slot = table.get(k)
    if (spec.palette) slot = i
    if (slot === undefined) {
      slot = table.size % 12
      for (let n = 0; n < 12 && used.has(slot); n++) slot = (slot + 1) % 12
    }
    if (table.size < 96 || table.has(k)) table.set(k, slot)
    used.add(slot)
    // Only include keys used in this figure in its iframe / offline export.
    return [k, slot]
  })
}
