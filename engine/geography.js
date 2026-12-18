import { local } from '../locale/language.js'
import land from './land.json'
import { geography, projection, placeBadges, routeLegs } from '../geography.js'
import { box, el, svg } from './view.js'
import css from './geography.css'
document.head.appendChild(document.createElement('style')).textContent = css

// Natural Earth 1:110m land, public domain. Coordinates in degrees.
const coastline = land.map((ring) => 'M' + ring.map((p) => p.join(',')).join('L') + 'Z').join('')
const round = (x) => Math.round(x * 100) / 100
const degrees = (v, positive, negative) =>
  Math.abs(v) + '°' + (v === 0 ? '' : v > 0 ? positive : negative)
export function mapView(ctx, item, index) {
  const { points, issues } = geography(item)
  const fixed = ctx.spec.static,
    key = 'map' + index
  const view = box('locations'),
    list = box('place-list')
  const restore = ctx.state[key] ?? ctx.restored?.[key]
  let active = fixed
    ? -1
    : Math.max(
        0,
        points.findIndex((p) => p.index === restore),
      )
  const picture = svg('svg', {
    class: 'land-map',
    role: 'img',
    'aria-label': item.title || local('地点分布', 'Locations'),
  })
  function sync() {
    for (const [i, entry] of Array.from(list.children).entries()) {
      if (!fixed) entry.setAttribute('aria-pressed', i === active)
    }
    picture.querySelectorAll('.badge').forEach((g, i) => g.classList.toggle('current', i === active))
    if (!fixed) ctx.state[key] = points[active].index
  }
  function select(i) {
    active = i
    sync()
    ctx.changed()
  }
  function paint(width) {
    const w = Math.max(270, Math.round(width)),
      h = Math.round(Math.min(370, Math.max(224, w * 0.53)))
    picture.setAttribute('viewBox', '0 0 ' + w + ' ' + h)
    picture.replaceChildren()
    const { project, x, y, scale } = projection(points, w, h)
    const step = [1, 2, 5, 10, 15, 30, 60, 90].find((n) => n * scale > 48) || 90
    for (let i = -180; i <= 540; i += step) {
      if (x(i) > 0 && x(i) < w)
        picture.append(svg('path', { d: 'M' + x(i) + ' 0v' + h, class: 'graticule' }))
    }
    for (let i = -90; i <= 90; i += step)
      if (y(i) > 0 && y(i) < h)
        picture.append(svg('path', { d: 'M0 ' + y(i) + 'h' + w, class: 'graticule' }))
    for (const base of [-360, 0, 360, 720]) {
      if (x(base + 180) < 0 || x(base - 180) > w) continue
      picture.append(
        svg('path', {
          d: coastline,
          'fill-rule': 'evenodd',
          class: 'landmass',
          transform: 'translate(' + x(base) + ' ' + y(0) + ') scale(' + scale + ' ' + -scale + ')',
          'vector-effect': 'non-scaling-stroke',
        }),
      )
    }
    const xy = points.map(project)
    const badges = placeBadges(xy, w, h)
    xy.forEach(([u, v], i) => {
      // Never silently join over a rejected waypoint.
      if (item.route && i && points[i].index === points[i - 1].index + 1) {
        const line = routeLegs(xy[i - 1], xy[i], scale)
          .map(([x1, y1, x2, y2]) => 'M' + x1 + ' ' + y1 + 'L' + x2 + ' ' + y2)
          .join('')
        picture.append(svg('path', { d: line, class: 'route' }))
      }
      const [a, b] = badges[i]
      if (a !== u || b !== v)
        picture.append(
          svg('line', { x1: a, y1: b, x2: u, y2: v, class: 'pointer' }),
          svg('circle', { cx: u, cy: v, r: 3, fill: 'var(--accent)' }),
        )
    })
    badges.forEach(([u, v], i) => {
      const badge = svg('g', {
        class: 'badge',
        transform: 'translate(' + round(u) + ' ' + round(v) + ')',
      })
      badge.append(
        svg('title', {}, points[i].name),
        svg('circle', { r: 10.5 }),
        svg('text', { 'text-anchor': 'middle', y: 4 }, points[i].index + 1),
      )
      if (!fixed) badge.onclick = () => select(i)
      picture.append(badge)
    })
    sync()
  }
  points.forEach((p, i) => {
    const entry = el(
      fixed ? 'div' : 'button',
      'place',
      el('span', 'place-num', p.index + 1),
      box(
        'place-info',
        el('strong', '', p.name),
        el('small', '', degrees(p.lat, 'N', 'S') + local('　', ' ') + degrees(p.lon, 'E', 'W')),
      ),
    )
    if (p.note) entry.lastChild.append(el('span', '', p.note))
    if (!fixed) entry.onclick = () => select(i)
    list.append(entry)
  })
  const detail = box(
    'map-caption',
    el(
      'span',
      '',
      item.route
        ? local('虚线按地点顺序连接，仅作示意', 'Dashed lines show the order of places only')
        : local('离线地理示意', 'Offline map'),
    ),
    el('span', '', local('陆地轮廓 · Natural Earth', 'Land outlines · Natural Earth')),
  )
  view.append(picture, detail, list)
  if (issues.length) view.append(box('item-error', issues.join(local('。', '. '))))
  let width = Math.max(270, ctx.root.clientWidth - 24)
  paint(width)
  new ResizeObserver(([entry]) => {
    const next = Math.round(entry.contentRect.width)
    if (next && width !== next) {
      width = next
      paint(next)
    }
  }).observe(view)
  return view
}
