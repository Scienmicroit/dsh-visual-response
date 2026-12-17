export function derivative(f, x, h) {
  const y = f(x),
    other = f(x + h)
  const secant = h === 0 ? NaN : (other - y) / h
  // Compare both one-sided slopes at successively smaller spacings. A
  // symmetric difference alone would invent a tangent at abs(x), x=0.
  const estimates = [1e-4, 1e-5, 1e-6].map((d) => [(y - f(x - d)) / d, (f(x + d) - y) / d])
  const [l, r] = estimates[2],
    m = (l + r) / 2
  const tolerance = 1e-4 * Math.max(1, Math.abs(m))
  const reliable =
    Number.isFinite(m) &&
    Math.abs(l - r) < tolerance &&
    Math.abs((estimates[1][0] + estimates[1][1]) / 2 - m) < tolerance
  return { y, other, secant, slope: reliable ? m : NaN }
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
  return { h, left: f(a - h), right: f(a + h), center: f(a) }
}
// A hollow dot suggests a removable discontinuity. Checking symmetry at
// one distance alone would draw a spurious hole for cos(1/x) or 1/x².
export function holeEstimate(f, a) {
  const values = [1e-4, 1e-5, 1e-6].flatMap((h) => [f(a - h), f(a + h)])
  if (!values.every(Number.isFinite)) return NaN
  const estimate = (values[4] + values[5]) / 2
  const tolerance = 1e-3 * Math.max(1, Math.abs(estimate))
  return Math.max(...values) - Math.min(...values) <= tolerance &&
    Math.abs(values[4] - values[5]) <= tolerance / 100
    ? estimate
    : NaN
}
export function crossesJump(f, [x, y], [nextX, nextY], span) {
  const change = Math.abs(y - nextY)
  if (change > span) return true
  if (change < span / 50) return false
  const mid = f((x + nextX) / 2)
  return !Number.isFinite(mid) || Math.abs(mid - (y + nextY) / 2) > change * 0.4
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
