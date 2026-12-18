import { narrative as local } from '../locale/language.js'
// The inset has its own samples. Zooming a raster or cropping the original
// thousand points loses the very features we want to inspect.
export function localWindow(p, s, zoomRadius) {
  if (p.detail.x) return p.detail.x
  if (!p.curves && (p.kind === 'limit' || p.kind === 'derivative')) {
    // If the main plot already follows h, take a smaller window inside it.
    const r =
      p.kind === 'limit'
        ? zoomRadius
          ? zoomRadius / 8
          : Math.min(0.5, 2 * 10 ** -s.k)
        : Math.min(0.5, Math.abs(s.h) * 1.2 || 0.1)
    return [s.at - r, s.at + r]
  }
  const [a, b] = !p.curves && p.kind === 'integral' ? [s.a, s.b] : p.x || [-10, 10]
  const center = (a + b) / 2
  const radius = Math.abs(b - a) / 20 || 0.1
  return [center - radius, center + radius]
}

// Approach the focus independently on each side. A decimal grid alone
// can keep hitting the same phase of a periodic expression.
export function detailPlan(p, s, zoomRadius) {
  const range = localWindow(p, s, zoomRadius)
  const wave = p.detail.focus === 'oscillation'
  const xs = wave && p.detail.mode === 'sketch' ? [] : localGrid(range)
  const [lo, hi] = range
  const center =
    p.detail.anchor ??
    (!p.curves && s.at >= lo && s.at <= hi ? s.at : lo === 0 || hi === 0 ? 0 : (lo + hi) / 2)
  const sides = wave
    ? range.map((edge) => {
        const side = []
        for (let i = 0; i < 440; i++) {
          const t = i === 0 ? 0 : (i + 0.35 * Math.sin(i * Math.SQRT2)) / 55
          const x = center + (edge - center) * 10 ** -t
          if (x === center || x === side.at(-1)) break
          side.push(x)
        }
        return side
      })
    : []
  return { range, xs, center, sides }
}

// Compress only alternating, well-separated observations. Interruption by
// undefined samples breaks a run. Never generate a cycle from a formula name.
export function turningSamples(values) {
  return turningIndices(values).map((i) => values[i])
}
export function turningIndices(values) {
  const ys = values.filter(Number.isFinite)
  const min = Math.min(...ys),
    max = Math.max(...ys)
  const span = max - min
  if (!Number.isFinite(span) || span <= 64 * Number.EPSILON * Math.max(Math.abs(min), Math.abs(max)))
    return []
  let turns = [],
    best = []
  for (const [i, y] of values.entries()) {
    if (!Number.isFinite(y)) {
      turns = []
      continue
    }
    const side = y > min + 0.66 * span ? 1 : y < min + 0.34 * span ? -1 : 0
    if (!side) continue
    const prev = turns.at(-1)
    if (!prev || prev.side !== side) turns.push({ side, y, i })
    else if ((y - prev.y) * side > 0) Object.assign(prev, { y, i })
    if (turns.length > best.length) best = turns
    if (best.length > 8) break
  }
  return best.length >= 5 ? best.slice(0, 8).map((t) => t.i) : []
}

// Endpoints plus off-grid checks. Keep the batch within the existing
// QuickJS output budget even for eight simultaneous curves.
export function localGrid([a, b]) {
  const xs = []
  const step = (b - a) / 320
  for (let i = 0; i < 320; i++) {
    const left = a + i * step
    xs.push(left, left + step / Math.PI, left + step / 2)
  }
  xs.push(b)
  return xs.every((x, i) => Number.isFinite(x) && (!i || x > xs[i - 1])) ? xs : []
}

const finite = Number.isFinite
export function localRange(lines) {
  let min = Infinity,
    max = -Infinity
  for (const { data } of lines) {
    const ys = data.filter(finite)
    if (!ys.length) continue
    min = Math.min(min, ...ys)
    max = Math.max(max, ...ys)
  }
  if (!finite(max - min)) return
  const pad = (max - min || Math.abs(min) || 1) * 0.08
  const lo = min - pad,
    hi = max + pad
  if (finite(hi - lo) && hi > lo) return [lo, hi]
}

