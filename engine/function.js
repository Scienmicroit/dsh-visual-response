import { plot } from './plot.js'
import { functionRange } from './range.js'
import { evaluate, variables } from './vm.js'
export { png } from './plot.js'
export async function render(ctx) {
  const p = JSON.parse(ctx.spec.content)
  const [lo, hi] = p.x || [-10, 10]
  const expr = p.curves.map((c) => '(' + c.expr + ')').join(',')
  const result = JSON.parse(
    await evaluate(
      variables(ctx.state) +
        'JSON.stringify(Array.from({length:501},(_,i)=>{const x=' +
        lo +
        '+i*' +
        (hi - lo) / 500 +
        ';return [' +
        expr +
        '].map(y=>Number.isFinite(y)?y:null)}))',
    ),
  )
  const series = p.curves.map((c, j) => ({
    name: c.name,
    data: result.map((row, i) => [
      lo + (i * (hi - lo)) / 500,
      Number.isFinite(row[j]) && Math.abs(row[j]) <= Number.MAX_VALUE / 4 ? row[j] : null,
    ]),
  }))
  if (!series.some((l) => l.data.some((d) => d[1] !== null))) throw Error('当前区间没有有效函数值。')
  plot(ctx, { kind: 'line', series, x: [lo, hi], y: functionRange(series, p.y) })
}
