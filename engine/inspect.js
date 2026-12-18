import { local } from '../locale/language.js'
import { box, svg, el } from './view.js'
import { crowding } from './detail-data.js'

export function suggest(ctx, area) {
  const { x, y, width, height, xs, lines, spacing } = area
  const visible = lines.filter((l) => !ctx.view.hidden?.includes(l.name))
  const scale = area.scale || 1
  const hint = crowding(xs, visible, x, y, width * scale, height * scale)
  if (hint) return hint
  if (spacing > 0 && (spacing * width * scale) / (x[1] - x[0]) < 10)
    return { label: local('标记间距很小', 'Markers are close together') }
  if (area.uncertain) return { label: local('局部取样不稳定', 'Local samples are unstable') }
}

export function selection(ctx, p, hint) {
  const v = ctx.view.detail
  if ((!v && !p.detail) || p.detail?.only || ctx.spec.static) return p.detail
  if (v?.mode === 'original') return
  const detail = { ...p.detail, mode: v?.mode ?? p.detail.mode }
  if (v?.x) detail.x = v.x
  else if (ctx.view.zoom && p.curves && (ctx.view.zoom[0] > 0 || ctx.view.zoom[1] < 100)) {
    const [lo, hi] = p.x || [-10, 10]
    detail.x = ctx.view.zoom.map((t) => lo + ((hi - lo) * t) / 100)
  } else if (v && !detail.x && p.curves && hint?.x) {
    detail.x = hint.x
    if (hint.anchor !== undefined) detail.anchor = hint.anchor
  }
  if (v?.y) detail.y = v.y
  if (v && !detail.focus && hint?.focus) detail.focus = hint.focus
  if (v?.difference !== undefined) detail.difference = v.difference
  return detail
}

// Both renderers use coordinates in their own plot box. A hairline is the
// smallest visible marker; the local sampler still uses the actual interval.
export function region(area, x, y = area.y) {
  const clip = (range, [lo, hi]) => range.map((t) => Math.min(1, Math.max(0, (t - lo) / (hi - lo))))
  const [l, r] = clip(x, area.x),
    [b, t] = clip(y, area.y)
  if (!(r > l && t > b)) return
  return [l, 1 - t, r - l, t - b]
}
export function highlight(area, plan, detail) {
  const { surface, left, top, width, height } = area
  const rect =
    surface instanceof SVGElement ? svg('rect', { class: 'inspect-mark' }) : box('inspect-mark')
  const paint = ([l, t, w, h]) => {
    const W = Math.max(1, w * width),
      H = Math.max(1, h * height)
    const x = left + Math.min(l * width, width - W),
      y = top + Math.min(t * height, height - H)
    if (rect instanceof SVGElement) {
      for (const [k, v] of Object.entries({ x, y, width: W, height: H })) rect.setAttribute(k, v)
    } else {
      // ECharts keeps pixel margins at both ends. Let CSS follow a width
      // change immediately, even while the next VM sample batch is pending.
      const margins = surface.clientWidth - width
      Object.assign(rect.style, {
        left: 'calc(' + left + 'px + (100% - ' + margins + 'px) * ' + l + ')',
        top: y + 'px',
        width: 'max(1px, calc((100% - ' + margins + 'px) * ' + w + '))',
        height: H + 'px',
      })
    }
    if (!rect.parentNode) surface.append(rect)
  }
  const bounds = plan && region(area, plan.range, detail.y)
  if (bounds) paint(bounds)
  return { rect, paint, bounds }
}

