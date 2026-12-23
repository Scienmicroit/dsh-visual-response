// Keep the heights fixed. Only the camera's azimuth and elevation change on hover.
const samples = 70
function height(u, v) {
  const peak = (x, y, w, h) => Math.exp(-(((u - x) / w) ** 2 + ((v - y) / h) ** 2))
  return (
    201 * peak(0.39, 0.01, 0.45, 0.43) +
    105 * peak(-0.5, -0.42, 0.38, 0.45) +
    68 * peak(-0.24, 0.52, 0.52, 0.42) +
    12 * Math.cos(4 * u - 2 * v)
  )
}

function mesh() {
  const axis = Array.from({ length: samples + 1 }, (_, i) => (2 * i) / samples - 1)
  return axis.map((v) => axis.map((u) => [u, v, height(u, v)]))
}

function project(yaw, pitch) {
  const a = Math.cos(yaw),
    b = Math.sin(yaw)
  const elevation = Math.asin(Math.hypot(59, 72) / Math.hypot(173, 142))
  const depth = Math.sin(elevation + pitch)
  const scale = Math.cos(elevation + pitch) / Math.cos(elevation)
  const du = 59 / Math.sin(elevation),
    dv = 72 / Math.sin(elevation)
  return (u, v, z = 0) => {
    const x = 173 * u + 142 * v,
      d = dv * v - du * u
    return (
      (344 + a * x - b * d).toFixed(1) + ',' + (296 + (b * x + a * d) * depth - z * scale).toFixed(1)
    )
  }
}

function draw(rows, yaw, pitch, strip) {
  const point = project(yaw, pitch)
  let previous
  for (const row of rows) {
    const line = row.map(([u, v, z]) => point(u, v, z))
    if (previous) {
      const cross = line.map((p, j) => 'M' + previous[j] + 'L' + p).join('')
      strip(
        'M' + previous.reverse().join(' ') + ' L' + line.join(' ') + 'Z',
        cross,
        'M' + line.join(' '),
      )
    }
    previous = line
  }
  const apex = point(0.39, 0, height(0.39, 0)),
    front = point(-0.24, 0.52, height(-0.24, 0.52))
  const base = `M${point(-1.05, -1.05)}L${point(1.05, -1.05)}L${point(1.05, 1.05)}L${point(-1.05, 1.05)}ZM${point(1.05, -1.05)}V21`
  return { base, apex, front, guides: `M${apex}V36H498M${front}V421H207` }
}

export function landscape() {
  const strips = []
  const { base, apex, front, guides } = draw(mesh(), 0, 0, (fill, cross, line) => {
    strips.push(
      `<path d="${fill}" fill="url(#ink)"/><path d="${cross}" stroke-width=".55"/><path d="${line}"/>`,
    )
  })
  return `<svg class="landscape" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 700 465" fill="none">
    <defs>
      <linearGradient id="ink" gradientUnits="userSpaceOnUse" x1="126" y1="205" x2="521" y2="363">
        <stop stop-color="#f7f6ea"/><stop offset=".4" stop-color="#c0dfce"/>
        <stop offset=".66" stop-color="#f4f3e6"/><stop offset="1" stop-color="#8dc5b3"/>
      </linearGradient>
      <linearGradient id="sun" x1="0" y1="0" x2="0" y2="1">
        <stop stop-color="#ef7544"/><stop offset="1" stop-color="#ffcd92"/>
      </linearGradient>
      <pattern id="dots" width="16" height="16" patternUnits="userSpaceOnUse">
        <circle cx="1" cy="1" r=".85" fill="#165d50" opacity=".27"/>
      </pattern>
      <radialGradient id="edge"><stop offset=".52" stop-color="white"/><stop offset="1" stop-color="black"/></radialGradient>
      <mask id="fade"><ellipse cx="350" cy="220" rx="370" ry="215" fill="url(#edge)"/></mask>
    </defs>
    <rect width="700" height="465" fill="url(#dots)" mask="url(#fade)"/>
    <circle cx="232" cy="157" r="94" fill="url(#sun)"/>
    <g stroke="#2c655c" stroke-width=".85" opacity=".7">
      <path class="plane" d="${base}" stroke-dasharray="3 5"/>
      <path d="M113 83h14m-7-7v14m458 23h14m-7-7v14m-78 302h14m-7-7v14M63 189h8m-4-4v8"/>
    </g>
    <g class="mesh" stroke="#155b51" stroke-linejoin="round">${strips.join('')}</g>
    <g stroke="#274f49" stroke-width="1" stroke-dasharray="3 4">
      <path class="guides" d="${guides}"/>
    </g>
    <g class="markers" fill="#de5427" stroke="#fffaf0" stroke-width="2.5">
      <circle transform="translate(${apex})" r="6"/><circle transform="translate(${front})" r="6"/>
    </g>
    <g fill="#214c45" font-family="Georgia,serif" font-size="21" font-style="italic">
      <text x="508" y="42">z = f (x, y)</text><text x="137" y="428">P (x, y)</text>
    </g>
  </svg>`
}

export function rotateLandscape(svg) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const paths = svg.querySelector('.mesh').children
  const markers = svg.querySelector('.markers').children
  let rows, request, last, end
  let x = 0,
    y = 0,
    toX = 0,
    toY = 0

  function tick(now) {
    // Advance from the last painted frame, even when the pointer retargets on every frame.
    const t = now >= end ? 1 : Math.max(0, (now - last) / (end - last))
    last = now
    const ease = 1 - (1 - t) ** 3
    x = t === 1 ? toX : x + (toX - x) * ease
    y = t === 1 ? toY : y + (toY - y) * ease
    let i = 0
    const { base, apex, front, guides } = draw(rows, x, y, (fill, cross, line) => {
      paths[i++].setAttribute('d', fill)
      paths[i++].setAttribute('d', cross)
      paths[i++].setAttribute('d', line)
    })
    svg.querySelector('.plane').setAttribute('d', base)
    svg.querySelector('.guides').setAttribute('d', guides)
    markers[0].setAttribute('transform', 'translate(' + apex + ')')
    markers[1].setAttribute('transform', 'translate(' + front + ')')
    request = t < 1 ? requestAnimationFrame(tick) : null
  }

  function move(a, b, ms) {
    if (a === toX && b === toY) return
    rows ??= mesh()
    toX = a
    toY = b
    const now = performance.now()
    end = now + ms
    if (request == null) {
      last = now
      request = requestAnimationFrame(tick)
    }
  }

  function reset() {
    move(0, 0, 300)
    if (reduced.matches && request != null) {
      cancelAnimationFrame(request)
      tick(end)
    }
  }

  svg.addEventListener('pointermove', (e) => {
    if (reduced.matches || e.pointerType !== 'mouse') return
    const r = svg.getBoundingClientRect()
    move(
      ((e.clientX - r.left) / r.width - 0.5) * 0.24,
      ((e.clientY - r.top) / r.height - 0.5) * 0.12,
      160,
    )
  })
  svg.addEventListener('pointerleave', reset)
  svg.addEventListener('pointercancel', reset)
  window.addEventListener('blur', reset)
  reduced.addEventListener('change', reset)
}
