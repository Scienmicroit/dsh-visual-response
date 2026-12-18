import katex from 'katex'
export { png } from './snapshot.js'
export async function render(ctx) {
  const { root, spec } = ctx
  katex.render(spec.content, root, {
    displayMode: true,
    trust: false,
    maxExpand: 500,
    maxSize: 20,
    throwOnError: true,
  })
  const formula = root.querySelector('.katex-display')
  formula.style.justifySelf = 'center'
  await document.fonts.ready
  ctx.preferredWidth = formula.scrollWidth + 56
}
