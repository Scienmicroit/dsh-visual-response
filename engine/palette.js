// Stable semantic accents for both themes. Use the same order in every engine.
const palettes = {
  academic: [
    ['#244c72', '#973e29', '#277064', '#724c82', '#916816', '#485569'],
    ['#a5ccef', '#f7a08b', '#84cdbf', '#cfafe3', '#dec47a', '#c7cedd'],
  ],
  textbook: [
    ['#2759a3', '#a24d23', '#29814c', '#80539b', '#b13353', '#126d80'],
    ['#9bc6ff', '#f5ae79', '#86da9e', '#dbaff3', '#ff9eb7', '#76d9ea'],
  ],
  infographic: [
    ['#6d37c9', '#00857a', '#d34730', '#036ecc', '#ad286f', '#926300'],
    ['#c6a4ff', '#4be3cd', '#ff9478', '#76bcff', '#ff94cb', '#fbd068'],
  ],
}
export const colorsFor = (
  dark,
  appearance = globalThis.document?.documentElement?.dataset?.appearance,
) => {
  const colors = dark
    ? [
        '#65daca',
        '#8ab5fa',
        '#ffc387',
        '#e598b6',
        '#ad9afa',
        '#abd98b',
        '#68c7ed',
        '#ff9d94',
        '#bfb4a9',
        '#c1ce70',
        '#e4a2ed',
        '#a4d3ce',
      ]
    : [
        '#087e77',
        '#456dcc',
        '#cb7527',
        '#b33e66',
        '#8055bd',
        '#53802f',
        '#00769c',
        '#bc4436',
        '#795b48',
        '#80701b',
        '#a03b99',
        '#346c69',
      ]
  const selection = palettes[appearance]?.[Number(dark)]
  return selection ? [...selection, ...colors.slice(selection.length)] : colors
}
export function seriesMark(kind, i, count, math = false) {
  if (kind === 'bar' && count > 1 && i % 4 !== 0)
    return {
      decal: {
        symbol: 'rect',
        rotation: i % 4 === 1 ? -Math.PI / 4 : i % 4 === 2 ? Math.PI / 4 : 0,
        dashArrayY: [1, 5],
        color: 'rgba(255,255,255,0.48)',
      },
    }
  if (count < 2 || !['line', 'scatter', 'radar'].includes(kind)) return {}
  const symbol = ['circle', 'rect', 'triangle', 'diamond', 'roundRect', 'emptyCircle'][i % 6]
  // A broken mathematical curve indicates missing samples. Do not add artificial gaps.
  if (kind === 'scatter' || math) return { symbol }
  return { symbol, lineStyle: { type: ['solid', 'dashed', 'dotted', [10, 4, 2, 4]][i % 4] } }
}
export function namedColors(spec, dark, bindings) {
  const colors = colorsFor(dark)
  const entries = spec.palette?.map((name, index) => [name, index]) ?? bindings ?? []
  const map = new Map(entries.map(([name, i]) => [name, colors[i]]))
  return (key) => map.get(key)
}
