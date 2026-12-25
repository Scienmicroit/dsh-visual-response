import { isId } from '../spec.js'

export function resultId(block) {
  if (!block || block.isError) return
  const id = block.meta?.id || block.content?.[0]?.text?.match(/\b[a-f0-9]{32}\b/)?.[0]
  return isId(id) ? id : undefined
}

// Never infer retries from similar prose. Only the plugin's own notice
// between consecutive replies can link two versions of the same turn.
export function repairPair(snapshot, turn, live = false, supplement = false) {
  const timeline = snapshot.timeline?.turns?.get(turn)
  if (!timeline || (live ? timeline.end : timeline.end?.data?.reason?.kind !== 'completed')) return
  const closing = timeline.data?.get('turn-tail')?.closing
  if (!live && (closing?.status !== 'settled' || !(closing.step > 1))) return
  const keys = snapshot.locations.getTurn(turn)
  for (let i = keys.length - 1; i >= 2; i--) {
    const current = snapshot.nodes.get(keys[i])
    if (current?.kind !== 'assistant-step') continue
    const notice = snapshot.nodes.get(keys[i - 1])
    const source = notice?.data?.source
    if (
      notice?.kind !== 'context' ||
      source?.form !== 'notice' ||
      !(
        source.kind === 'plugin:dsh-visual-response' ||
        (source.kind === 'plugin' && source.plugin === 'dsh-visual-response')
      )
    )
      return
    const previous = snapshot.nodes.get(keys[i - 2])
    if (
      previous?.kind !== 'assistant-step' ||
      previous.data.turn !== turn ||
      current.data.turn !== turn ||
      previous.data.status !== 'settled' ||
      previous.data.step !== current.data.step - 1 ||
      (live
        ? !['running', 'settled'].includes(current.data.status)
        : current.data.status !== 'settled' || current.data.step !== closing.step) ||
      ![previous, current].every((node) =>
        node.data.blocks?.some((b) => b.kind === 'text' && /\S/.test(b.text)),
      )
    )
      return
    // A short correction belongs below the original, even after replay.
    const note = source.summary === '核对图卡数据' || source.summary === 'Checking figure values'
    const text =
      note &&
      current.data.blocks
        .filter((b) => b.kind === 'text')
        .map((b) => b.text)
        .join('')
        .trim()
    const append =
      note &&
      (live ||
        (text.length <= 512 &&
          /^(?:\*\*)?(?:更正|Correction)[*：:]/i.test(text) &&
          !/dsh-vis/.test(text)))
    if (append === supplement) return JSON.stringify([keys[i - 2], keys[i]])
    return
  }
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
