import { isId } from '../spec.js'

export function resultId(block) {
  if (!block || block.isError) return
  const id = block.meta?.id || block.content?.[0]?.text?.match(/\b[a-f0-9]{32}\b/)?.[0]
  return isId(id) ? id : undefined
}

// Older DSH sessions only recorded the parent in the call's raw arguments.
// Parse it once per immutable result, never on every streaming update.
const parents = new WeakMap()
function previousId(block) {
  if (isId(block.meta?.previous)) return block.meta.previous
  if (!parents.has(block)) {
    let previous
    try {
      const raw = block.call?.argsRaw
      if (raw && raw.includes('"previous"')) previous = JSON.parse(raw)?.previous
    } catch {
      // An incomplete transcript must not suppress other successful visuals.
    }
    parents.set(block, isId(previous) ? previous : undefined)
  }
  return parents.get(block)
}

// Return a stable primitive from useChat. Include calls hidden by compact mode
// and PTC subcalls. Prefer the model's chosen position whenever it provided one.
export function missingIds(snapshot, turn) {
  const results = new Set(),
    replaced = new Set(),
    inline = new Set()
  const visit = (block) => {
    if (block.name === 'visualize') {
      const id = resultId(block)
      if (id) {
        results.add(id)
        const previous = previousId(block)
        if (previous && previous !== id) replaced.add(previous)
      }
    }
    for (const child of block.subCalls || []) visit(child)
  }
  for (const key of snapshot.locations.getTurn(turn)) {
    const node = snapshot.nodes.get(key)
    if (node?.kind === 'tool-call') visit(node.data.root)
    if (node?.kind === 'assistant-step') {
      for (const block of node.data.blocks) {
        if (block.kind !== 'text') continue
        for (const match of block.text.matchAll(/^`{3,}dsh-vis(?:ual)?\s+([a-f0-9]{32})\s*`{3,}/gm))
          inline.add(match[1])
      }
    }
  }
  return [...results].filter((id) => !inline.has(id) && !replaced.has(id)).join(',')
}
