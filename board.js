import { local } from './locale/language.js'
import { geography } from './geography.js'
import { checkSchedule } from './schedule.js'
import { checkTable } from './table.js'

const object = (x) => !!x && typeof x === 'object' && !Array.isArray(x)
const text = (v, max = 160) => typeof v === 'string' && v.trim() && v.length <= max
const known = (obj, fields) => Object.keys(obj).every((k) => fields.includes(k))

function checkItem(item) {
  if (!object(item) || (item.title !== undefined && !text(item.title)))
    throw Error(local('检查组件标题和类型', 'Check component title and type'))
  if (item.kind === 'map') return geography(item).issues
  if (['gantt', 'calendar'].includes(item.kind)) return checkSchedule(item)
  if (item.kind === 'table') return checkTable(item)
  if (item.kind === 'metric') {
    if (
      !known(item, ['kind', 'title', 'label', 'value', 'unit', 'detail']) ||
      !text(item.label || item.title, 80) ||
      !(text(item.value, 80) || Number.isFinite(item.value)) ||
      (item.unit !== undefined && !text(item.unit, 24)) ||
      (item.detail !== undefined && !text(item.detail, 240))
    )
      throw Error(local('指标需要名称和数值', 'Provide a name and value for each metric'))
    return []
  }
  if (item.kind === 'compare') {
    if (
      !known(item, ['kind', 'title', 'options']) ||
      !Array.isArray(item.options) ||
      item.options.length < 2 ||
      item.options.length > 6 ||
      !item.options.every(
        (o) =>
          object(o) &&
          known(o, ['name', 'points']) &&
          text(o.name, 80) &&
          Array.isArray(o.points) &&
          o.points.length > 0 &&
          o.points.length <= 10 &&
          o.points.every((p) => text(p, 320)),
      )
    )
      throw Error(
        local('比较需要 2–6 个带名称和要点的方案', 'Compare 2–6 named options with key points'),
      )
    return []
  }
  throw Error(local('暂不支持此组件', 'Unsupported component'))
}

// A flat group only. No nested pages, programs or arbitrary UI nodes.
// Keep indices stable for sorting and checkboxes, including after an error.
export function boardItems(p) {
  if (
    !object(p) ||
    !known(p, ['items', 'columns']) ||
    !Array.isArray(p.items) ||
    p.items.length < 1 ||
    p.items.length > 12 ||
    (p.columns !== undefined && ![1, 2, 3, 4].includes(p.columns))
  )
    throw Error(
      local('board 需要 1–12 个 items，columns 为 1–4', 'Use 1–12 board items and 1–4 columns'),
    )
  const entries = p.items.map((item, index) => {
    try {
      return { index, item, issues: checkItem(item) }
    } catch (e) {
      return { index, error: e.message }
    }
  })
  if (!entries.some((entry) => entry.item))
    throw Error(local('没有可显示的组件。', 'No displayable components.') + entries[0].error)
  return entries
}
