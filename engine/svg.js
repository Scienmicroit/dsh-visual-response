import { local } from '../locale/language.js'
import { sanitize } from './sanitize.js'
import { svgViewBox } from '../spec.js'
import { svg as element } from './view.js'
export { png } from './snapshot.js'

// Resolve paint servers and line markers within this picture only. Check the
// parsed attributes too, after character entities and styles have been decoded.
const references = {
  fill: ['linearGradient', 'radialGradient', 'pattern'],
  stroke: ['linearGradient', 'radialGradient', 'pattern'],
  'clip-path': ['clipPath'],
  mask: ['mask'],
  'marker-start': ['marker'],
  'marker-mid': ['marker'],
  'marker-end': ['marker'],
}
function localDefs(svg) {
  const ids = new Map()
  for (const node of svg.querySelectorAll('[id]'))
    ids.set(node.id, ids.has(node.id) ? null : node.localName)
  for (const node of [svg, ...svg.querySelectorAll('*')]) {
    for (const attr of node.getAttributeNames()) {
      if (!Object.hasOwn(references, attr) && attr !== 'filter' && attr !== 'marker') continue
      const value = node.getAttribute(attr)
      if (!/url\s*\(|\\|\/\*/i.test(value)) continue
      const id = /^\s*url\(\s*["']?#([\w.:-]+)["']?\s*\)\s*$/i.exec(value)?.[1]
      if (!id || !references[attr]?.includes(ids.get(id))) node.removeAttribute(attr)
    }
  }
  return ids
}

function annotate(svg) {
  const ids = localDefs(svg)
  let count = svg.querySelectorAll('*').length
  for (const t of svg.querySelectorAll('text')) {
    // Preserve authored tspans. Only explicit breaks in a plain label create
    // new rows/columns, regardless of font, string length or viewport size.
    if (t.childElementCount) continue
    const lines = t.textContent.trim().split(/\r\n?|\n/)
    if (lines.length < 2) continue
    if ((count += lines.length) > 2500)
      throw Error(local('请减少多行标注。', 'Use fewer multiline labels.'))
    const mode = t.closest('[writing-mode]')?.getAttribute('writing-mode')?.trim()
    const vertical = mode === 'vertical-rl' || mode === 'vertical-lr'
    const axis = vertical ? 'y' : 'x'
    const offset = vertical ? 'dx' : 'dy'
    const step = mode === 'vertical-rl' ? '-1.25em' : '1.25em'
    const start = t.getAttribute(axis) || 0
    t.replaceChildren(
      ...lines.map((line, i) =>
        element('tspan', { [axis]: start, [offset]: i ? step : 0 }, line.trim()),
      ),
    )
  }
  let marker
  for (const path of svg.querySelectorAll(':is(line,path,polyline)[data-arrow]')) {
    const kind = path.dataset.arrow
    if (!['both', 'start', 'end'].includes(kind)) continue
    if (!marker) {
      let i = 0
      while (ids.has('vr-arrow-' + i)) i++
      marker = element('marker', {
        id: 'vr-arrow-' + i,
        viewBox: '0 0 10 10',
        refX: 9,
        refY: 5,
        markerWidth: 6,
        markerHeight: 6,
        orient: 'auto-start-reverse',
      })
      marker.append(
        element('path', { d: 'M0 0L10 5L0 10L2 5Z', fill: 'context-stroke', stroke: 'none' }),
      )
      const defs = element('defs', {})
      defs.append(marker)
      svg.prepend(defs)
    }
    for (const end of ['start', 'end']) {
      const attr = 'marker-' + end
      if ((kind === end || kind === 'both') && !path.hasAttribute(attr))
        path.setAttribute(attr, 'url(#' + marker.id + ')')
    }
  }
}

// Static illustrations never enter the JavaScript evaluator.
export async function render({ root, spec, draft, colorFor }) {
  // HTML parsers otherwise close the SVG prematurely on a bare <br>.
  const fragment = sanitize(spec.content.replace(/<br\s*\/?>/gi, '\n'), true)
  const svg = fragment.firstElementChild
  if (
    fragment.childElementCount !== 1 ||
    !(svg instanceof SVGSVGElement) ||
    !svg.querySelector('path,rect,circle,ellipse,line,polyline,polygon,text')
  ) {
    throw Error(local('请提供一幅包含图形或文字的 SVG。', 'Provide an SVG with visible shapes or text.'))
  }
  const bounds = svgViewBox(spec.content)
  svg.setAttribute('viewBox', bounds.join(' '))
  svg.removeAttribute('width')
  svg.removeAttribute('height')
  svg.style.width = '100%'
  svg.style.height = 'auto'
  svg.setAttribute('role', 'img')
  if (!svg.hasAttribute('aria-label')) svg.setAttribute('aria-label', spec.description || spec.title)
  for (const node of svg.querySelectorAll('[data-key]')) {
    const color = colorFor(node.dataset.key)
    if (!color) continue
    // Never replace an authored literal paint. currentColor can opt in.
    if (!node.style.color && !node.hasAttribute('color')) node.style.color = color
    const prop = ['line', 'path', 'polyline'].includes(node.localName) ? 'stroke' : 'fill'
    if (
      !node.hasAttribute(prop) &&
      !node.style[prop] &&
      !node.parentElement.closest('[' + prop + '],[style*="' + prop + ':"]')
    )
      node.setAttribute(prop, color)
  }
  annotate(svg)
  root.replaceChildren(svg)
  // A newly attached sandbox may report an empty bounding box until layout.
  if (!draft) {
    await document.fonts.ready
    await new Promise(requestAnimationFrame)
  }
}
