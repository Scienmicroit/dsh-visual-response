import { numberLabel } from '../locale/format.js'
import { local } from '../locale/language.js'
import { boardItems } from '../board.js'
import { mapView } from './geography.js'
import { scheduleView } from './schedule.js'
import { tableView } from './table.js'
import { box, el } from './view.js'
import { colorsFor } from './palette.js'
import css from './board.css'
export { png } from './snapshot.js'
document.head.appendChild(document.createElement('style')).textContent = css

function metric(ctx, item, index) {
  const label = item.label || item.title
  const value = el('strong', 'metric-value', numberLabel(item.value))
  if (item.unit) value.append(el('small', '', item.unit))
  const tile = box('metric', el('span', '', label), value)
  tile.style.setProperty('--tone', ctx.colorFor(label) || colorsFor(ctx.dark)[index % 6])
  if (item.detail) tile.append(el('small', '', item.detail))
  return tile
}
function compare(ctx, item) {
  const view = box('comparison')
  item.options.forEach(({ name, points }, i) => {
    const part = box(
      'alternative',
      el('strong', '', name),
      el('ul', '', ...points.map((p) => el('li', '', p))),
    )
    part.style.setProperty('--tone', ctx.colorFor(name) || colorsFor(ctx.dark)[i])
    view.append(part)
  })
  return view
}
function group(ctx, item, index) {
  if (item.kind === 'metric') return metric(ctx, item, index)
  if (item.kind === 'compare') return compare(ctx, item)
  if (item.kind === 'map') return mapView(ctx, item, index)
  if (['gantt', 'calendar'].includes(item.kind)) return scheduleView(ctx, item, index)
  if (item.kind === 'table') return tableView(ctx, item, index)
}
export function render(ctx) {
  const data = JSON.parse(ctx.spec.content)
  const entries = boardItems(data)
  const board = box('board')
  let row
  for (const { index, item, error } of entries) {
    const part = el('section', 'board-part')
    if (item?.kind === 'metric') {
      if (!row) {
        row = box('metrics')
        let count = 1
        while (count < 4 && entries[index + count]?.item?.kind === 'metric') count++
        row.style.setProperty('--n', Math.min(count, data.columns || 4))
        board.append(row)
      }
      row.append(part)
    } else {
      row = null
      board.append(part)
    }
    try {
      if (error) throw Error()
      if (item.title && item.kind !== 'metric') part.append(el('h3', '', item.title))
      part.append(group(ctx, item, index))
    } catch {
      part.classList.add('item-error')
      part.setAttribute('role', 'status')
      part.replaceChildren(
        local('第 ', 'Item ') +
          (index + 1) +
          local(' 项未显示。', ' could not be displayed.') +
          (error || local('组件暂时无法绘制。', 'Component unavailable.')),
      )
    }
  }
  ctx.root.replaceChildren(board)
}
render.setup = (ctx, restored) => {
  ctx.restored = restored
}
