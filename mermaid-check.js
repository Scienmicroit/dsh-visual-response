import { parentPort, workerData } from 'node:worker_threads'
import './dist/diagram.js'
import { quoteLabels } from './ui/mermaid.js'

// Use the same parser as the frame. No SVG is ever rendered in this worker.
// In a DOM-less environment a flowchart can stop at the first label during
// sanitization. Discard all label values in a throwaway parse database so
// that the grammar can check later nodes. Browser sanitization is unchanged.
async function parse(source) {
  const mermaid = globalThis.mermaid
  try {
    await mermaid.parse(source)
  } catch (error) {
    if (
      !/^\s*(?:flowchart|graph)\b/.test(source) ||
      !/\.(?:addHook|sanitize) is not a function/.test(error.message)
    )
      throw error
    const diagram = await mermaid.mermaidAPI.getDiagramFromText('flowchart TD\nA-->B')
    diagram.db.clear()
    diagram.db.sanitizeText = () => 'label'
    await diagram.getParser().parse(source.trim() + '\n')
  }
}
async function syntaxError(source) {
  try {
    await parse(source)
    return false
  } catch (error) {
    // Inconclusive layout or library diagnostics must not trigger a model call.
    return /^(Parse error|Lexical error|Syntax error)/i.test(error.message)
  }
}
const bad = []
for (const [i, source] of workerData.entries()) {
  if (!(await syntaxError(source))) continue
  const fixed = quoteLabels(source)
  if (fixed === source || (await syntaxError(fixed))) bad.push(i)
}
parentPort.postMessage(bad)
