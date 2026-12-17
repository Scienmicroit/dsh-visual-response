// Keep numbers and suffixes together. Use the measured width, since +0.12%
// and −1,234,567.89 MB can occur in otherwise identical tiles.
const numeric =
  /^[+−-]?[¥￥$€]?\s*\d[\d,.]*(?:[eE][+−-]?\d+)?(?:\s*[%‰％°℃¥￥a-zA-Z\u4e00-\u9fff/²³]+)?$/u
function protectValues(root, set) {
  for (const n of root.querySelectorAll(
    '.cell b,.trace-value b,.matrix span,.metric-value,.ev-metric b',
  )) {
    if (numeric.test(n.textContent.trim())) set(n, 'white-space', 'nowrap')
  }
  const grids = [...root.querySelectorAll('.metrics,.ev-totals,.trace-values')]
  const measure = grids.map((grid) => {
    const g = getComputedStyle(grid)
    const cells = [...grid.children]
    const gap = parseFloat(g.columnGap) || 0
    const min = Math.max(
      ...cells.map((cell) => {
        const v = cell.querySelector('.metric-value,b')
        if (!v || !numeric.test(v.textContent.trim())) return 0
        const style = getComputedStyle(v.parentElement)
        return v.scrollWidth + parseFloat(style.paddingLeft) + parseFloat(style.paddingRight) + 2
      }),
    )
    const columns = g.gridTemplateColumns.split(' ').length
    return [grid, columns, Math.max(1, Math.floor((grid.clientWidth + gap) / (min + gap)))]
  })
  for (const [grid, columns, count] of measure) {
    if (count < columns) set(grid, 'grid-template-columns', 'repeat(' + count + ',minmax(0,1fr))')
  }
  const cells = [...root.querySelectorAll('.cell b')].filter((n) => n.scrollWidth > n.clientWidth + 1)
  for (const n of cells) {
    set(n.parentElement, 'flex-basis', 'max-content')
    set(n.parentElement, 'max-width', '100%')
  }
  // A single exceptionally long value can still exceed the whole column.
  // Reduce just its type size, retaining every digit and the original unit.
  const sizes = []
  for (const n of root.querySelectorAll('.metric-value,.ev-metric b,.cell b')) {
    if (!numeric.test(n.textContent.trim())) continue
    const parent = n.parentElement,
      style = getComputedStyle(parent)
    const space = parent.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)
    if (space > 0 && n.scrollWidth > space + 1) {
      const ratio = Math.min(1, (space - 2) / n.scrollWidth)
      sizes.push([n, parseFloat(getComputedStyle(n).fontSize) * ratio])
    }
  }
  for (const [n, size] of sizes) set(n, 'font-size', Math.max(11, size) + 'px')
}

// Recognize an unambiguous row of label / percentage track / numeric value.
// Independent flex bases can invert a comparison. Put the tracks on their own
// lines if the labels stole different amounts of space. Never resize a fill.
function alignBars(root, set) {
  const groups = new Map()
  for (const fill of root.querySelectorAll('div[style],span[style]')) {
    if (!/^\d+(?:\.\d+)?%$/.test(fill.style.width) || parseFloat(fill.style.width) > 100) continue
    const track = fill.parentElement,
      row = track?.parentElement
    if (
      !row ||
      row === root ||
      row.children.length !== 3 ||
      row.children[1] !== track ||
      track.children.length !== 1 ||
      !row.firstElementChild.textContent.trim() ||
      !numeric.test(row.lastElementChild.textContent.trim()) ||
      !['flex', 'grid'].includes(row.style.display) ||
      !track.clientHeight
    )
      continue
    const group = row.parentElement
    if (!groups.has(group)) groups.set(group, [])
    groups.get(group).push({ row, track })
  }
  for (const bars of groups.values()) {
    const widths = bars.map((b) => b.track.clientWidth)
    if (bars.length < 2 || Math.max(...widths) - Math.min(...widths) < 2) continue
    const width = Math.min(
      ...bars.map(({ row }) => {
        const s = getComputedStyle(row)
        return row.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight)
      }),
    )
    if (width <= 0) continue
    for (const { row, track } of bars) {
      set(row, 'display', 'grid')
      set(row, 'grid-template-columns', 'minmax(0,1fr) auto')
      set(row, 'height', 'auto')
      set(row.lastElementChild, 'white-space', 'nowrap')
      set(track, 'grid-column', '1 / -1')
      set(track, 'grid-row', '2')
      set(track, 'width', width + 'px')
    }
  }
}
export function protectNumbers(root, kind, set) {
  if (kind === 'lesson' || kind === 'board') protectValues(root, set)
  if (kind === 'interactive') {
    for (const n of root.querySelectorAll('div,span,b,small,strong')) {
      if (!n.childElementCount && numeric.test(n.textContent.trim())) set(n, 'white-space', 'nowrap')
    }
    alignBars(root, set)
  }
}
