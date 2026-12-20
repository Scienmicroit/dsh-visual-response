// ELK's mergeEdges applies to the entire diagram. Opt in for readable,
// directed branches and joins, based on the parser's graph (not prompt words,
// node names, language or a regex over the source).
export function sharedLinks(db) {
  const edges = db.getEdges()
  // Bound label/route collision checks separately from the general SVG budget.
  if (
    edges.length < 2 ||
    edges.length > 64 ||
    db.getSubGraphs().length ||
    edges.defaultStyle ||
    edges.defaultInterpolate
  )
    return []
  const next = new Map(),
    degree = new Map()
  let branches = false
  for (const edge of edges) {
    const { start, end } = edge
    // Never conflate parallel relationships or the meaning of a distinct
    // stroke, arrowhead, link class, animation or authored route.
    if (
      edge.type !== 'arrow_point' ||
      edge.stroke !== 'normal' ||
      edge.classes?.length ||
      edge.style ||
      edge.interpolate ||
      edge.animate ||
      edge.isUserDefinedId ||
      start === end ||
      next.get(start)?.has(end)
    )
      return []
    if (!next.has(start)) next.set(start, new Set())
    if (!degree.has(start)) degree.set(start, 0)
    next.get(start).add(end)
    degree.set(end, (degree.get(end) || 0) + 1)
    const fan = Math.max(next.get(start).size, degree.get(end))
    if (fan > 6) return []
    if (fan > 1) branches = true
  }
  if (!branches) return []

  // Multiple already-shared destinations on a single fork can look like a
  // bus with spurious connections. Keep those paths individually traceable.
  for (const targets of next.values()) {
    if ([...targets].filter((t) => degree.get(t) > 1).length > 1) return []
  }

  // A return path can meet a forward path on the same side of a node.
  // Remove sources topologically. Any remaining cycle needs separate ports.
  const queue = [...degree.keys()].filter((n) => !degree.get(n))
  for (const node of queue) {
    for (const target of next.get(node) || []) {
      degree.set(target, degree.get(target) - 1)
      if (!degree.get(target)) queue.push(target)
    }
  }
  if (queue.length !== degree.size) return []
  return edges.map(({ id, start, end }) => ({ id, start, end }))
}

// Only read Mermaid's generated orthogonal paths, never an authored SVG.
// Keep crossing gaps (multiple moves) and unsupported curves untouched.
function route(path) {
  const d = path.getAttribute('d') || ''
  if (!/^M[\d., eE+LQ-]+$/.test(d)) return
  const parts = d.split(/(?=[LQ])/)
  const point = (s) => s.split(',').map(Number)
  let from = point(parts[0].slice(1))
  const segments = []
  for (const part of parts.slice(1)) {
    const coords = part.slice(1).split(' ')
    const to = point(coords.at(-1))
    const corner = part[0] === 'Q' ? point(coords[0]) : null
    segments.push({ from, to, corner, part })
    from = to
  }
  if (segments.length) return { path, segments }
}

// ELK puts the bends on a shared channel. Mermaid rounds each path separately,
// shortening the common stem and painting an arrow for every incoming edge.
function terminal({ path, segments }, incoming) {
  const [x, y] = incoming ? segments.at(-1).to : segments[0].from
  // The control point of a rounded right angle is the original ELK bend.
  const turn = incoming ? segments.findLast((s) => s.corner) : segments.find((s) => s.corner)
  const [u, v] = turn?.corner ?? (incoming ? segments[0].from : segments.at(-1).to)
  const dx = u - x
  const dy = v - y
  const distance = Math.hypot(dx, dy)
  if (!(distance >= 8) || Math.min(Math.abs(dx), Math.abs(dy)) > 0.01) return
  const direction = Math.abs(dx) > Math.abs(dy) ? Math.sign(dx) : Math.sign(dy) * 2
  return { path, x, y, turn, direction, distance }
}

function join(paths, incoming) {
  if (paths.length < 2 || !paths.every(Boolean)) return
  const ends = paths.map((p) => terminal(p, incoming))
  const first = ends[0]
  if (!incoming && ends.length === 2 && first && ends[1]?.direction === -first.direction) {
    // Keep each decision label near its own exit, even when one of the
    // branches runs past several more decisions before it meets the others.
    for (const p of paths) p.sideExit = true
    return
  }
  if (
    ends.some(
      (e) => !e || e.direction !== first.direction || Math.hypot(e.x - first.x, e.y - first.y) > 0.01,
    )
  )
    return

  // Square only bends where another edge shares the stem. A straight-through
  // branch can extend beyond the junction; its far corner stays rounded.
  for (const end of ends) {
    const { path, turn, distance } = end
    if (turn && ends.some((e) => e !== end && e.distance >= distance - 0.01)) {
      const square = 'L' + turn.corner.join(',') + 'L' + turn.to.join(',')
      path.setAttribute('d', path.getAttribute('d').replace(turn.part, square))
    }
    if (
      incoming &&
      end !== first &&
      path.getAttribute('marker-end') === first.path.getAttribute('marker-end')
    )
      path.removeAttribute('marker-end')
  }
}

