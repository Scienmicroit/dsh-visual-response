// Compatibility for existing custom cards. Read labels and boolean defaults
// from an inert fragment. No input, markup, id or event handler is mounted.
import DOMPurify from 'dompurify'
import { narrative as local } from '../locale/language.js'
import { preflight, maxElements, maxDepth, tooComplex } from './markup.js'
import { everydayState, validPlan } from '../everyday.js'
import { everydayView } from './everyday-view.js'

function labelText(node) {
  const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT)
  const parts = []
  for (let t = walker.nextNode(); t; t = walker.nextNode()) {
    if (!t.parentElement?.closest('[hidden],[aria-hidden="true"]') && t.data.trim())
      parts.push(t.data.trim())
  }
  return parts.join(' ').replace(/\s+/g, ' ')
}

export function restoreTasks(ctx, html) {
  const { spec } = ctx
  if (
    spec.controls?.length ||
    spec.frames ||
    spec.numbers ||
    !/<input\b/i.test(html) ||
    !/清单|待办|计划|打卡|任务|完成进度|\b(?:check[ -]?list|to[ -]?do|plan|tasks?)\b/i.test(spec.title)
  )
    return
  preflight(html)
  const source = DOMPurify.sanitize(html, {
    ALLOWED_TAGS: [
      'input',
      'label',
      'h1',
      'h2',
      'h3',
      'h4',
      'h5',
      'h6',
      'legend',
      'span',
      'div',
      'button',
      'textarea',
      'select',
      'fieldset',
    ],
    ALLOWED_ATTR: ['id', 'for', 'type', 'checked', 'disabled', 'hidden', 'aria-hidden', 'aria-label'],
    ALLOW_DATA_ATTR: false,
    RETURN_DOM_FRAGMENT: true,
  })
  const nodes = source.querySelectorAll('*')
  if (nodes.length > maxElements) tooComplex()
  const depth = new WeakMap()
  for (const node of nodes) {
    const d = 1 + (depth.get(node.parentNode) || 0)
    if (d > maxDepth) tooComplex()
    depth.set(node, d)
  }
  const boxes = source.querySelectorAll('input')
  if (
    !boxes.length ||
    boxes.length > 60 ||
    source.querySelector('select,textarea,fieldset[disabled],button:not([type="reset"])')
  )
    return
  const labels = new Map(),
    ids = new Set()
  for (const node of source.querySelectorAll('[id]')) {
    if (ids.has(node.id)) return
    ids.add(node.id)
  }
  for (const label of source.querySelectorAll('label[for]')) {
    if (labels.has(label.htmlFor)) return
    labels.set(label.htmlFor, label)
  }
  const plan = { kind: 'plan', stages: [] },
    defaults = [],
    seen = new Set()
  let phase,
    name = local('待办事项', 'Tasks')
  for (const node of source.querySelectorAll('h1,h2,h3,h4,h5,h6,legend,input')) {
    if (node.localName !== 'input') {
      name = labelText(node) || name
      phase = undefined
      continue
    }
    if (node.type !== 'checkbox' || node.disabled || node.closest('[hidden]')) return
    const label = node.closest('label') || (node.id && labels.get(node.id))
    if (
      label &&
      (seen.has(label) || label.closest('[hidden]') || (label.htmlFor && label.htmlFor !== node.id))
    )
      return
    const task = label ? labelText(label) : node.getAttribute('aria-label')
    if (!task?.trim()) return
    if (label) seen.add(label)
    if (!phase) {
      phase = { name, tasks: [] }
      plan.stages.push(phase)
    }
    phase.tasks.push(task)
    defaults.push(node.hasAttribute('checked'))
  }
  if (!validPlan(plan)) return
  const state = everydayState(plan, { done: ctx.state.done ?? ctx.savedTasks ?? defaults })
  ctx.state.done = state.done
  ctx.taskPlan = true
  ctx.lesson = plan
  return everydayView(ctx)
}
