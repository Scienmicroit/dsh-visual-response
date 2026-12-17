export function quoteLabels(source) {
  if (!/^\s*(?:graph|flowchart)\s/.test(source)) return source
  return source.replace(/(\b\w+)\[([^"\[\]\n()<>|]+\([^"\[\]\n()<>|]*\)[^"\[\]\n()<>|]*)\]/g, '$1["$2"]')
}
