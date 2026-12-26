import { local } from '../locale/language.js'
// A zero denominator has no shares. Recompute on legend changes, including
// when the user hides the last category with a positive value.
export function pieNotice(p, hidden = []) {
  const skip = new Set(hidden)
  let visible = false
  for (const [i, value] of p.series[0].data.entries()) {
    if (skip.has(String(p.labels[i]))) continue
    visible = true
    if (value > 0) return ''
  }
  return visible
    ? local('总量为 0，无法计算占比', 'The total is zero. Shares are undefined.')
    : local('没有显示的数据', 'No data shown')
}

// Explicit ranges are the requested starting window, not a hard clip.
// Fit new data without writing into the source spec or the user's dataZoom.
function expand(bounds, min, max, margin = false) {
  if (!bounds || min > max) return bounds
  const [a, b] = bounds
  const lo = Math.min(a, min)
  const hi = Math.max(b, max)
  const span = hi - lo
  const pad = span * 0.05
  const step = 10 ** Math.floor(Math.log10(pad))
  if (!Number.isFinite(step) || step === 0) return [lo, hi]
  const down = lo - pad
  const up = hi + pad
  return [
    min < a || (margin && min === a)
      ? Math.min(min, Number((Math.floor(down / step) * step).toPrecision(14)))
      : a,
    max > b || (margin && max === b)
      ? Math.max(max, Number((Math.ceil(up / step) * step).toPrecision(14)))
      : b,
  ]
}

export function chartRanges({ kind, series, x, y, stacked }) {
  const scatter = kind === 'scatter'
  if (kind === 'pie' || kind === 'radar' || (!y && !(scatter && x))) return {}
  let left = Infinity,
    right = -Infinity,
    bottom = Infinity,
    top = -Infinity
  // ECharts stacks positive and negative values separately per category.
  const totals = kind === 'bar' && stacked ? [[], []] : null
  for (const line of series) {
    for (const [i, point] of line.data.entries()) {
      let value = scatter ? point[1] : point
      if (totals) {
        const side = totals[Number(value < 0)]
        value = side[i] = (side[i] || 0) + value
      }
      if (scatter) {
        left = Math.min(left, point[0])
        right = Math.max(right, point[0])
      }
      bottom = Math.min(bottom, value)
      top = Math.max(top, value)
    }
  }
  // Preserve the zero baseline for bars, including all-negative series.
  if (kind === 'bar' && y) y = [Math.min(0, y[0]), Math.max(0, y[1])]
  return { x: expand(x, left, right, true), y: expand(y, bottom, top, scatter) }
}

// Only for the uniform function grid. Preserve the actual samples and insert
// a gap when a step is concentrated in one interval, or two if a grid point
// lands on the step itself (e.g. sign(0)). Never alter measured chart data.
export function splitSteps(data) {
  const result = []
  let split = -1
  for (let i = 0; i < data.length; i++) {
    const a = data[i - 2]?.[1],
      b = data[i - 1]?.[1],
      c = data[i][1],
      d = data[i + 1]?.[1]
    if ([a, b, c, d].every(Number.isFinite)) {
      const step = Math.abs(c - b)
      const noise = 4 * Number.EPSILON * Math.max(Math.abs(b), Math.abs(c))
      if (step > 8 * Math.max(Math.abs(b - a), noise)) {
        if (step > 8 * Math.abs(d - c)) split = i
        else {
          const e = data[i + 2]?.[1]
          if (
            Number.isFinite(e) &&
            (c - b) * (d - c) > 0 &&
            Math.min(step, Math.abs(d - c)) > 8 * Math.max(Math.abs(b - a), Math.abs(e - d))
          )
            split = i + 1
        }
      }
    }
    if (i <= split) result.push([(data[i - 1][0] + data[i][0]) / 2, null])
    result.push(data[i])
  }
  return result
}

// Inspect each sampled curve separately: a pole in one series must not hide a
// second, bounded curve. The 95th percentile only diagnoses isolated blow-ups
// near poles. It is never used for observed chart data.
export function functionRange(series, requested) {
  let bottom = Infinity,
    top = -Infinity,
    limited = false
  for (const { data } of series) {
    const ys = data.map((point) => point[1]).filter(Number.isFinite)
    if (!ys.length) continue
    let min = Math.min(...ys),
      max = Math.max(...ys)
    if (ys.length >= 40) {
      const typical = ys.map(Math.abs).sort((a, b) => a - b)[Math.floor(0.95 * (ys.length - 1))]
      const peak = Math.max(Math.abs(min), Math.abs(max))
      if (typical > 0 && peak > 8 * typical) {
        let pole = ys.length < data.length
        const gaps = []
        for (let i = 1; i < data.length; i++) {
          const a = data[i - 1][1],
            b = data[i][1]
          if (Math.min(Math.abs(a), Math.abs(b)) <= typical * 2) continue
          // A pole between grid points can have the same sign on both
          // sides. Check for steep growth towards the gap from BOTH sides.
          const left = data[i - 2]?.[1],
            right = data[i + 1]?.[1]
          const spike =
            Number.isFinite(left) &&
            Number.isFinite(right) &&
            Math.abs(a) > 4 * Math.abs(left) &&
            Math.abs(b) > 4 * Math.abs(right)
          if (a * b < 0 || spike) {
            gaps.push(i)
            pole = true
          }
        }
        // Insert separators after scanning, without dropping finite samples.
        for (const i of gaps.reverse()) data.splice(i, 0, [data[i - 1][0] / 2 + data[i][0] / 2, null])
        if (pole) {
          limited = true
          // If the proposed window misses the entire curve, anchor the
          // fallback to its samples instead of producing an empty plot.
          const visible = requested && ys.some((y) => y >= requested[0] && y <= requested[1])
          const [lo, hi] = visible ? requested : [-typical * 1.2, typical * 1.2]
          min = Math.max(min, lo)
          max = Math.min(max, hi)
        }
      }
    }
    bottom = Math.min(bottom, min)
    top = Math.max(top, max)
  }
  if (requested) return expand(requested, bottom, top)
  return limited && bottom < top ? [bottom, top] : undefined
}
