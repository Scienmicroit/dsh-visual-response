import katex from 'katex'
export { png } from './snapshot.js'
export function render({ root, spec }) {
  katex.render(spec.content, root, {
    displayMode: true,
    trust: false,
    maxExpand: 500,
    maxSize: 20,
    throwOnError: true,
  })
}
