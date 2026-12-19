import {
  preflight,
  tooComplex,
  maxDepth,
  maxElements,
  maxCoordinates,
  coordinates,
  svgElement,
} from './markup.js'
import { withinBudget } from './budget.js'
import DOMPurify from 'dompurify'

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
}

export function sanitize(html, svgOnly = false) {
  preflight(html, svgOnly)
  const clean = DOMPurify.sanitize(html, {
    USE_PROFILES: svgOnly ? { svg: true } : { html: true, svg: true },
    RETURN_DOM_FRAGMENT: true,
    FORBID_TAGS: [
      'a',
      'style',
      'script',
      'foreignObject',
      'form',
      'input',
      'textarea',
      'audio',
      'video',
      'image',
      'img',
      'source',
      'use',
      'animatemotion',
      'animatecolor',
      'animatetransform',
      'filter',
      'animate',
      'animateTransform',
      'set',
      'iframe',
      'object',
      'embed',
      'link',
      'meta',
    ],
    FORBID_ATTR: [
      'for',
      'accesskey',
      'filter',
      'href',
      'xlink:href',
      'src',
      'srcset',
      'target',
      'action',
      'form',
      'formaction',
      'command',
      'commandfor',
      'popovertarget',
      'popovertargetaction',
      'autofocus',
      'tabindex',
      'contenteditable',
      'download',
      'name',
    ],
  })
  const elements = clean.querySelectorAll('*')
  if (elements.length > maxElements) tooComplex()
  const depths = new WeakMap()
  let remaining = maxCoordinates
  for (const node of elements) {
    const depth = (depths.get(node.parentNode) || 0) + 1
    if (depth > maxDepth) tooComplex()
    depths.set(node, depth)
    if (node instanceof SVGElement) {
      if (!svgElement(node.localName)) {
        node.remove()
        continue
      }
      if (node.hasAttribute('d') || node.hasAttribute('points'))
        remaining = coordinates(node.getAttribute('d') || node.getAttribute('points') || '', remaining)
      for (const attr of node.getAttributeNames())
        if (/^(?:on|href$|xlink:href$|src$)/i.test(attr)) node.removeAttribute(attr)
    } else if (svgOnly) {
      node.remove()
      continue
    }
    for (const attr of ['height', 'width', 'font-size', 'stroke-width'])
      if (!withinBudget(attr, node.getAttribute(attr))) node.removeAttribute(attr)
    if (
      [
        'payload',
        'root',
        'play',
        'error',
        'controls',
        'note',
        'timeline',
        'prev',
        'next',
        'counter',
        'seek',
        'speed',
      ].includes(node.id)
    )
      node.removeAttribute('id')
    // A plain background shorthand often carries the contrast color of a
    // button. Keep only its parsed color, never the image or other layers.
    const backgroundColor = node.style.backgroundColor
    for (const prop of [...node.style]) {
      if (
        !/^(background-color|color|opacity|display|flex(-\w+)?|grid-template-(columns|rows)|gap|align-items|justify-content|padding(-\w+)?|margin(-\w+)?|border(-\w+)*|font(-\w+)?|line-height|text-align|width|height|max-width|transform|fill|stroke)$/.test(
          prop,
        ) ||
        /url\s*\(|image-set|var\(/i.test(node.style.getPropertyValue(prop)) ||
        !withinBudget(prop, node.style.getPropertyValue(prop))
      )
        node.style.removeProperty(prop)
    }
    // Relative font sizes can otherwise compound at every nesting level.
    const font = node.style.fontSize || node.getAttribute('font-size')
    if (font && /(?:%|em|ex|lh|ch|larger)$/i.test(font))
      node.style.fontSize = font === 'larger' ? '1.2rem' : 'min(192px, ' + font + ')'
    if (backgroundColor && !/var\(/i.test(backgroundColor)) node.style.backgroundColor = backgroundColor
    if (svgOnly) node.removeAttribute('data-action')
  }
  for (const svg of clean.querySelectorAll('svg')) if (!svg.ownerSVGElement) localDefs(svg)
  return clean
}
