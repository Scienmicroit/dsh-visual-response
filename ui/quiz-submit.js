import { readProgress, saveProgress } from './progress.js'

// Keyed by session, chat node and question. A second mount can join an
// in-flight request, but restoring a card never initiates a submission.
const pending = new Map()

export function submitChoice(sessions, binding, scope, key, quiz, choice, warn) {
  if (
    !key ||
    !binding ||
    sessions.binding(scope) !== binding ||
    quiz?.kind !== 'quiz' ||
    quiz.grading !== 'chat' ||
    !Number.isInteger(choice) ||
    choice < 0 ||
    choice >= quiz.options.length ||
    choice >= 8
  )
    return Promise.resolve(null)
  if (pending.has(key)) return pending.get(key)
  const prior = readProgress(key)?.state?.choice
  if (Number.isInteger(prior) && prior >= 0 && prior < quiz.options.length) return Promise.resolve(prior)

  // Never pass text, instructions or an address supplied by the frame. Use
  // the very same scoped prompt API as conversation.send, leaving drafts alone.
  const text = '我选择' + String.fromCharCode(65 + choice) + '选项，请你判定我的答案'
  const result = (async () => {
    const receipt = await binding.session.prompt([{ type: 'text', text }], 'queue')
    if (!receipt.ok) return null
    if (!saveProgress(key, { state: { choice } })) warn?.()
    return choice
  })()
    .catch(() => null)
    .finally(() => pending.delete(key))
  pending.set(key, result)
  return result
}
