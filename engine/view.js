export function el(tag, cls, ...items) {
  const node = document.createElement(tag)
  node.className = cls
  node.append(...items)
  return node
}
export const box = (cls, ...items) => el('div', cls, ...items)
export function svg(tag, attrs, text) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag)
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v)
  if (text !== undefined) node.textContent = text
  return node
}
export function drawing(w, h, title) {
  const image = svg('svg', { viewBox: '0 0 ' + w + ' ' + h, role: 'img', 'aria-label': title })
  function add(tag, attrs, text) {
    const node = svg(tag, attrs, text)
    image.append(node)
    return node
  }
  return { image, add }
}
