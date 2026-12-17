import { plot } from './plot.js'
import { chartRanges } from './range.js'
export { png } from './plot.js'
export function render(context) {
  const p = JSON.parse(context.spec.content)
  plot(context, { ...p, ...chartRanges(p) })
}
