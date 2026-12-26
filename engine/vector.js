import { svgElement } from './markup.js'

// Only offer a complete picture, never an icon or one panel of a mixed card.
export function vectorRoot(root) {
  let node = root
  while (node.childElementCount === 1) {
    if ([...node.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) return
    node = node.firstElementChild
    if (node instanceof SVGSVGElement) return node
    if (!(node instanceof HTMLDivElement)) return
  }
}

const ns = 'http://www.w3.org/2000/svg'
const geometry = new Set(
  'id viewBox preserveAspectRatio x y x1 x2 y1 y2 cx cy r rx ry d points width height transform dx dy rotate textLength lengthAdjust pathLength refX refY markerWidth markerHeight markerUnits orient gradientUnits gradientTransform spreadMethod offset fx fy fr clipPathUnits maskUnits maskContentUnits patternUnits patternContentUnits patternTransform'.split(
    ' ',
  ),
)
const inherited =
  'color fill fill-opacity fill-rule stroke stroke-width stroke-opacity stroke-dasharray stroke-dashoffset stroke-linecap stroke-linejoin stroke-miterlimit clip-rule marker-start marker-mid marker-end font-family font-size font-style font-weight letter-spacing text-anchor dominant-baseline writing-mode white-space visibility'.split(
    ' ',
  )
const local = {
  opacity: '1',
  'clip-path': 'none',
  mask: 'none',
  'alignment-baseline': 'auto',
  'baseline-shift': '0px',
  'vector-effect': 'none',
}
const presentation = new Set([
  ...inherited,
  ...Object.keys(local),
  'display',
  'stop-color',
  'stop-opacity',
])
const localPaint = /^url\(["']?#[\w.:-]+["']?\)$/
function safeValue(value) {
  return !/url\s*\(|var\s*\(|\\|\/\*/i.test(value) || localPaint.test(value)
}

// Freeze the *rendered* labels, paths and theme. No stylesheet, script, external
// resource or HTML from the sandbox is needed in the standalone document.
export function vectorSnapshot(source) {
  if (!source) throw Error('No vector picture')
  function copy(node, parentStyle) {
    const out = document.createElementNS(ns, node.localName)
    for (const { name, value } of node.attributes)
      if (geometry.has(name) && safeValue(value)) out.setAttribute(name, value)
    const style = getComputedStyle(node)
    for (const prop of inherited) {
      const value = style.getPropertyValue(prop)
      if (value && value !== parentStyle?.getPropertyValue(prop) && safeValue(value))
        out.setAttribute(prop, value)
    }
    for (const [prop, initial] of Object.entries(local)) {
      const value = style.getPropertyValue(prop)
      if (value && value !== initial && safeValue(value)) out.setAttribute(prop, value)
    }
    if (style.display === 'none') out.setAttribute('display', 'none')
    if (node.localName === 'stop') {
      out.setAttribute('stop-color', style.stopColor)
      out.setAttribute('stop-opacity', style.stopOpacity)
    }
    if (node.style.transform && style.transform !== 'none')
      out.setAttribute('transform', style.transform)
    for (const child of node.childNodes) {
      if (child.nodeType === 3) out.append(child.data)
      else if (child instanceof SVGElement && svgElement(child.localName)) out.append(copy(child, style))
    }
    return out
  }
  const svg = copy(source)
  const box = source.viewBox.baseVal
  const [x, y, w, h] =
    box.width && box.height
      ? [box.x, box.y, box.width, box.height]
      : [0, 0, source.clientWidth, source.clientHeight]
  if (!(w > 0 && h > 0)) throw Error('Empty SVG')
  svg.setAttribute('viewBox', [x, y, w, h].join(' '))
  svg.setAttribute('width', w)
  svg.setAttribute('height', h)
  const background = document.createElementNS(ns, 'rect')
  for (const [name, value] of Object.entries({
    x,
    y,
    width: w,
    height: h,
    fill: getComputedStyle(document.body).backgroundColor,
    stroke: 'none',
  }))
    background.setAttribute(name, value)
  svg.prepend(background)
  return new XMLSerializer().serializeToString(svg)
}

export const maxVectorLength = 4 * 1024 * 1024

// Recheck the frame reply before saving a file that can open outside the sandbox.
export function svgBlob(data) {
  if (typeof data !== 'string' || data.length > maxVectorLength || /<!|<\?/.test(data))
    throw Error('SVG format')
  const svg = new DOMParser().parseFromString(data, 'image/svg+xml').documentElement
  if (svg.localName !== 'svg' || !svg.hasAttribute('viewBox')) throw Error('SVG root')
  for (const node of [svg, ...svg.querySelectorAll('*')]) {
    if (node.namespaceURI !== ns || !svgElement(node.localName)) throw Error('SVG element')
    for (const { name, value } of node.attributes) {
      if (node === svg && name === 'xmlns' && value === ns) continue
      if ((!geometry.has(name) && !presentation.has(name)) || !safeValue(value))
        throw Error('SVG attribute')
    }
  }
  return new Blob([data], { type: 'image/svg+xml;charset=utf-8' })
}
