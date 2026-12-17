import { exportRows, tableData, tableState, visibleRows } from '../table.js'
import { box, el } from './view.js'
import css from './table.css'

document.head.appendChild(document.createElement('style')).textContent = css

export function tableView(ctx, item, index) {
  const { columns } = item
  const { rows, issues } = tableData(item)
  const fixed = ctx.spec.static
  const key = 'table' + index
  const state = tableState(fixed ? null : (ctx.state[key] ?? ctx.restored?.[key]), columns.length)
  if (!fixed) ctx.state[key] = state

  const view = box('dt-view')
  const controls = box('dt-controls')
  const status = el('span', 'dt-status')
  status.setAttribute('role', 'status')
  const clear = el('button', 'dt-clear', '清空')
  const download = el('button', 'dt-export', '导出 CSV')
  const input = el('input', 'dt-filter')
  const head = el('tr', '')
  const body = el('tbody', '')
  const table = el('table', 'dt-table', el('thead', '', head), body)
  table.setAttribute('aria-label', item.title || ctx.spec.title)
  table.dataset.layout = columns.length > 6 ? 'wide' : columns.length > 3 ? 'medium' : 'short'
  const numbers = columns.map(
    (_, i) =>
      rows.some((r) => typeof r[i] === 'number') &&
      rows.every((r) => r[i] == null || r[i] === '' || typeof r[i] === 'number'),
  )
  let visible
  function update() {
    visible = visibleRows(rows, state)
    clear.disabled = !state.query
    download.disabled = !visible.length
    status.textContent = state.query
      ? '匹配 ' + visible.length + ' / ' + rows.length + ' 行'
      : rows.length + ' 行'
    for (const [i, th] of [...head.children].entries()) {
      if (state.column === i)
        th.setAttribute('aria-sort', state.order === 1 ? 'ascending' : 'descending')
      else th.removeAttribute('aria-sort')
    }
    body.replaceChildren()
    if (!visible.length) {
      const empty = el('td', 'dt-empty', '未找到匹配项，请修改或清空筛选条件。')
      empty.colSpan = columns.length
      body.append(el('tr', '', empty))
    }
    for (const row of visible) {
      const tr = el('tr', '')
      row.forEach((value, i) => {
        const td = el('td', numbers[i] ? 'dt-number' : '', String(value ?? '—'))
        td.dataset.column = columns[i]
        if (value === null) td.classList.add('dt-missing')
        tr.append(td)
      })
      body.append(tr)
    }
  }
  function change() {
    update()
    ctx.changed()
  }
  columns.forEach((label, i) => {
    const th = el('th', numbers[i] ? 'dt-number' : '')
    th.scope = 'col'
    if (fixed) th.textContent = label
    else {
      const button = el('button', 'dt-sort', el('span', '', label))
      button.setAttribute('aria-label', '按' + label + '排序')
      button.title = '依次切换升序、降序和原序'
      button.onclick = () => {
        state.order = state.column !== i ? 1 : state.order === 1 ? -1 : 0
        state.column = state.order ? i : -1
        change()
      }
      th.append(button)
    }
    head.append(th)
  })
  if (!fixed) {
    input.type = 'search'
    input.maxLength = 120
    input.placeholder = '筛选所有列'
    input.setAttribute('aria-label', '筛选所有列')
    input.value = input.defaultValue = state.query
    function search() {
      if (input.value === state.query) return
      state.query = input.defaultValue = input.value.slice(0, input.maxLength)
      change()
    }
    input.oninput = (e) => {
      if (!e.isComposing) search()
    }
    input.addEventListener('compositionend', search)
    clear.onclick = () => {
      input.value = ''
      search()
      input.focus()
    }
    controls.append(input, clear, status)
    if (parent !== window && typeof ctx.exportCSV === 'function') {
      download.onclick = (e) => {
        if (e.isTrusted && visible.length) ctx.exportCSV(exportRows(columns, visible))
      }
      controls.append(download)
    }
    view.append(controls)
  }
  if (issues.length) {
    const warning = box(
      'dt-issues',
      issues.slice(0, 2).join('。') + (issues.length > 2 ? '。共跳过 ' + issues.length + ' 行。' : ''),
    )
    warning.setAttribute('role', 'status')
    view.append(warning)
  }
  view.append(table)
  update()
  return view
}
