import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'

// The bundled Mermaid 12.4.1 ELK adapter has no public per-edge port API.
// Intercept its one layout call at build time; fail closed on upstream drift.
export function mermaidPorts() {
  const call = 'graph = await elk.layout(elkGraph);'
  const ports = JSON.stringify(resolve('engine/decision-ports.js'))
  return {
    name: 'mermaid-decision-ports',
    setup(build) {
      let hooks = 0
      build.onLoad({ filter: /mermaid\.core[\\/]elk-[^\\/]+\.mjs$/ }, async ({ path }) => {
        const code = await readFile(path, 'utf8')
        if (!code.includes(call)) return
        return {
          contents:
            'import { layoutDecisions } from ' +
            ports +
            ';\n' +
            code.replaceAll(call, () => {
              hooks++
              return 'graph = await layoutDecisions(elk, elkGraph);'
            }),
        }
      })
      build.onEnd(() => {
        if (hooks !== 1) throw Error('Review decision port handling for this Mermaid build')
      })
    },
  }
}
