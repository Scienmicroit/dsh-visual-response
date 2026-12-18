import { local } from './locale/language.js'
// Points use named longitude and latitude fields to avoid ambiguous tuples.
const object = (v) => typeof v === 'object' && v !== null && !Array.isArray(v)
const keys = (v, allowed) => Object.keys(v).every((k) => allowed.includes(k))
const text = (s, n) => typeof s === 'string' && s.trim() && s.length <= n
const coord = (x, max) => Number.isFinite(x) && Math.abs(x) <= max
export function geography(item) {
  if (
    !object(item) ||
    item.kind !== 'map' ||
    !keys(item, ['kind', 'title', 'points', 'route']) ||
    (item.title !== undefined && !text(item.title, 160)) ||
    (item.route !== undefined && typeof item.route !== 'boolean') ||
    !Array.isArray(item.points) ||
    !item.points.length ||
    item.points.length > 24
  )
    throw Error(
      local('地图需要 1–24 个带名称和经纬度的地点', 'Provide 1–24 named locations with coordinates'),
    )
  const points = [],
    issues = []
  item.points.forEach((p, index) => {
    if (
      object(p) &&
      keys(p, ['name', 'lat', 'lon', 'note']) &&
      text(p.name, 100) &&
      coord(p.lat, 90) &&
      coord(p.lon, 180) &&
      (p.note === undefined || text(p.note, 320))
    )
      points.push({ ...p, index })
    else
      issues.push(
        local('第 ', 'Location ') +
          (index + 1) +
          local(' 个地点的名称、坐标或说明无效', ' has an invalid name, coordinates or description'),
      )
  })
  if (!points.length)
    throw Error(
      local(
        '请检查地点名称、经度 lon 和纬度 lat',
        'Check location name, longitude (lon) and latitude (lat)',
      ),
    )
  return { points, issues }
}

// Cut at the largest empty interval on the longitude circle. Across the
// date line, e.g. +179° and -179°, the points are only two degrees apart.
export function projection(points, w, h) {
  const xs = points.map((p) => p.lon).sort((a, b) => a - b)
  let start = xs[0],
    gap = xs[0] + 360 - xs.at(-1)
  for (let i = 1; i < xs.length; i++) {
    if (xs[i] - xs[i - 1] > gap) {
      start = xs[i]
      gap = xs[i] - xs[i - 1]
    }
  }
  const mid = start + (360 - gap) / 2
  const ys = points.map((p) => p.lat)
  const minY = Math.min(...ys),
    maxY = Math.max(...ys)
  const scale = Math.min((w - 68) / Math.max(10, 360 - gap), (h - 68) / Math.max(6, maxY - minY))
  const centerY = (minY + maxY) / 2
  const x = (lon) => w / 2 + (lon - mid) * scale
  const y = (lat) => h / 2 + (centerY - lat) * scale
  return { x, y, scale, project: ({ lon, lat }) => [x(lon < start ? lon + 360 : lon), y(lat)] }
}
// Keep the exact location as a dot, and move only its numbered badge.
export function placeBadges(xy, w, h) {
  const used = []
  for (const [x, y] of xy) {
    let point
    for (let r = 0; r <= Math.hypot(w, h) && !point; r += 24) {
      const n = r ? Math.floor(r / 4) : 1
      for (let i = 0; i < n; i++) {
        const angle = (i * 2 * Math.PI) / n
        const u = x + Math.cos(angle) * r,
          v = y + Math.sin(angle) * r
        if (
          u >= 14 &&
          v >= 14 &&
          u <= w - 14 &&
          v <= h - 14 &&
          used.every(([a, b]) => Math.hypot(u - a, v - b) >= 23)
        ) {
          point = [u, v]
          break
        }
      }
    }
    used.push(point || [x, y])
  }
  return used
}

// The map seam is selected from all points. A particular leg can cross
// that seam even when the other legs don't. Continue at the opposite edge.
export function routeLegs([a, b], [u, v], scale) {
  if (Math.abs(u - a) <= 180 * scale) return [[a, b, u, v]]
  const offset = 360 * scale * Math.sign(u - a)
  return [
    [a, b, u - offset, v],
    [a + offset, b, u, v],
  ]
}
