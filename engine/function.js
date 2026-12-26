import { narrative as local, local as ui } from '../locale/language.js'
import { plot, plotBox, png as chartImage } from './plot.js'
import { png as snapshot } from './snapshot.js'
import { detailNote } from '../math.js'
import { functionRange, splitSteps } from './range.js'
import { evaluate, variables } from './vm.js'
import { detailPlan } from './detail-data.js'
import { detailView } from './detail-view.js'
import { highlight, suggest, selection, inspectControls } from './inspect.js'
import { box } from './view.js'
export async function png() {
  if (document.querySelector('.detail-only')) return snapshot()
  const image = await chartImage()
  return document.querySelector('.function-primary') ? snapshot(image) : image
}
export async function render(ctx) {
  const p = JSON.parse(ctx.spec.content)
  const expr = p.curves.map((c) => '(' + c.expr + ')').join(',')
  const state = { ...ctx.state }
  if (p.detail?.only && !ctx.draft) {
    ctx.root.classList.add('detail-only')
    ctx.summary = p.curves.map((c) => c.name + ' = ' + c.expr).join(local('，', ', '))
    const plan = detailPlan(p, state)
    ctx.summary = detailNote({ ...p.detail, x: plan.range }) + '\n' + ctx.summary
    ctx.root.replaceChildren(await renderDetail(ctx, p, expr, plan, state))
    return
  }
  const [lo, hi] = p.x || [-10, 10]
  // Include the midpoints of the original 500 intervals in the same VM call.
  const step = (hi - lo) / 1000
  const result = JSON.parse(
    await evaluate(
      variables(state) +
        'JSON.stringify(Array.from({length:1001},(_,i)=>{const x=' +
        lo +
        '+i*' +
        step +
        ';return [' +
        expr +
        '].map(y=>Number.isFinite(y)?y:null)}))',
      { expression: true },
    ),
  )
  const series = p.curves.map((c, j) => ({
    name: c.name,
    data: result.map((row, i) => [
      lo + i * step,
      Number.isFinite(row[j]) && Math.abs(row[j]) <= Number.MAX_VALUE / 4 ? row[j] : null,
    ]),
  }))
  if (!series.some((l) => l.data.some((d) => d[1] !== null)))
    throw Error(ui('当前区间没有有效函数值。', 'No valid function values in this interval.'))
  const y = functionRange(series, p.y)
  for (const curve of series) curve.data = splitSteps(curve.data)
  const gaps = series.some((curve) => curve.data.some(([, v]) => v === null))
  ctx.summary = gaps
    ? local(
        '部分取样无效或变化过快，图中已断开连线。有限取样不能判定间断类型。',
        'The curve breaks at invalid samples and rapid changes. Finite samples cannot classify a discontinuity.',
      )
    : ''
  document.getElementById('note').textContent = ctx.summary
  const options = { kind: 'line', series, x: [lo, hi], y }
  if (ctx.draft) return plot(ctx, options)
  const lines = p.curves.map(({ name }, index) => ({
    name,
    index,
    data: result.map((row) => row[index]),
  }))
  const xs = result.map((_, i) => lo + i * step)
  if (!p.detail && ctx.spec.static) {
    const note = document.getElementById('note')
    const resized = () => {
      const hint = suggest(ctx, { ...plotBox(), lines, xs })
      note.textContent = [
        ctx.summary,
        hint && hint.label + local('，请结合数值判断。', '. Check the numerical values.'),
      ]
        .filter(Boolean)
        .join(' ')
    }
    plot({ ...ctx, resized }, options)
    resized()
    return
  }
  if (!ctx.primary) {
    ctx.canvas = box('function-canvas')
    ctx.primary = box('function-primary', ctx.canvas)
    ctx.primary.style.height = (ctx.spec.height || 376) + 'px'
    ctx.root.append(ctx.primary)
  }
  // Never reset the chart in the middle of a dataZoom gesture. Recompute
  // its panels once the gesture settles; slider updates use one VM snapshot.
  const summary = ctx.summary
  const refresh = async () => {
    const run = ++ctx.inspection
    const area = { ...plotBox(), surface: ctx.primary, lines, xs }
    const hint = suggest(ctx, area)
    const detail = selection(ctx, p, hint)
    const config = { ...p, detail }
    const plan = detail && detailPlan(config, state)
    const panel = plan && (await renderDetail(ctx, config, expr, plan, state))
    if (run !== ctx.inspection) return
    ctx.primary.querySelector('.inspect-mark')?.remove()
    const mark = highlight(area, plan, detail)
    const bar = inspectControls(ctx, p, area, hint, detail, mark)
    ctx.root.querySelector('.inspect-toolbar')?.remove()
    ctx.root.querySelector('.math-details')?.remove()
    if (bar) ctx.root.append(bar)
    if (panel) ctx.root.append(panel)
    ctx.summary = plan ? detailNote({ ...detail, x: plan.range }) + '\n' + summary : summary
  }
  ctx.inspection = (ctx.inspection ?? 0) + 1
  clearTimeout(ctx.refreshTimer)
  ctx.refresh = () => {
    ++ctx.inspection
    clearTimeout(ctx.refreshTimer)
    ctx.refreshTimer = setTimeout(async () => {
      await refresh()
      ctx.fitPage()
      ctx.changed()
    }, 80)
  }
  plot(
    {
      ...ctx,
      root: ctx.canvas,
      changed: () => ctx.refresh(),
      resized: () => {
        if (ctx.canvas.clientWidth !== ctx.chartWidth) {
          ctx.chartWidth = ctx.canvas.clientWidth
          ctx.refresh()
        }
      },
    },
    options,
  )
  ctx.chartWidth = ctx.canvas.clientWidth
  return refresh()
}
async function renderDetail(ctx, p, expr, plan, state) {
  // Keep the main chart usable even if a separate batch exhausts its budget.
  const sample = async (xs) => {
    if (!xs.length) return []
    try {
      const rows = JSON.parse(
        await evaluate(
          variables(state) +
            'JSON.stringify(' +
            JSON.stringify(xs) +
            '.map(x=>[' +
            expr +
            '].map(y=>Number.isFinite(y)?y:null)))',
          { expression: true },
        ),
      )
      return Array.isArray(rows) && rows.length === xs.length && rows.every(Array.isArray) ? rows : []
    } catch {
      return []
    }
  }
  const rows = await sample(plan.xs)
  const waves = await sample(plan.sides.flat())
  return detailView(ctx, p, plan, rows, waves)
}
