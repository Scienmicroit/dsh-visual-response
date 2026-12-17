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

export function chartRanges({ kind, series, x, y }) {
  const scatter = kind === 'scatter'
  if (kind === 'pie' || kind === 'radar' || (!y && !(scatter && x))) return {}
  let left = Infinity,
    right = -Infinity,
    bottom = Infinity,
    top = -Infinity
  for (const line of series) {
    for (const point of line.data) {
      const value = scatter ? point[1] : point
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
    if (requested && min >= requested[0] && max <= requested[1]) {
      bottom = Math.min(bottom, min)
      top = Math.max(top, max)
      continue
    }
    if (ys.length >= 40) {
      const typical = ys.map(Math.abs).sort((a, b) => a - b)[Math.floor(0.95 * (ys.length - 1))]
      const peak = Math.max(Math.abs(min), Math.abs(max))
      if (typical > 0 && peak > 8 * typical) {
        let pole = ys.length < data.length
        for (let i = 1; i < data.length; i++) {
          const a = data[i - 1][1],
            b = data[i][1]
          if (a * b < 0 && Math.min(Math.abs(a), Math.abs(b)) > typical * 2) {
            // Do not connect opposite sides of a vertical asymptote.
            data[i][1] = null
            pole = true
          }
        }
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
