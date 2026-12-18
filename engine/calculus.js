// Inspect values or one-sided difference quotients. A decimal grid alone
// can sample the same phase of an oscillation at every distance. Keep the
// extra phases deterministic so exports and interactive replays agree.
function probe(f, a, quotient, center) {
  const uncertain = (reason) => ({ value: NaN, reason })
  if (quotient && !Number.isFinite(center)) return uncertain('center')
  const bands = [],
    roundoff = []
  for (const radius of [1e-3, 1e-4, 1e-5, 1e-6, 1e-7]) {
    const band = []
    let noise = 0
    for (const factor of [1, 2 / 3, Math.SQRT2 - 1, 1 / Math.PI]) {
      for (const sign of [-1, 1]) {
        const x = a + sign * radius * factor
        const dx = x - a
        if (!dx || !Number.isFinite(dx)) return uncertain('precision')
        const y = f(x)
        if (!Number.isFinite(y)) return uncertain('domain')
        const v = quotient ? (y - center) / dx : y
        if (!Number.isFinite(v)) return uncertain('precision')
        // Subtracting nearly equal large numbers can erase a slope entirely.
        const scale = quotient ? Math.max(Math.abs(y), Math.abs(center)) / Math.abs(dx) : Math.abs(y)
        noise = Math.max(noise, 4 * Number.EPSILON * scale)
        band.push({ dx, v })
      }
    }
    bands.push(band)
    roundoff.push(noise)
  }

  // Compare one-sided intercepts as well as the raw values. Removing a
  // linear trend exposes a small persistent jump hidden behind that trend.
  const raw = bands.map((band) => band.map(({ v }) => v))
  const projected = raw.slice(1).map((row, i) => row.map((v, j) => v + (v - raw[i][j]) / 9))
  const mean = ([l, r]) => l / 2 + r / 2
  const fine = mean(projected.at(-1))
  const candidate = fine + (fine - mean(projected.at(-2))) / 99
  const value = Math.abs(candidate) <= 4 * Number.EPSILON * Math.abs(fine) ? 0 : candidate
  const tolerance = 1e-5 * Math.max(1, Math.abs(value))
  const noise = roundoff.at(-1)
  if (!Number.isFinite(candidate) || noise > tolerance) return uncertain('precision')
  // A small gap alone is insufficient (e.g. 1e-8 * abs(x) at zero).
  // Require contraction across multiple scales or agreement to roundoff.
  const error = (row) => Math.max(...row.map((v) => Math.abs(v - value)))
  const contracts = (rows, floors) => {
    // Compare overlapping pairs of bands. A staircase can be constant
    // within every band but alternate or drift from one decade to the next.
    const spreads = rows.slice(1).map((row, i) => {
      const pair = [...rows[i], ...row]
      return Math.max(...pair) - Math.min(...pair)
    })
    return spreads
      .slice(1)
      .every((s, i) => s <= Math.max(floors[i + 1], floors[i + 2]) || s < spreads[i] / 2)
  }
  // Extrapolation amplifies cancellation in expressions such as (exp(x)-1)/x.
  // Only relax this secondary check after the raw spread has contracted.
  const floors = roundoff
    .slice(1)
    .map((n) => Math.max(n * 2, 8 * Math.sqrt(Number.EPSILON) * Math.abs(value)))
  if (contracts(raw, roundoff) && contracts(projected, floors) && error(raw.at(-1)) <= tolerance) {
    if (quotient && value && noise > Math.abs(value) / 100) return uncertain('precision')
    return { value, reason: 'stable' }
  }

  const tail = bands.slice(-2).flat()
  const left = tail.filter(({ dx }) => dx < 0).map(({ v }) => v)
  const right = tail.filter(({ dx }) => dx > 0).map(({ v }) => v)
  const separated = Math.max(...left) < Math.min(...right) || Math.max(...right) < Math.min(...left)
  const evidence = bands.flat().sort((a, b) => a.v - b.v)
  return {
    ...uncertain(separated ? 'sides' : 'unstable'),
    witnesses: [evidence[0], evidence.at(-1)],
  }
}