// A localized jump or an unresolved oscillation should not turn into
// an invented chord. Keep the actual samples as individual dots there.
export function localSegments(ys, span) {
  const runs = [],
    dots = []
  let run
  for (let i = 0; i < ys.length - 1; i += 3) {
    const values = ys.slice(i, i + 4)
    const [a, first, mid, b] = values
    const noise = 8 * Number.EPSILON * Math.max(...values.map(Math.abs))
    const error = Math.max(Math.abs(first - a - (b - a) / Math.PI), Math.abs(mid - a - (b - a) / 2))
    if (!values.every(finite) || error > Math.max(noise, span * 0.012)) {
      run = null
      for (let j = i; j < i + 3; j++) if (finite(ys[j])) dots.push(j)
    } else {
      if (!run) {
        run = [i]
        runs.push(run)
      }
      run.push(i + 3)
    }
  }
  if (!run && finite(ys.at(-1))) dots.push(ys.length - 1)
  return { runs, dots }
}

// Pixel thresholds describe this viewport, never the underlying functions.
// Work on the common, unsplit x grid and ignore missing or off-screen samples.
export function crowding(xs, lines, x, y, width, height) {
  const dx = (x[1] - x[0]) / width,
    dy = (y[1] - y[0]) / height
  if (!(dx > 0 && dy > 0 && finite(dx) && finite(dy))) return
  const visible = (i, v) => finite(v) && v >= y[0] && v <= y[1] && xs[i] >= x[0] && xs[i] <= x[1]
  let best,
    length = 0
  for (const [k, a] of lines.entries()) {
    let cluster = []
    let turns = [],
      dir = 0
    for (let i = 1; i < xs.length; i++) {
      if (!visible(i, a.data[i]) || !visible(i - 1, a.data[i - 1])) {
        turns = []
        dir = 0
        continue
      }
      const next = Math.sign(a.data[i] - a.data[i - 1])
      if (next && dir && next !== dir) {
        const j = turns.at(-1)
        if (
          j !== undefined &&
          (xs[i - 1] - xs[j] > 8 * dx || Math.abs(a.data[j] - a.data[i - 1]) < 2 * dy)
        )
          turns = []
        turns.push(i - 1)
        if (turns.length >= 5 && turns.length > cluster.length) cluster = turns
      }
      if (next) dir = next
    }
    if (cluster.length) {
      // Prefer an actual missing sample adjacent to the densest run. Its
      // location is an observation, not a conclusion about a singularity.
      const l = xs[cluster[0]],
        r = xs[cluster.at(-1)]
      const radius = Math.max(16 * dx, r - l)
      const middle = l + (r - l) / 2
      let anchor = middle,
        near = radius
      for (const [i, v] of a.data.entries()) {
        if (finite(v) || xs[i] < x[0] || xs[i] > x[1]) continue
        const distance = Math.abs(xs[i] - middle)
        if (distance < near) {
          anchor = xs[i]
          near = distance
        }
      }
      return {
        label: local('起伏密集', 'Dense oscillations'),
        focus: 'oscillation',
        anchor,
        x: [Math.max(x[0], anchor - radius), Math.min(x[1], anchor + radius)],
      }
    }
    for (const b of lines.slice(k + 1)) {
      let first = -1,
        largest = 0
      for (let i = 0; i < xs.length; i++) {
        const gap = Math.abs(a.data[i] - b.data[i])
        if (!visible(i, a.data[i]) || !visible(i, b.data[i]) || gap > dy * 2.5) {
          first = -1
          largest = 0
          continue
        }
        if (first === -1) first = i
        largest = Math.max(largest, gap)
        const span = xs[i] - xs[first]
        if (i - first >= 5 && span >= 12 * dx && span > length) {
          length = span
          best = {
            label: largest
              ? local('曲线间距很小', 'Nearby curves')
              : local('取样位置重叠', 'Overlapping samples'),
            pair: [a.index, b.index],
            x: [xs[first], xs[i]],
          }
        }
      }
    }
  }
  return best
}

export function differenceLine(lines, pair) {
  const [a, b] = (pair === true ? [0, 1] : pair).map((i) => lines.find((l) => l.index === i))
  if (!a || !b) return
  const data = a.data.map((v, i) => {
    const w = b.data[i]
    return finite(v) && finite(w) && finite(v - w) ? v - w : null
  })
  return { name: '(' + a.name + ') − (' + b.name + ')', color: 'var(--accent)', data }
}

// Use measured extrema in continuous runs, leaving breaks at unresolved
// jumps and poles. The dashed polylines are not guaranteed analytic bounds.
export function envelopes(data, runs) {
  const parts = []
  for (const run of runs) {
    const hi = [],
      lo = []
    let direction = 0
    for (let i = 1; i < run.length; i++) {
      const j = run[i - 1],
        next = Math.sign(data[run[i]] - data[j])
      if (next && direction && next !== direction) (direction > 0 ? hi : lo).push(j)
      if (next) direction = next
    }
    if (hi.length >= 2 && lo.length >= 2) parts.push(hi, lo)
  }
  return parts
}
