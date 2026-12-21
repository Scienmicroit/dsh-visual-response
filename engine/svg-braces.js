// Fit an unambiguous grouping brace to the measured text, not the viewBox.
// Use the same axes for {, }, overbraces and underbraces: u points from
// the parent into the group, v runs along the length of the brace.
const excluded = 'defs,marker,pattern,symbol,clipPath,mask,[clip-path],[mask],[data-action]'
const relative = '[x*="%"],[y*="%"],[dx*="%"],[dy*="%"]'
const glyphs = ['{', '}', '｛', '｝', '⏞', '⏟']

function measure(node, inverse) {
  if (
    node.closest(excluded) ||
    node.style.transform ||
    node.matches(relative) ||
    node.querySelector('textPath,' + relative) ||
    !node.checkVisibility({ opacityProperty: true, visibilityProperty: true })
  )
    return
  const ctm = node.getCTM()
  if (!ctm) return
  const m = inverse.multiply(ctm)
  // Translation, scale, reflection and quarter turns keep columns aligned.
  if (
    Math.abs(m.a * m.d - m.b * m.c) < 1e-8 ||
    Math.max(Math.abs(m.a * m.c), Math.abs(m.b * m.d)) > 1e-6
  )
    return
  const b = node.getBBox()
  const first = new DOMPoint(b.x, b.y).matrixTransform(m)
  const last = new DOMPoint(b.x + b.width, b.y + b.height).matrixTransform(m)
  const x = Math.min(first.x, last.x),
    y = Math.min(first.y, last.y)
  const w = Math.abs(first.x - last.x),
    h = Math.abs(first.y - last.y)
  if (w && h) return { node, m, x, y, w, h }
}

function braceDirection(box) {
  const { node, m, x, y, w, h } = box
  if (node.localName === 'text') {
    const index = glyphs.indexOf(node.textContent.trim())
    if (index < 0 || node.childElementCount) return
    const dx = index < 4 ? m.a : m.c
    const dy = index < 4 ? m.b : m.d
    const horizontal = Math.abs(dx) < Math.abs(dy)
    return { horizontal, sign: (index % 2 ? -1 : 1) * Math.sign(horizontal ? dy : dx) }
  }
  const horizontal = w > h
  if (Math.max(w, h) < 1.7 * Math.min(w, h)) return
  const style = getComputedStyle(node)
  if (
    style.stroke === 'none' ||
    style.fill !== 'none' ||
    style.markerStart !== 'none' ||
    style.markerEnd !== 'none' ||
    style.markerMid !== 'none'
  )
    return
  // Sample the browser's actual path. Reject ordinary arcs, S bends and
  // polylines: both lips must face away from a central tip, with two stems.
  const length = node.getTotalLength()
  if (!Number.isFinite(length) || length <= 0) return
  const profile = []
  let reverse,
    previous = 0
  for (let i = 0; i <= 16; i++) {
    const p = node.getPointAtLength((length * i) / 16).matrixTransform(m)
    const u = (p.x - x) / w,
      v = (p.y - y) / h
    profile.push(horizontal ? v : u)
    const along = horizontal ? u : v
    if (i === 0) reverse = along > 0.5
    const t = reverse ? 1 - along : along
    if ((!i && t > 0.03) || t < previous - 0.01) return
    previous = t
    if (i === 8 && Math.abs(t - 0.5) > 0.06) return
  }
  const sign = profile[0] > 0.5 ? 1 : -1
  const a = sign > 0 ? profile : profile.map((n) => 1 - n)
  if (
    previous < 0.97 ||
    a[0] < 0.95 ||
    a[16] < 0.95 ||
    a[8] > 0.1 ||
    a[7] < 0.18 ||
    a[4] < 0.15 ||
    a[4] > 0.86 ||
    Math.abs(a[2] - a[5]) > 0.19
  )
    return
  for (let i = 1; i <= 8; i++) if (a[i] > a[i - 1] + 0.05 || Math.abs(a[i] - a[16 - i]) > 0.13) return
  return { horizontal, sign }
}

function project(box, { horizontal, sign }) {
  const { x, y, w, h } = box
  const u = horizontal ? y : x,
    depth = horizontal ? h : w
  const start = horizontal ? x : y,
    size = horizontal ? w : h
  const near = sign > 0 ? u : -u - depth
  return { box, near, far: near + depth, start, end: start + size, mid: start + size / 2, em: h }
}

function group(brace, labels, braces) {
  const b = project(brace, brace)
  const rows = labels.map((label) => project(label, brace))
  const near = rows.filter((r) => r.mid >= b.start && r.mid <= b.end)
  const parents = near
    .filter((r) => r.far <= b.near && b.near - r.far <= 3 * r.em)
    .sort((a, b) => b.far - a.far)
  const parent = parents[0]
  if (!parent || parents.some((r) => Math.abs(r.mid - parent.mid) > 0.42 * parent.em)) return
  // Keep a split label (e.g. a name and a repetition count) on one line.
  const row = [parent]
  if (!brace.horizontal)
    for (const r of rows
      .filter((r) => r.far <= parent.near && Math.abs(r.mid - parent.mid) < 0.42 * parent.em)
      .sort((a, b) => b.far - a.far)) {
      if (row.at(-1).near - r.far > 1.6 * parent.em) break
      row.push(r)
    }
  const next = near.filter((r) => r.near >= b.far && r.near - b.far <= 3 * r.em)
  const edge = Math.min(...next.map((r) => r.near))
  const children = next.filter((r) => r.near - edge <= r.em)
  if (
    children.length < 2 ||
    Math.max(...children.map((r) => r.mid)) - Math.min(...children.map((r) => r.mid)) < parent.em * 0.7
  )
    return
  // Two facing delimiters around the same column form a pair, even if
  // there's no text beyond the closing delimiter.
  if (
    braces.some((other) => {
      if (other.horizontal !== brace.horizontal || other.sign === brace.sign) return false
      const closing = project(other, brace)
      return (
        Math.abs(closing.start - b.start) < parent.em &&
        Math.abs(closing.end - b.end) < parent.em &&
        children.every((r) => r.far <= closing.near)
      )
    })
  )
    return
  return { brace, b, parent, row, children, rows }
}

