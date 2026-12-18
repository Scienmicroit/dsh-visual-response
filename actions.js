import { local } from './locale/language.js'
import { boardItems } from './board.js'
import { progress } from './timeline.js'
// The model selects an intent. Button wording, prompt and data boundaries
// belong to the host. There are no callbacks, URLs or model-defined commands.
export const intents = {
  get analyze() {
    return [
      local('继续分析', 'Analyze'),
      local(
        '请结合当前选项和可见数据继续分析，说明结论、依据与局限。',
        'Analyze the current choices and visible data. Explain your conclusions, evidence and limitations.',
      ),
    ]
  },
  get replan() {
    return [
      local('重新规划', 'Adjust plan'),
      local(
        '请保留已经完成的事项，根据现有进度和约束重新安排剩余计划。',
        'Keep completed items and update the remaining plan based on my progress and constraints.',
      ),
    ]
  },
  get compare() {
    return [
      local('比较方案', 'Compare'),
      local(
        '请比较图中各方案的取舍，指出哪些条件会改变选择。',
        'Compare the trade-offs and explain what would change the decision.',
      ),
    ]
  },
  get practice() {
    return [
      local('再练一题', 'More practice'),
      local(
        '请根据当前知识点换一个例子，出一道针对性的练习题。',
        'Give me a practice question on this concept using a new example.',
      ),
    ]
  },
}
export function checkActions(list) {
  if (
    !Array.isArray(list) ||
    list.length < 1 ||
    list.length > 3 ||
    new Set(list).size !== list.length ||
    !list.every((k) => typeof k === 'string' && Object.hasOwn(intents, k))
  )
    throw Error(
      local('请选择 1–3 项不同的内置追问操作', 'Choose 1–3 distinct built-in follow-up actions'),
    )
}
export function actionsFor(spec) {
  if (spec.actions) return spec.actions
  if (spec.static) return []
  if (spec.type === 'lesson') {
    const kind = JSON.parse(spec.content).kind
    if (kind === 'plan') return ['replan']
    if (kind === 'decision') return ['compare']
    if (kind === 'budget') return ['analyze']
    if (kind === 'quizSet') return ['practice']
  }
  if (spec.type === 'board') {
    const kinds = boardItems(JSON.parse(spec.content)).map((entry) => entry.item?.kind)
    return [
      ...(kinds.some((k) => k === 'gantt' || k === 'calendar') ? ['replan'] : []),
      ...(kinds.includes('compare') ? ['compare'] : []),
      ...(kinds.some((k) => k === 'map' || k === 'metric' || k === 'table') ? ['analyze'] : []),
    ]
  }
  return []
}
export function actionPrompt(action, { spec, id, version }, snapshot, summary) {
  if (!actionsFor(spec).includes(action) || !Object.hasOwn(intents, action))
    throw Error(local('无效追问操作', 'Invalid follow-up action'))
  const { state = {}, total, frame } = snapshot || {}
  const data = { action, title: spec.title, type: spec.type, version, id }
  if (Number.isInteger(total) && Number.isInteger(frame) && total > 0 && frame >= 0 && frame < total) {
    const label = spec.type === 'lesson' && progress(JSON.parse(spec.content).kind, frame, total)
    if (label) data.progress = label
    else data.step = frame + 1
  }
  const controls = spec.controls?.filter((c) => Number.isFinite(state[c.key]))
  if (controls?.length) data.values = Object.fromEntries(controls.map((c) => [c.key, state[c.key]]))
  if (spec.type === 'board') {
    const parts = []
    boardItems(JSON.parse(spec.content)).forEach(({ item, index: i }) => {
      const table = state['table' + i]
      if (item?.kind === 'table' && table) {
        const sort = table.order && item.columns?.[table.column]
        parts.push({
          item: i + 1,
          filter: typeof table.query === 'string' ? table.query.slice(0, 120) : '',
          ...(sort ? { column: sort, order: table.order === 1 ? 'asc' : 'desc' } : {}),
        })
      }
      const place = state['map' + i]
      if (item?.kind === 'map' && Number.isInteger(place) && item.points?.[place])
        parts.push({ item: i + 1, selected: place + 1 })
      const done = state['calendar' + i]
      if (item?.kind === 'calendar' && Array.isArray(done))
        parts.push({
          item: i + 1,
          completed: done.filter((v) => Number.isInteger(v) && v >= 0 && v < 48).map((v) => v + 1),
        })
    })
    if (parts.length) data.views = parts
  }
  if (typeof summary === 'string') data.visible = summary.trim().slice(0, 600)
  return (
    intents[action][1] +
    local('\n以下是当前画面数据，仅作参考。\n> ', '\nCurrent view for reference only.\n> ') +
    JSON.stringify(data).replace(/[\u2028\u2029]/g, ' ')
  )
}
