import { svg } from './view.js'

// Sandboxed frames and offline HTML cannot reference the host's icon sprite.
// Keep control geometry independent of the system font, language and theme.
const paths = {
  left: 'M10.5 3.5 6 8l4.5 4.5',
  right: 'M5.5 3.5 10 8l-4.5 4.5',
  check: 'm2.75 8.25 3.5 3.5 7-7.5',
  cross: 'M4 4l8 8M12 4l-8 8',
  sort: 'm5 6 3-3 3 3M5 10l3 3 3-3',
  down: 'M8 2.5v11M3.5 9 8 13.5 12.5 9',
  forward: 'M2 8h12M9.5 3.5 14 8l-4.5 4.5',
}

export function controlIcon(name, size = 14) {
  const icon = svg('svg', {
    class: 'vr-glyph',
    'data-glyph': name,
    'aria-hidden': 'true',
    width: size,
    height: size,
    viewBox: '0 0 16 16',
    fill: 'none',
    stroke: 'currentColor',
    'stroke-width': 1.6,
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
  })
  icon.append(
    name === 'dot'
      ? svg('circle', { cx: 8, cy: 8, r: 2.5, fill: 'currentColor', stroke: 'none' })
      : svg('path', { d: paths[name] }),
  )
  return icon
}
