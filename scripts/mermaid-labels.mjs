import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'

// Mermaid 12.4.1 has no public hook between its grammars and DOMPurify.
// Escape comparisons here, before either HTML parsing or SVG word splitting
// can swallow them. Keep strict sanitization and the upstream package intact.
export function mermaidLabels() {
  const sanitize = 'var sanitizeText = /* @__PURE__ */ __name((text, config2) => {'
  const shape = 'vertex.text = doc?.label;'
  const labels = JSON.stringify(resolve('ui/diagram-labels.js'))
  return {
    name: 'mermaid-svg-labels',
    setup(build) {
      let hooks = 0
      let shapes = 0
      build.onLoad({ filter: /mermaid\.core[\\/]chunk-[^\\/]+\.mjs$/ }, async ({ path }) => {
        let code = await readFile(path, 'utf8')
        if (code.includes(sanitize)) {
          code =
            'import { escapeDiagramLabel } from ' +
            labels +
            ';\n' +
            code.replaceAll(sanitize, () => {
              hooks++
              return (
                sanitize +
                '\nif(typeof text === "string" && !getEffectiveHtmlLabels(config2)) text = escapeDiagramLabel(text);'
              )
            })
        }
        // The @{shape: ..., label: ...} path skips normal node sanitization.
        code = code.replaceAll(shape, () => {
          shapes++
          return 'vertex.text = this.sanitizeText(doc.label);'
        })
        return { contents: code }
      })
      build.onEnd(() => {
        if (hooks !== 1 || shapes !== 1) throw Error('Review SVG label handling for this Mermaid build')
      })
    },
  }
}
