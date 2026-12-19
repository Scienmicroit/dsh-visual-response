// The same bounded data model is used in the host, inline fences and offline player.
export const everydayKinds = ['plan', 'decision', 'budget']
const list = (a, max, min = 1) => Array.isArray(a) && a.length >= min && a.length <= max
const text = (s, max = 50) => typeof s === 'string' && s.trim().length > 0 && s.length <= max
const fields = (o, keys) => o && typeof o === 'object' && Object.keys(o).every((k) => keys.includes(k))
const labels = (a) => a.every((x) => text(x)) && new Set(a.map((x) => x.trim())).size === a.length
const vector = (a, n, ok) => Array.isArray(a) && a.length === n && a.every(ok)
const weight = (n) => Number.isInteger(n) && n >= 0 && n <= 100
export const amount = (n) => Number.isFinite(n) && n >= 0 && n <= 1e8 && Math.round(n * 100) / 100 === n
export function validPlan(p) {
  return (
    list(p.stages, 12) &&
    p.stages.every(
      (s) =>
        fields(s, ['name', 'tasks']) &&
        text(s.name) &&
        list(s.tasks, 60) &&
        s.tasks.every((t) => text(t, 140)),
    ) &&
    p.stages.reduce((n, s) => n + s.tasks.length, 0) <= 60
  )
}
export function checkEveryday(p, only, check) {
  if (p.kind === 'plan') {
    only('stages')
    check(validPlan(p), 'Use 1–12 named stages with up to 60 short tasks in total')
  } else if (p.kind === 'decision') {
    only('criteria', 'weights', 'options')
    check(list(p.criteria, 8) && labels(p.criteria), 'Use 1–8 unique criteria')
    const n = p.criteria.length
    check(
      p.weights === undefined || vector(p.weights, n, weight),
      'Use one integer weight (0–100) per criterion',
    )
    check(
      list(p.options, 8, 2) &&
        p.options.every(
          (o) => fields(o, ['name', 'scores']) && vector(o.scores, n, (x) => amount(x) && x <= 10),
        ) &&
        labels(p.options.map((o) => o.name)),
      'Use 2–8 uniquely named options with a score of 0–10 per criterion',
    )
  } else {
    only('income', 'items', 'unit')
    check(
      amount(p.income) &&
        list(p.items, 20) &&
        p.items.every((a) => list(a, 2, 2) && amount(a[1])) &&
        labels(p.items.map((x) => x[0])) &&
        (p.unit === undefined || text(p.unit, 12)),
      'Use income and 1–20 unique [name, amount] pairs; 0–100000000 with up to two decimals',
    )
  }
}

// Only numeric and boolean vectors enter chat progress. Do not copy labels or
// model-provided objects from restored values into the UI.
export function everydayState(p, saved) {
  if (p.kind === 'plan') {
    const n = p.stages.reduce((n, s) => n + s.tasks.length, 0)
    return {
      done: vector(saved.done, n, (x) => typeof x === 'boolean')
        ? saved.done.slice()
        : Array(n).fill(false),
    }
  }
  if (p.kind === 'decision') {
    const n = p.criteria.length
    return {
      weights: vector(saved.weights, n, weight)
        ? saved.weights.slice()
        : (p.weights?.slice() ?? Array(n).fill(50)),
    }
  }
  return {
    amounts: vector(saved.amounts, p.items.length + 1, amount)
      ? saved.amounts.slice()
      : [p.income, ...p.items.map((x) => x[1])],
  }
}
const hundredths = (n) => Math.round(n * 100)
export function budgetBalance([income, ...costs]) {
  const total = costs.reduce((sum, x) => sum + hundredths(x), 0)
  return { spent: total / 100, left: (hundredths(income) - total) / 100 }
}
export function weightedScores(options, weights) {
  const sum = weights.reduce((n, x) => n + x, 0)
  if (!sum) return null
  const values = options.map((o) => o.scores.reduce((n, x, i) => n + hundredths(x) * weights[i], 0))
  const best = Math.max(...values)
  return values.map((n) => ({ score: n / (sum * 100), best: n === best }))
}
