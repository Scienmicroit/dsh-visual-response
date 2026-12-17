// Stable semantic accents for both themes. Use the same order in every engine.
export const colorsFor = (dark) =>
  dark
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
export function namedColors(spec, dark, bindings) {
  const colors = colorsFor(dark)
  const entries = spec.palette?.map((name, index) => [name, index]) ?? bindings ?? []
  const map = new Map(entries.map(([name, i]) => [name, colors[i]]))
  return (key) => map.get(key)
}
