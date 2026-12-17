import { protectNumbers } from './numbers.js'
// One pass per changed drawing, width or font. Keep only properties we actually
// changed so that a wider frame starts with the author's own layout again.
export function layoutGuard(root, footer, kind) {
  let changes = [],
    lastWidth = -1
  function set(node, property, value) {
    const style = node.style
    const before = style.getPropertyValue(property)
    if (before === value) return
    changes.push([node, property, before, style.getPropertyPriority(property)])
    style.setProperty(property, value)
  }
  function reflow() {
    const boxes = [
      ...root.querySelectorAll(
        'div,section,article,aside,header,p,li,h1,h2,h3,h4,button,span,strong,b,small',
      ),
    ].filter((n) => n instanceof HTMLElement && n.childNodes.length && n.textContent.trim())
    const rows = boxes.filter(
      (n) => !n.children[1]?.style.gridRow && /^(inline-)?(grid|flex)$/.test(n.style.display),
    )
    const available = root.clientWidth - 24
    // Rescue cramped grids before resorting to word breaks. Never reflow SVG,
    // timelines or positioning primitives such as empty bars and spacers.
    const wide = boxes.filter((n) => n.offsetWidth > available + 1)
    const cramped = rows.filter((n) => {
      const children = [...n.children].filter((c) => c instanceof HTMLElement && c.textContent.trim())
      if (children.length < 2) return false
      const narrow = children.some(
        (c) =>
          c.clientWidth &&
          c.clientWidth < 70 &&
          c.textContent.trim().length > 6 &&
          c.offsetHeight >= 3 * parseFloat(getComputedStyle(c).fontSize),
      )
      return n.scrollWidth > n.clientWidth + 1 || n.offsetWidth > available + 1 || narrow
    })
    for (const node of wide) {
      set(node, 'max-width', '100%')
      set(node, 'min-width', '0')
    }
    for (const node of cramped) {
      if (node.style.display.endsWith('grid')) set(node, 'grid-template-columns', 'minmax(0, 1fr)')
      else if (!node.style.flexDirection.startsWith('column')) set(node, 'flex-wrap', 'wrap')
      for (const child of node.children) {
        if (!(child instanceof HTMLElement) || !child.textContent.trim()) continue
        set(child, 'max-width', '100%')
        set(child, 'min-width', '0')
      }
    }
    const overflow = boxes.filter((n) => n.clientWidth > 0 && n.scrollWidth > n.clientWidth + 1)
    for (const n of overflow) set(n, 'overflow-wrap', 'anywhere')
    // Expand only clipped text boxes, never reduce an authored height. Read
    // descendants first to catch overflow propagating to a fixed-height parent.
    const short = boxes.filter(
      (n) => n.style.height && n.clientHeight && n.scrollHeight > n.clientHeight + 1,
    )
    for (const n of short) {
      set(n, 'min-height', n.style.height)
      set(n, 'height', 'auto')
    }
  }
  return (force = false) => {
    const width = root.clientWidth
    if (!width || (!force && width === lastWidth)) return
    lastWidth = width
    for (const [n, p, v, priority] of changes.reverse())
      if (n.isConnected) n.style.setProperty(p, v, priority)
    changes = []
    protectNumbers(root, kind, set)
    if (kind === 'interactive') reflow()
    const rows = [...footer.querySelectorAll('label')].filter((n) => n.scrollWidth > n.clientWidth + 1)
    for (const n of rows) {
      set(n, 'flex-wrap', 'wrap')
      set(n, 'overflow-wrap', 'anywhere')
      const slider = n.querySelector('input[type=range]')
      if (slider) {
        set(slider, 'order', '1')
        set(slider, 'flex-basis', '100%')
      }
    }
  }
}
