// ELK sometimes changes lanes one rank before a join, then turns again
// at the join itself. Extend the original lane to the last common turn
// when the new segments are clear. Work in ELK coordinates, before SVG
// rounding and before Mermaid converts node origins to centres.
function bounds(a, b) {
  return {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    width: Math.abs(a.x - b.x),
    height: Math.abs(a.y - b.y),
  }
}
function near(a, b) {
  return (
    a.x < b.x + b.width + 5 &&
    b.x < a.x + a.width + 5 &&
    a.y < b.y + b.height + 5 &&
    b.y < a.y + a.height + 5
  )
}

export function straightenJoins({ layoutOptions, children, edges }) {
  if (layoutOptions?.['elk.layered.mergeEdges'] !== true || edges.some((e) => e.sections?.length !== 1))
    return
  const direction = layoutOptions['elk.direction']
  const [along, across] = direction === 'LEFT' || direction === 'RIGHT' ? ['x', 'y'] : ['y', 'x']
  const sign = direction === 'UP' || direction === 'LEFT' ? -1 : 1
  const groups = new Map(),
    departures = new Map()
  const obstacles = [...children]
  for (const edge of edges) {
    const source = edge.sources[0]
    departures.set(source, (departures.get(source) || 0) + 1)
    const id = edge.targets[0]
    if (!groups.has(id)) groups.set(id, [])
    groups.get(id).push(edge)
    for (const label of edge.labels || []) {
      if (label.width && label.height)
        obstacles.push({ ...label, x: label.x - 6, width: label.width + 12 })
    }
  }

  for (const group of groups.values()) {
    if (group.length < 2) continue
    const target = group[0].sections[0].endPoint
    const distance = (p) => sign * (target[along] - p[along])
    const sections = group.map((e) => e.sections[0])
    if (sections.some(({ endPoint: p }) => p.x !== target.x || p.y !== target.y)) continue
    const stem = Math.min(...sections.map((s) => distance(s.bendPoints?.at(-1) ?? s.startPoint)))
    if (stem < 12) continue
    const join = { ...target, [along]: target[along] - sign * stem }
    const barriers = [...obstacles]
    for (const edge of edges) {
      if (group.includes(edge)) continue
      const { startPoint, bendPoints = [], endPoint } = edge.sections[0]
      let from = startPoint
      for (const to of [...bendPoints, endPoint]) {
        barriers.push(bounds(from, to))
        from = to
      }
    }
    for (const edge of group) {
      const s = edge.sections[0]
      const points = [s.startPoint, ...(s.bendPoints ?? [])]
      if (points.some((p, i) => distance(p) < 0 || (i && distance(p) > distance(points[i - 1]))))
        continue
      // Keep the first departure from a fork, labelled runs and backwards
      // paths intact. Only shorten the unlabelled tail beyond the last label.
      const shortExit = points[1] && distance(points[0]) - distance(points[1]) < 28
      const first = shortExit || departures.get(edge.sources[0]) > 1 ? 2 : 1
      const labels = (edge.labels || []).filter((l) => l.width && l.height)
      for (let i = points.length - 2; i >= first; i--) {
        const a = points[i],
          b = points[i + 1]
        if (distance(a) <= stem || a[along] !== b[along] || a[across] === b[across]) continue
        if (distance(points[i - 1]) <= distance(a)) break
        const extent = along === 'x' ? 'width' : 'height'
        if (labels.some((l) => distance(l) - (sign > 0 ? l[extent] : 0) < distance(a))) break
        const turn = { ...join, [across]: a[across] }
        const run = bounds(a, turn),
          side = bounds(turn, join)
        if (barriers.some((r) => near(run, r) || near(side, r))) break
        s.bendPoints = points.slice(1, i)
        if (turn[across] !== join[across]) s.bendPoints.push(turn, { ...join })
      }
    }
  }
}
