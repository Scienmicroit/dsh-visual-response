// Audit the rendered geometry, including translated groups. Never infer graph
// topology or move endpoints. Only shorten a single, centred, plain label.
const excluded = 'defs,marker,pattern,symbol,clipPath,mask,[clip-path],[mask],[data-action]'
const inside = (a, b) => a.left >= b.left && a.top >= b.top && a.right <= b.right && a.bottom <= b.bottom
function overlaps(a, b) {
  return (
    Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0.2 * Math.min(a.width, b.width) &&
    Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0.35 * Math.min(a.height, b.height)
  )
}
function luma(color) {
  const match = /^rgb\((\d+), (\d+), (\d+)\)$/.exec(color)
  if (!match) return
  const [r, g, b] = match
    .slice(1)
    .map((n) => n / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
// Keep coordinates relative to the rendered figure, including transforms.
function location({ node, box, index }, view) {
  return {
    tag: node.localName,
    index,
    bounds: [box.left - view.left, box.top - view.top, box.width, box.height].map(Math.round),
    label: node.localName === 'text' ? node.textContent.trim().slice(0, 32) : '',
  }
}
function inspect(svg, dark, allowFit, number, issues) {
  const nodes = svg.querySelectorAll('text,rect,line,polyline,path[marker-end],path[marker-start]')
  if (!nodes.length || nodes.length > 480) return
  const view = svg.getBoundingClientRect()
  if (!view.width || !view.height) return
  const labels = [],
    boxes = [],
    lines = []
  const counts = new Map()
  for (const node of nodes) {
    const index = (counts.get(node.localName) || 0) + 1
    counts.set(node.localName, index)
    if (
      node.ownerSVGElement !== svg ||
      node.closest(excluded) ||
      !node.checkVisibility({ opacityProperty: true, visibilityProperty: true })
    )
      continue
    const box = node.getBoundingClientRect()
    const style = getComputedStyle(node)
    const item = { box, node, style, index }
    if (node.localName === 'text') {
      if (!node.textContent.trim() || !box.width || !box.height || style.fill === 'none') continue
      labels.push(item)
    } else if (node.localName === 'rect') {
      if (box.width > 0 && box.height > 0) boxes.push(item)
    } else if (
      style.stroke !== 'none' &&
      style.strokeDasharray === 'none' &&
      (style.markerEnd !== 'none' || style.markerStart !== 'none' || node.hasAttribute('data-arrow'))
    ) {
      const matrix = node.getScreenCTM()
      if (!matrix) continue
      const len = node.getTotalLength()
      if (!Number.isFinite(len) || !len) continue
      // Sample arrow shafts only. Exclude the endpoint zones and decorations.
      const steps = Math.min(80, Math.max(3, Math.ceil(len / 7)))
      const points = []
      for (let i = 1; i < steps; i++)
        points.push(node.getPointAtLength((i * len) / steps).matrixTransform(matrix))
      lines.push({
        ...item,
        points,
        ends: [0, len].map((d) => node.getPointAtLength(d).matrixTransform(matrix)),
      })
      if (lines.length > 60) return
    }
  }
  if (labels.length > 200) return
  function report(kind, target, related) {
    if (issues.length >= 4) return
    issues.push({
      kind,
      number,
      size: [Math.round(view.width), Math.round(view.height)],
      target: location(target, view),
      related: related && location(related, view),
    })
  }
  // A shaft through the centre of an unrelated small box is suspicious.
  // Endpoints inside a box are intentional in some graph libraries.
  const fixes = []
  for (const item of boxes) {
    const r = item.box
    if (r.height < 10 || r.width < 10 || r.width * r.height > view.width * view.height * 0.25) continue
    const contains = (p, pad = 0) =>
      p.x > r.left + pad && p.x < r.right - pad && p.y > r.top + pad && p.y < r.bottom - pad
    const crossing = lines.find(
      ({ points, ends }) => !ends.some((p) => contains(p, -3)) && points.some((p) => contains(p, 4)),
    )
    if (crossing) report('lineBox', item, crossing)
  }
  for (const [i, { box: b, node, style }] of labels.entries()) {
    const cx = (b.left + b.right) / 2,
      cy = (b.top + b.bottom) / 2
    const frames = boxes.filter(
      ({ box: r }) => r.left < cx && r.right > cx && r.top < cy && r.bottom > cy,
    )
    const framesForText = frames.filter(
      ({ box: r }) =>
        r.height < 3.5 * b.height &&
        r.height >= b.height * 0.85 &&
        Math.abs((r.top + r.bottom) / 2 - cy) < b.height * 0.35 &&
        Math.abs((r.left + r.right) / 2 - cx) < b.height * 0.3,
    )
    if (framesForText.length === 1) {
      const r = framesForText[0].box
      if (!inside(b, r)) {
        const scale = (r.width - b.height * 0.55) / b.width
        if (
          allowFit &&
          scale >= 0.82 &&
          scale < 1 &&
          b.top >= r.top &&
          b.bottom <= r.bottom &&
          style.textAnchor === 'middle' &&
          !node.children.length &&
          !node.hasAttribute('textLength') &&
          style.writingMode === 'horizontal-tb' &&
          !node.getScreenCTM()?.b
        ) {
          fixes.push([node, node.getComputedTextLength() * scale])
        } else report('outsideBox', labels[i], framesForText[0])
      }
    }
    const other = labels.slice(0, i).find(({ box: r }) => overlaps(b, r))
    if (other) report('collision', labels[i], other)
    const pad = Math.min(b.height, b.width) * 0.22
    const line = lines.find(({ points }) =>
      points.some(
        (p) => p.x > b.left + pad && p.x < b.right - pad && p.y > b.top + pad && p.y < b.bottom - pad,
      ),
    )
    if (line) report('lineText', labels[i], line)
    if (
      !inside(b, view) &&
      (b.left < view.left - 2 ||
        b.right > view.right + 2 ||
        b.top < view.top - 2 ||
        b.bottom > view.bottom + 2)
    )
      report('clipping', labels[i])
    if (dark && allowFit && !node.children.length && style.stroke === 'none') {
      const bg = frames.findLast((f) => inside(b, f.box) && f.style.fill !== 'none')
      const back = luma(bg?.style.fill ?? getComputedStyle(document.body).backgroundColor)
      const fg = luma(style.fill)
      if ((Math.max(back, fg) + 0.05) / (Math.min(back, fg) + 0.05) < 2) report('contrast', labels[i])
    }
  }
  for (const [node, width] of fixes) {
    node.setAttribute('textLength', width)
    node.setAttribute('lengthAdjust', 'spacingAndGlyphs')
  }
  // Only flag a severely oversized canvas when all content is visible.
  if (allowFit && !svg.querySelector('[clip-path],[mask]')) {
    const b = svg.getBBox(),
      v = svg.viewBox.baseVal
    if (b.width && b.height && b.width < v.width * 0.4 && b.height < v.height * 0.4)
      report('whitespace', { node: svg, box: view, index: number })
  }
}
export function auditLayout(root, kind, dark) {
  const issues = []
  const diagrams = root.querySelectorAll('svg[viewBox]')
  if (diagrams.length <= 12)
    diagrams.forEach((svg, i) => {
      if (!svg.ownerSVGElement) inspect(svg, dark, kind === 'svg', i + 1, issues)
    })
  if (kind === 'interactive') {
    const view = root.getBoundingClientRect(),
      buttons = []
    for (const node of root.querySelectorAll('button,[role="button"]')) {
      if (buttons.length >= 60 || issues.length >= 4) break
      if (!node.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue
      const box = node.getBoundingClientRect()
      if (!box.width || !box.height) continue
      const item = { node, box, index: buttons.length + 1 }
      const other = buttons.find((b) => !b.node.contains(node) && overlaps(b.box, box))
      if (other)
        issues.push({
          kind: 'controlOverlap',
          number: 0,
          size: [Math.round(view.width), Math.round(view.height)],
          target: location(item, view),
          related: location(other, view),
        })
      buttons.push(item)
    }
  }
  return issues
}
