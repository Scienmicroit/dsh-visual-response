import { local } from '../locale/language.js'
import { sanitize } from './sanitize.js'
import { restoreTasks } from './checklist.js'
import { evaluate } from './vm.js'
import { alignBraces } from './svg-braces.js'
import { addArrows } from './svg.js'

render.setup = (ctx, initial) => {
  ctx.savedTasks = initial?.done
}

export async function render(ctx) {
  const { root, spec, state, frame, dark, update } = ctx
  // Models sometimes supply the complete anonymous function instead of its body.
  // Invoke it inside the same VM, preserving outer bindings for zero-argument functions.
  const body = /^\s*function\s*\(/.test(spec.content)
    ? 'return (' + spec.content.trim().replace(/;$/, '') + '\n)(s,frame,t,dark)'
    : spec.content
  const html = /^\s*</.test(body)
    ? body
    : // A model can use a local "const s" for a scene, shadowing the slider
      // parameter. Keep local declarations in a separate lexical scope.
      await evaluate(
        '((s,frame,t,dark)=>{ "use strict"; {\n' +
          body +
          '\n} })(' +
          [JSON.stringify(state), frame, frame / (spec.fps || 1), dark].join(',') +
          ')',
      )
  // Preserve measured layout and action bindings for identical frames.
  if (ctx.lastMarkup === html && !ctx.taskPlan && root.firstChild) {
    ctx.layoutUnchanged = true
    return
  }
  const plan = restoreTasks(ctx, html)
  if (plan) return root.replaceChildren(plan)
  const clean = sanitize(html)
  const elements = clean.querySelectorAll('*')
  for (const node of elements) {
    const key = node.dataset.action
    const value = Number(node.dataset.value)
    const valid = Boolean(
      key &&
      node.dataset.value?.trim() &&
      Number.isFinite(value) &&
      spec.controls?.some((control) => control.key === key),
    )
    if (node instanceof HTMLButtonElement) {
      node.type = 'button'
      node.disabled = node.disabled || !valid
      if (!node.disabled) node.onclick = () => update(key, value)
    } else if (valid) {
      const fire = () => update(key, value)
      node.setAttribute('role', 'button')
      node.setAttribute('tabindex', '0')
      node.onclick = fire
      node.onkeydown = (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          fire()
        }
      }
    }
  }
  if (!clean.textContent.trim() && !elements.length)
    throw Error(local('演示没有返回可显示的内容。', 'The demo returned no displayable content.'))
  root.replaceChildren(clean)
  for (const svg of root.querySelectorAll('svg[viewBox]')) {
    if (svg.ownerSVGElement) continue
    addArrows(svg)
    alignBraces(svg)
  }
  ctx.lastMarkup = html
}
export { png } from './snapshot.js'
