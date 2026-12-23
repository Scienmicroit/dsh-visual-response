// Project a pair of hills onto a ruled plane. Draw the far strips first so the nearer folds hide them.
export function landscape() {
  const samples = 70
  const point = (u, v) => {
    const peak = (x, y, w, h) => Math.exp(-(((u - x) / w) ** 2 + ((v - y) / h) ** 2))
    const height =
      201 * peak(0.39, 0.01, 0.45, 0.43) +
      105 * peak(-0.5, -0.42, 0.38, 0.45) +
      68 * peak(-0.24, 0.52, 0.52, 0.42) +
      12 * Math.cos(4 * u - 2 * v)
    const x = 344 + u * 173 + v * 142
    const y = 296 - u * 59 + v * 72 - height
    return x.toFixed(1) + ',' + y.toFixed(1)
  }
  const apex = point(0.39, 0)
  const front = point(-0.24, 0.52)
  const strips = []
  let previous
  for (let i = 0; i <= samples; i++) {
    const row = Array.from({ length: samples + 1 }, (_, j) =>
      point((2 * j) / samples - 1, (2 * i) / samples - 1),
    )
    if (previous) {
      const cross = row.map((p, j) => 'M' + previous[j] + 'L' + p).join('')
      strips.push(`<path d="M${previous.reverse().join(' ')} L${row.join(' ')}Z" fill="url(#ink)"/>
        <path d="${cross}" stroke-width=".55"/><path d="M${row.join(' ')}" stroke-width="1"/>`)
    }
    previous = row
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 700 465" fill="none">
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
      <path d="M15 286L363 167L685 330M363 167V21M12 298L315 452L679 328" stroke-dasharray="3 5"/>
      <path d="M113 83h14m-7-7v14m458 23h14m-7-7v14m-78 302h14m-7-7v14M63 189h8m-4-4v8"/>
    </g>
    <g stroke="#155b51" stroke-linejoin="round">${strips.join('')}</g>
    <g stroke="#274f49" stroke-width="1" stroke-dasharray="3 4">
      <path d="M${apex}V36H498M${front}V413H207"/>
    </g>
    <g fill="#de5427" stroke="#fffaf0" stroke-width="2.5">
      <circle transform="translate(${apex})" r="6"/><circle transform="translate(${front})" r="6"/>
    </g>
    <g fill="#214c45" font-family="Georgia,serif" font-size="21" font-style="italic">
      <text x="508" y="42">z = f (x, y)</text><text x="137" y="420">P (x, y)</text>
    </g>
  </svg>`
}
