import { controlIcon } from './control-icon.js'
import { narrative as local } from '../locale/language.js'
import { el, box, svg } from './view.js'

// A width hint in CSS pixels. Respect authored line breaks; let very long
// labels wrap instead of stretching all the other rows to fit one string.
function labelWidth(text, padding = 28) {
  const lines = text.split('\n').map((line) => line.replace(/[^\x00-\x7f]/gu, 'xx').length)
  return Math.min(480, Math.max(...lines) * 8 + padding)
}

// Stacked statements share space. Only parallel arms and loop gutters add
// width. Track the leaf count separately for the narrow-screen minimum.
function measure(blocks = []) {
  let width = 188
  let lanes = 1
  for (const b of blocks) {
    if (typeof b === 'string' || b.call) {
      width = Math.max(width, b.call ? labelWidth(b.call, 80) : labelWidth(b))
    } else if (b.body) {
      const body = measure(b.body)
      width = Math.max(width, labelWidth(b.label ?? b.while ?? b.until ?? b.for, 100), body.width + 44)
      lanes = Math.max(lanes, body.lanes)
    } else {
      const arms = branches(b)
      width = Math.max(
        width,
        labelWidth(b.if ?? b.switch, 64),
        arms.reduce((n, arm) => n + arm.width, 0),
      )
      lanes = Math.max(
        lanes,
        arms.reduce((n, arm) => n + arm.lanes, 0),
      )
    }
  }
  return { width, lanes }
}

function branches(b) {
  if (b.if) return [measure(b.then), measure(b.else)]
  return b.cases.map(([label, children]) => {
    const arm = measure(children)
    return { ...arm, width: Math.max(arm.width, labelWidth(label)) }
  })
}

export function nsSize(blocks) {
  const { width, lanes } = measure(blocks)
  return { width: Math.max(368, width), minWidth: lanes * 46 }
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
      const empty = box(
        'stmt skip',
        (p.empty ?? (book ? 'arrow' : 'text')) === 'arrow'
          ? controlIcon('down', 17)
          : local('跳过', 'Skip'),
      )
      empty.setAttribute(
        'aria-label',
        local('空操作，继续下一步', 'No operation. Continue to the next step.'),
      )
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
        const [t, f] =
          b.labels ?? p.labels ?? (book ? ['T', 'F'] : [local('是', 'Yes'), local('否', 'No')])
        const [yesArm, noArm] = branches(b)
        const yes = { name: t, cls: 'yes', content: structure(b.then), size: yesArm.width }
        const no = { name: f, cls: 'no', content: structure(b.else), size: noArm.width }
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
        const widths = branches(b).map((arm) => arm.width)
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
          ? local('循环 ', 'Loop ')
          : b.while
            ? book
              ? 'Do-While '
              : local('当 ', 'While ')
            : book
              ? 'Do-Until '
              : local('直到 ', 'Until ')
        target = box('test', b.label ?? prefix + (b.for || b.while || b.until))
        list.append(box('repeat', ...(b.until ? [body, target] : [target, body])))
      }
      target.dataset.block = id
    }
    return list
  }
  const view = box(book ? 'ns textbook' : 'ns', structure(p.blocks))
  const { width, minWidth } = nsSize(p.blocks)
  view.style.minWidth = minWidth + 'px'
  view.style.setProperty('--ns-width', width + 'px')
  return view
}
