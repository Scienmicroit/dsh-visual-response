const clipped = 'defs,marker,pattern,symbol,clipPath,mask,[clip-path],[mask]'
const relative = '[x*="%"],[y*="%"],[dx*="%"],[dy*="%"]'

function fit(svg, illustration) {
  const { x, y, width, height } = svg.viewBox.baseVal
  if (!(width > 0 && height > 0) || svg.preserveAspectRatio.baseVal.meetOrSlice === 2) return
  const box = svg.getBBox()
  if (box.x >= x && box.y >= y && box.x + box.width <= x + width && box.y + box.height <= y + height)
    return

  // Only free-standing illustrations fit shapes too. Keep the original crop
  // for artwork with a mask, but still check captions outside the clipped group.
  const shapes = illustration && !svg.querySelector('[clip-path],[mask]')
  const items = shapes ? 'text,path,rect,circle,ellipse,line,polyline,polygon' : 'text'
  const screen = svg.getScreenCTM()
  if (!screen || screen.a * screen.d === screen.b * screen.c) return
  const inverse = screen.inverse()
  let left = x,
    top = y,
    right = x + width,
    bottom = y + height
  for (const el of svg.querySelectorAll(items)) {
    if (el.ownerSVGElement !== svg || el.closest(clipped)) continue
    // Percentage positions move when the viewBox grows. Don't chase a label
    // that is deliberately anchored to an edge on every resize.
    if (el.matches(relative) || el.querySelector(relative)) continue
    if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue
    const matrix = el.getScreenCTM()
    if (!matrix) continue
    const transform = inverse.multiply(matrix)
    const b = el.getBBox()
    if (!b.width && !b.height) continue
    const pad = el.localName === 'text' ? 2 : Math.min(12, Math.max(3, Math.min(width, height) * 0.035))
    // getBBox() omits the element's transform. Map all four corners back
    // to viewBox units, cancelling the iframe and fullscreen scales.
    for (const u of [b.x, b.x + b.width]) {
      for (const v of [b.y, b.y + b.height]) {
        const p = new DOMPoint(u, v).matrixTransform(transform)
        if (p.x < x - 0.01) left = Math.min(left, p.x - pad)
        if (p.y < y - 0.01) top = Math.min(top, p.y - pad)
        if (p.x > x + width + 0.01) right = Math.max(right, p.x + pad)
        if (p.y > y + height + 0.01) bottom = Math.max(bottom, p.y + pad)
      }
    }
  }
  // Preserve the aspect ratio and all original whitespace. Retain the
  // illustration renderer's guard against distant off-canvas coordinates.
  const scale = Math.max((right - left) / width, (bottom - top) / height)
  if (!(scale > 1 && scale <= 2)) return
  const w = width * scale,
    h = height * scale
  svg.setAttribute('viewBox', [(left + right - w) / 2, (top + bottom - h) / 2, w, h].join(' '))
}

export function fitSvgBounds(root) {
  const illustration = root.ownerDocument.body.dataset.kind === 'svg'
  for (const svg of root.querySelectorAll('svg[viewBox]')) {
    if (!svg.ownerSVGElement) fit(svg, illustration)
  }
}