// The selection layer exists only while armed. Outside it, ECharts keeps
// its normal zoom/pan gestures and the conversation keeps vertical scrolling.
function arm(ctx, area, mark, button, choose) {
  const { surface, left, top, width, height } = area
  const layer =
    surface instanceof SVGElement
      ? svg('rect', { x: left, y: top, width, height, fill: 'transparent', class: 'inspect-drag' })
      : box('inspect-drag')
  if (!(surface instanceof SVGElement))
    Object.assign(layer.style, {
      left: left + 'px',
      top: top + 'px',
      width: width + 'px',
      height: height + 'px',
    })
  const label = button.textContent
  button.textContent = local('取消框选', 'Cancel selection')
  button.setAttribute('aria-pressed', 'true')
  let start, id
  const stop = () => {
    if (mark.bounds) mark.paint(mark.bounds)
    else mark.rect.remove()
    layer.remove()
    document.removeEventListener('keydown', escape, true)
    button.textContent = label
    button.setAttribute('aria-pressed', 'false')
    ctx.cancelBrush = null
  }
  const escape = (e) => {
    if (e.key === 'Escape') {
      e.stopPropagation()
      stop()
    }
  }
  document.addEventListener('keydown', escape, true)
  ctx.cancelBrush = stop
  const point = (e) => {
    const r = layer.getBoundingClientRect()
    const clamp = (t) => Math.min(1, Math.max(0, t))
    return [clamp((e.clientX - r.left) / r.width), clamp((e.clientY - r.top) / r.height)]
  }
  const selection = (e) => {
    const [a, b] = start,
      [u, v] = point(e)
    return [Math.min(a, u), Math.min(b, v), Math.abs(a - u), Math.abs(b - v)]
  }
  layer.onpointerdown = (e) => {
    if (id !== undefined || e.button !== 0) return
    e.preventDefault()
    id = e.pointerId
    layer.setPointerCapture(id)
    start = point(e)
  }
  layer.onpointermove = (e) => {
    if (id === e.pointerId) mark.paint(selection(e))
  }
  layer.onpointercancel = stop
  layer.onlostpointercapture = stop
  layer.onpointerup = (e) => {
    if (e.pointerId !== id) return
    const [l, t, w, h] = selection(e)
    const r = layer.getBoundingClientRect()
    stop()
    if (w * r.width < 6 || h * r.height < 6) return
    const scale = ([a, b], s) => a + s * (b - a)
    const x = [l, l + w].map((s) => scale(area.x, s))
    const y = [1 - t - h, 1 - t].map((s) => scale(area.y, s))
    if (x[1] > x[0] && y[1] > y[0]) choose({ mode: 'zoom', x, y })
  }
  surface.append(layer)
}

export function inspectControls(ctx, p, area, hint, detail, mark) {
  ctx.cancelBrush?.()
  const bar = box('inspect-toolbar')
  if (detail && mark && !mark.bounds)
    bar.append(
      box(
        'inspect-hint',
        local('局部范围在当前主图之外。', 'The selected region is outside the main plot.'),
      ),
    )
  if (ctx.spec.static && !detail && hint)
    bar.append(
      box('inspect-hint', hint.label + local('，请结合数值判断。', '. Check the numerical values.')),
    )
  if (ctx.spec.static || ctx.draft || p.detail?.only) return bar.childNodes.length ? bar : null
  const mode = detail?.mode || 'original'
  const choose = (patch) => {
    ctx.cancelBrush?.()
    ctx.view.detail = { ...ctx.view.detail, mode, ...patch }
    ctx.draw()
  }
  const action = (label, on, fn) => {
    const button = el('button', '', label)
    if (on !== null) button.setAttribute('aria-pressed', String(on))
    button.onclick = fn
    bar.append(button)
    return button
  }
  const modes = area
    ? [
        ['original', local('原图', 'Original')],
        ['zoom', local('局部放大', 'Close-up')],
        ['sketch', local('简化草图', 'Sketch')],
        ['both', local('对照', 'Compare')],
      ]
    : [
        ['original', local('原图', 'Original')],
        ['sketch', hint.label],
      ]
  for (const [key, label] of modes) action(label, mode === key, () => choose({ mode: key }))
  if (area) {
    const select = action(local('框选放大', 'Zoom to selection'), false, () =>
      ctx.cancelBrush ? ctx.cancelBrush() : arm(ctx, area, mark, select, choose),
    )
    select.title = local(
      '在主图内拖动选取横纵坐标范围，按 Esc 取消',
      'Drag on the plot to select a range. Press Esc to cancel.',
    )
    if (p.curves?.length > 1) {
      const enabled = !!detail?.difference && mode !== 'sketch'
      action(local('差值', 'Difference'), enabled, () =>
        choose({
          mode: mode === 'both' ? mode : 'zoom',
          difference: enabled ? false : hint?.pair || p.detail?.difference || true,
        }),
      )
    }
    if (ctx.view.detail?.x || ctx.view.zoom)
      action(local('恢复范围', 'Reset range'), null, () => {
        delete ctx.view.zoom
        choose({ x: undefined, y: undefined })
      })
    if (hint && !detail) bar.append(box('inspect-hint', hint.label))
  }
  return bar
}