function change(box, horizontal, shift, scale = 1) {
  if (Math.abs(shift) < 0.05 && Math.abs(scale - 1) < 0.001) return
  // Conjugate the adjustment into element-local coordinates. Retain authored
  // transforms, stroke, colors, tspans and the original curve control points.
  const delta = horizontal
    ? new DOMMatrix([scale, 0, 0, 1, shift, 0])
    : new DOMMatrix([1, 0, 0, scale, 0, shift])
  const { node } = box
  const m = DOMMatrix.fromMatrix(box.m)
  const local = m.inverse().multiply(delta).multiply(m)
  node.setAttribute('transform', ((node.getAttribute('transform') || '') + ' ' + local).trim())
}

function fit(groups, frames) {
  // Children are resolved before parents. A nested item occupies the full
  // extent of its own subtree, including its brace, not just its short name.
  const extents = new Map()
  for (const { brace, b, parent, row, children, rows } of groups.sort((a, b) => b.b.near - a.b.near)) {
    const sub = children.map((r) => extents.get(r.box) || r)
    const pad = parent.em * 0.22
    const start = Math.min(...sub.map((r) => r.start)) - pad
    const end = Math.max(...sub.map((r) => r.end)) + pad
    const mid = (start + end) / 2
    const scale = (end - start) / (b.end - b.start)
    const shift = mid - parent.mid
    // Leave a deliberately padded, correctly centred group intact.
    if (
      Math.abs(parent.mid - b.mid) < 0.15 * parent.em &&
      b.start <= start + pad &&
      b.end >= end - pad &&
      Math.max(start - b.start, b.end - end) < parent.em
    ) {
      for (const r of row) extents.set(r.box, b)
      continue
    }
    if (scale < 0.32 || scale > 2 || Math.abs(shift) > parent.em + (b.end - b.start) / 2) continue
    // Never detach a label from a boxed node or cross a sibling.
    if (
      frames.some((frame) => {
        const f = project(frame, brace)
        return (
          f.near < parent.far &&
          f.far > row.at(-1).near &&
          f.start < parent.mid &&
          f.end > parent.mid &&
          (f.near > b.near || f.far < b.far)
        )
      })
    )
      continue
    if (
      rows.some(
        (r) =>
          !row.includes(r) &&
          r.far > row.at(-1).near &&
          r.near < parent.far &&
          r.end > Math.min(parent.start, parent.start + shift) &&
          r.start < Math.max(parent.end, parent.end + shift),
      )
    )
      continue
    for (const r of row) {
      change(r.box, brace.horizontal, shift)
      extents.set(r.box, { start, end })
    }
    change(brace, brace.horizontal, start - scale * b.start, scale)
  }
}

export function alignBraces(svg) {
  const paths = [...svg.querySelectorAll('path[d]')].filter((node) => {
    const d = node.getAttribute('d')
    return d.length <= 1024 && !/[zZ]/.test(d) && (d.match(/m/gi) || []).length === 1 && /[cqs]/i.test(d)
  })
  const texts = [...svg.querySelectorAll('text')]
  if (texts.length < 3 || texts.length > 400 || paths.length > 64) return
  const symbols = new Set(texts.filter((t) => glyphs.includes(t.textContent.trim())))
  if (!paths.length && !symbols.size) return
  const ctm = svg.getCTM()
  if (!ctm || !(ctm.a * ctm.d - ctm.b * ctm.c)) return
  const inverse = ctm.inverse()
  const bounds = (node) => node.ownerSVGElement === svg && measure(node, inverse)
  const braces = []
  for (const node of [...paths, ...symbols]) {
    const box = bounds(node)
    if (!box) continue
    const direction = braceDirection(box)
    if (direction) braces.push({ ...box, ...direction })
  }
  if (!braces.length || braces.length > 32) return
  const labels = texts
    .filter((node) => !symbols.has(node))
    .map(bounds)
    .filter(Boolean)
  const groups = braces.map((b) => group(b, labels, braces)).filter(Boolean)
  if (!groups.length) return
  // A child can itself be a parent, but can't belong to two groups.
  const ambiguous = new Set()
  for (const role of ['row', 'children']) {
    const seen = new Map()
    for (const g of groups) {
      for (const { box } of g[role]) {
        if (seen.has(box)) {
          ambiguous.add(g)
          ambiguous.add(seen.get(box))
        }
        seen.set(box, g)
      }
    }
  }
  const unique = groups.filter((g) => !ambiguous.has(g))
  const frames = [...svg.querySelectorAll('rect,circle,ellipse,polygon')].map(bounds).filter(Boolean)
  for (const horizontal of [true, false])
    for (const sign of [1, -1])
      fit(
        unique.filter((g) => g.brace.horizontal === horizontal && g.brace.sign === sign),
        frames,
      )
}