// A label centered by the layout engine can cover the junction, making it
// unclear which branch owns it. Move labels only along their own straight
// runs, clear of all nodes, other labels and other paths.
function clearLabels(svg, routes) {
  const obstacles = []
  const candidates = new Map()
  for (const [id, { segments }] of routes) {
    const runs = []
    for (const { from, to, corner } of segments) {
      const [x, y] = from,
        [u, v] = to
      const box = { id, x: (x + u) / 2, y: (y + v) / 2, w: Math.abs(x - u), h: Math.abs(y - v) }
      obstacles.push(box)
      if (!corner) runs.push(box)
    }
    candidates.set(id, runs)
  }
  // This pass runs on flat graphs only. The paths have a common coordinate
  // system. Cancel the card's current scale before measuring the SVG boxes.
  const m = routes.values().next().value.path.getScreenCTM()
  if (!m || m.a <= 0 || m.d <= 0 || m.b || m.c) return
  const labels = []
  for (const el of svg.querySelectorAll('g.node, g.edgeLabel')) {
    const rect = el.getBoundingClientRect()
    if (!rect.width || !rect.height) continue
    const box = {
      x: (rect.x + rect.width / 2 - m.e) / m.a,
      y: (rect.y + rect.height / 2 - m.f) / m.d,
      w: rect.width / m.a,
      h: rect.height / m.d,
    }
    obstacles.push(box)
    if (el.classList.contains('edgeLabel')) labels.push({ el, box })
  }
  // A label exactly four units from the node may measure a fraction less
  // after a screen-to-SVG round trip on Retina and scaled displays.
  const gap = 4 - 0.05
  for (const { el, box } of labels) {
    const id = el.querySelector('[data-id]')?.getAttribute('data-id')
    if (!candidates.has(id)) continue
    const blocked = ({ x, y }) =>
      obstacles.some(
        (b) =>
          b !== box &&
          b.id !== id &&
          Math.abs(b.x - x) < (b.w + box.w) / 2 + gap &&
          Math.abs(b.y - y) < (b.h + box.h) / 2 + gap,
      )
    const { segments, sideExit } = routes.get(id)
    let run
    if (sideExit) {
      const bend = segments.findIndex((s) => s.corner)
      const leg = segments[bend + 1]
      if (bend >= 0 && leg && !leg.corner) {
        const [x, y] = leg.from,
          dx = leg.to[0] - x,
          dy = leg.to[1] - y
        const length = Math.hypot(dx, dy)
        const half = (dx ? box.w : box.h) / 2
        if (length >= 32 + 2 * half) {
          const t = (half + 22) / length
          const near = { x: x + t * dx, y: y + t * dy }
          if (!blocked(near)) run = near
        }
      }
    }
    if (!run && blocked(box)) {
      const distance = (p) => Math.hypot(p.x - box.x, p.y - box.y)
      run = candidates
        .get(id)
        .filter((p) => (p.w >= box.w + 16 || p.h >= box.h + 16) && !blocked(p))
        .sort((a, b) => distance(a) - distance(b))[0]
    }
    if (!run) continue
    const shift = 'translate(' + (run.x - box.x) + ',' + (run.y - box.y) + ')'
    el.setAttribute('transform', shift + ' ' + (el.getAttribute('transform') || ''))
    box.x = run.x
    box.y = run.y
  }
}

export function finishJunctions(svg, links) {
  if (!links.length) return
  const paths = new Map(
    Array.from(svg.querySelectorAll('path.flowchart-link[data-id]'), (p) => [
      p.getAttribute('data-id'),
      route(p),
    ]),
  )
  for (const side of ['start', 'end']) {
    const groups = new Map()
    for (const link of links) {
      const node = link[side]
      if (!groups.has(node)) groups.set(node, [])
      groups.get(node).push(paths.get(link.id))
    }
    for (const group of groups.values()) join(group, side === 'end')
  }
  if (paths.size === links.length && [...paths.values()].every(Boolean)) clearLabels(svg, paths)
}