export function derivative(f, x, h) {
  const y = f(x),
    other = f(x + h)
  const secant = x + h === x ? NaN : (other - y) / h
  const { value: slope, reason } = probe(f, x, true, y)
  return { y, other, secant, slope, reason }
}
export function integral(f, a, b, n) {
  const width = (b - a) / n
  const bars = Array.from({ length: n }, (_, i) => ({ x: a + i * width, y: f(a + (i + 0.5) * width) }))
  const sum = bars.reduce((total, bar) => total + bar.y * width, 0)
  // Check samples including ends and interior points, and compare nested
  // partitions. This is a visualization of finite sums, not a proof.
  let ref = 0,
    coarse = 0,
    invalid = false
  for (let i = 0; i <= 1024; i++) {
    const y = f(a + ((b - a) * i) / 1024)
    if (!Number.isFinite(y)) invalid = true
    if (i % 2) ref += (y * (b - a)) / 512
    if (i % 4 === 2) coarse += (y * (b - a)) / 256
  }
  const stable =
    !invalid && Number.isFinite(ref) && Math.abs(ref - coarse) <= 1e-4 * Math.max(1, Math.abs(ref))
  return { bars, width, sum, ref: stable ? ref : NaN }
}
export function approach(f, a, k) {
  const h = 10 ** -k
  const center = f(a)
  return { h, left: f(a - h), right: f(a + h), center, estimate: probe(f, a, false, center) }
}

// A finite point has its own solid marker, independent of the nearby trend.
export function holeEstimate(f, a) {
  const center = f(a)
  return Number.isFinite(center) ? NaN : probe(f, a, false, center).value
}

// Even equal endpoints can straddle a pole. Inspect the chord at its
// midpoint and two off-grid fractions. Steep lines have almost no error.
// Refine nonlinear spans twice at most (3 * (1 + 4 + 16) probes).
export function crossesJump(f, start, end, span = Infinity) {
  if (![start[1], end[1]].every(Number.isFinite)) return true
  const fractions = [1 / Math.PI, 0.5, 1 - 1 / Math.PI]
  function check(x, y, nextX, nextY, depth, initial) {
    const xs = [x, ...fractions.map((t) => x + (nextX - x) * t), nextX]
    const ys = [y, f(xs[1]), f(xs[2]), f(xs[3]), nextY]
    if (!ys.every(Number.isFinite)) return true
    const error = Math.max(...fractions.map((t, i) => Math.abs(ys[i + 1] - (y * (1 - t) + nextY * t))))
    const noise = 8 * Number.EPSILON * Math.max(...ys.map(Math.abs))
    if (error <= Math.max(noise, 0.12 * Math.abs(nextY - y))) return false
    // Avoid a visually significant false chord within one pixel. For smaller
    // features, check that the error shrinks with the interval.
    if (error > span / 20) return true
    if (depth === 2) return error >= initial / 3
    for (let i = 0; i < 4; i++)
      if (check(xs[i], ys[i], xs[i + 1], ys[i + 1], depth + 1, initial ?? error)) return true
    return false
  }
  return check(start[0], start[1], end[0], end[1], 0)
}

export function vectors({ ux, uy, vx, vy }) {
  const dot = ux * vx + uy * vy,
    sq = ux * ux + uy * uy
  // atan2 avoids the loss of precision of acos near parallel directions.
  const cross = ux * vy - uy * vx
  return {
    dot,
    sum: [ux + vx, uy + vy],
    angle: sq && (vx || vy) ? (Math.atan2(Math.abs(cross), dot) * 180) / Math.PI : NaN,
    projection: sq ? [(ux * dot) / sq, (uy * dot) / sq] : null,
  }
}
export function transform({ a, b, c, d, t, vx, vy }) {
  // Straight interpolation of the basis, including singular intermediate frames.
  const xx = 1 + t * (a - 1),
    xy = t * b,
    yx = t * c,
    yy = 1 + t * (d - 1)
  const apply = ([x, y]) => [xx * x + xy * y, yx * x + yy * y]
  return {
    apply,
    det: xx * yy - xy * yx,
    result: apply([vx, vy]),
    target: [a * vx + b * vy, c * vx + d * vy],
  }
}
