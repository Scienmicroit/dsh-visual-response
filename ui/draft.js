// Only replace a draft we can still identify as our own, with no references
// or attachments. A user's edits (including undo) change the host revision.
const drafts = new WeakMap()
export function insertDraft(input, binding, text, owner, append = false) {
  if (!text) return false
  const editor = input.for(binding.ctx)
  const state = editor.state?.getSnapshot()
  if (state?.phase && state.phase !== 'plain') return false
  const prior = drafts.get(binding)
  const ours =
    owner &&
    prior &&
    state?.draftRev === prior.rev &&
    state.draft === prior.text &&
    !state.attachmentIds?.length &&
    !state.occurrences?.length
  const parts = new Map(ours ? prior.parts : [])
  parts.set(owner, text)
  const prompt = [...parts.values()].join('\n\n')
  const result = input.requestDraftInitialization(binding, {
    prompt,
    whenDraftExists: append ? 'append' : ours ? 'replace' : 'keep',
  })
  if (result === 'preserved') return 'confirm'
  if (result !== 'applied') return false
  const next = editor.state?.getSnapshot()
  drafts.delete(binding)
  if (!append && owner && Number.isSafeInteger(next?.draftRev) && next.draft === prompt)
    drafts.set(binding, { rev: next.draftRev, text: prompt, parts })
  try {
    editor.focus()
  } catch {}
  return true
}
