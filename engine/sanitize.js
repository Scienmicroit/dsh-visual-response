import { local } from '../locale/language.js'
import DOMPurify from 'dompurify'

export function sanitize(html, svgOnly = false) {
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
  if (elements.length > 2500)
    throw Error(
      local('单帧元素过多，请简化图形。', 'Too many elements in one frame. Simplify the diagram.'),
    )
  // The iframe height follows its contents. A child sized in vh would instead
  // follow the iframe and could grow on every measurement.
  const relativeHeight = /[\d.](?:[sld]?v(?:h|b|min|max)|cq(?:h|b|min|max))\b/i
  for (const node of elements) {
    for (const attr of ['height', 'width', 'font-size'])
      if (relativeHeight.test(node.getAttribute(attr))) node.removeAttribute(attr)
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
        relativeHeight.test(node.style.getPropertyValue(prop))
      )
        node.style.removeProperty(prop)
    }
    if (backgroundColor && !/var\(/i.test(backgroundColor)) node.style.backgroundColor = backgroundColor
    if (svgOnly) node.removeAttribute('data-action')
  }
  return clean
}
