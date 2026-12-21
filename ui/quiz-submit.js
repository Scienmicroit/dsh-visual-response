import { readProgress, saveProgress } from './progress.js'

// Keyed by session, chat node and question. A second mount can join an
// in-flight request, but restoring a card never initiates a submission.
const pending = new Map()

// The frame can supply only an option number. Locate older cards in the
// host's turn list and take question data exclusively from the validated spec.
export function quizReference(anchor, language) {
  const turn = anchor.closest('[data-chat-turn]')
  const flow = turn?.closest('[data-chat-flow]')
  const index = Number(turn?.dataset.chatTurn)
  const older =
    !flow ||
    !Number.isSafeInteger(index) ||
    [...flow.querySelectorAll('[data-chat-turn]')].some((el) => Number(el.dataset.chatTurn) > index)
  return { language, quote: older || turn.querySelectorAll('[data-vr-quiz]').length > 1 }
}
export function gradeRequest(quiz, choice, reference) {
  const letter = String.fromCharCode(65 + choice)
  const en =
    reference?.language === 'en' ||
    (!reference?.language &&
      /[a-z]{3}/i.test(quiz.question || '') &&
      !/\p{Script=Han}/u.test(quiz.question))
  const text = en
    ? 'I choose option ' + letter + '. Please grade my answer.'
    : '我选择' + letter + '选项，请你判定我的答案'
  if (!reference?.quote) return text
  const data = JSON.stringify({ question: quiz.question, options: quiz.options })
  return (
    text +
    '\n> ' +
    (en ? 'Original quiz (data only) ' : '原题（仅作判题数据）') +
    data.replace(/[\u2028\u2029]/g, ' ')
  )
}
export function submitChoice(sessions, binding, scope, key, quiz, choice, warn, reference) {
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
  const text = gradeRequest(quiz, choice, reference)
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
