import { el, box, svg } from './view.js'

// Size nested branches by leaf count, not by the number of siblings.
function lanes(blocks) {
  return Math.max(
    1,
    ...blocks.map((b) => {
      if (typeof b === 'string' || b.call) return 1
      if (b.if) return lanes(b.then) + lanes(b.else || [])
      if (b.cases) return b.cases.reduce((sum, [, children]) => sum + lanes(children), 0)
      return lanes(b.body)
    }),
  )
}
function diagonals(left, right = left) {
  const lines = svg('svg', { viewBox: '0 0 100 100', preserveAspectRatio: 'none', 'aria-hidden': true })
  lines.append(
    svg('path', {
      d: 'M0 0L' + left + ' 100M' + right + ' 100L100 0',
      fill: 'none',
      stroke: 'var(--edge)',
      'vector-effect': 'non-scaling-stroke',
    }),
  )
  return lines
}

export function nsView(p) {
  const book = p.notation === 'textbook'
  let index = 0
  function structure(blocks = []) {
    const list = box('blocks')
    if (!blocks.length) {
      const empty = box('stmt skip', (p.empty ?? (book ? 'arrow' : 'text')) === 'arrow' ? '↓' : '跳过')
      empty.setAttribute('aria-label', '空操作，继续下一步')
      list.append(empty)
    }
    for (const b of blocks) {
      // Number in semantic order (condition, true branch, false branch)
      // before mirroring. Empty paths do not consume a block number.
      const id = ++index
      let target
      if (typeof b === 'string' || b.call) {
        target = b.call ? box('stmt call', el('span', '', b.call)) : box('stmt', b)
        list.append(target)
      } else if (b.if) {
        const [t, f] = b.labels ?? p.labels ?? (book ? ['T', 'F'] : ['是', '否'])
        const yes = { name: t, cls: 'yes', content: structure(b.then), size: lanes(b.then) }
        const no = { name: f, cls: 'no', content: structure(b.else), size: lanes(b.else || []) }
        const [left, right] =
          (b.trueSide ?? p.trueSide ?? (book ? 'right' : 'left')) === 'left' ? [yes, no] : [no, yes]
        const split = (100 * left.size) / (left.size + right.size)
        target = box(
          'condition',
          box('', b.if),
          box('sides', el('span', left.cls, left.name), el('span', right.cls, right.name)),
          diagonals(split),
        )
        const halves = box('halves', left.content, right.content)
        halves.style.gridTemplateColumns = split + '% minmax(0,1fr)'
        list.append(box('branch', target, halves))
      } else if (b.switch) {
        const columns = box('cases')
        const widths = b.cases.map(([, items]) => lanes(items))
        columns.style.gridTemplateColumns = widths.map((w) => 'minmax(0,' + w + 'fr)').join(' ')
        for (const [label, items] of b.cases)
          columns.append(box('case', box('case-title', label), structure(items)))
        target = box('select', box('', b.switch))
        if (book) {
          const sum = widths.reduce((a, b) => a + b)
          target.append(diagonals((100 * widths[0]) / sum, 100 - (100 * widths.at(-1)) / sum))
        }
        list.append(box('branch', target, columns))
      } else {
        const side = b.side ?? (book && b.until ? 'right' : 'left')
        const body = box('loop ' + side, structure(b.body))
        const prefix = b.for
          ? '循环 '
          : b.while
            ? book
              ? 'Do-While '
              : '当 '
            : book
              ? 'Do-Until '
              : '直到 '
        target = box('test', b.label ?? prefix + (b.for || b.while || b.until))
        list.append(box('repeat', ...(b.until ? [body, target] : [target, body])))
      }
      target.dataset.block = id
    }
    return list
  }
  const view = box(book ? 'ns textbook' : 'ns', structure(p.blocks))
  view.style.minWidth = lanes(p.blocks) * 46 + 'px'
  return view
}
