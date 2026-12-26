import { readProgress, saveProgress } from './progress.js'
import { picked } from '../engine/quiz-state.js'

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
function english(quiz, reference) {
  return (
    reference?.language === 'en' ||
    (!reference?.language &&
      /[a-z]{3}/i.test(quiz.question || '') &&
      !/\p{Script=Han}/u.test(quiz.question))
  )
}
export function gradeRequest(quiz, choice, reference) {
  const letter = String.fromCharCode(65 + choice)
  const en = english(quiz, reference)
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

function batchRequest(items, reference) {
  const en = english(items[0].quiz, reference)
  const text = en
    ? 'Please grade each of my choices and explain the results.'
    : '请逐题判定我的选择并分别解析。'
  const answers = items.map(({ quiz, choice, number }, i) => ({
    number: number ?? i + 1,
    question: quiz.question,
    options: quiz.options,
    choice: String.fromCharCode(65 + choice),
  }))
  return (
    text +
    '\n> ' +
    (en ? 'Quiz data only ' : '仅作判题数据 ') +
    JSON.stringify(answers).replace(/[\u2028\u2029]/g, ' ')
  )
}

export async function submitChoices(sessions, binding, scope, items, warn, reference) {
  if (
    !binding ||
    sessions.binding(scope) !== binding ||
    !items.length ||
    new Set(items.map((m) => m.key)).size !== items.length ||
    items.some(
      ({ key, quiz, choice }) =>
        !key || quiz?.kind !== 'quiz' || quiz.grading !== 'chat' || !picked(quiz, choice) || choice >= 8,
    )
  )
    return null
  const first = items[0]
  const keys = items.map((m) => m.key)
  const inFlight = pending.get(first.key)
  if (inFlight && inFlight.keys.length === keys.length && keys.every((k, i) => inFlight.keys[i] === k))
    return inFlight.result
  if (keys.some((key) => pending.has(key))) return null
  const prior = items.map(({ key, quiz }) => {
    const i = readProgress(key)?.state?.choice
    return picked(quiz, i) ? i : null
  })
  if (prior.some((i) => i !== null)) return prior.includes(null) ? null : prior

  // Only quote host-validated questions. The frame cannot supply text or a session.
  const text =
    reference?.batch || items.length > 1
      ? batchRequest(items, reference)
      : gradeRequest(first.quiz, first.choice, reference)
  const result = (async () => {
    const receipt = await binding.session.prompt([{ type: 'text', text }], 'queue')
    if (!receipt.ok) return null
    return items.map(({ key, choice }) => {
      if (!saveProgress(key, { state: { choice } })) warn?.()
      return choice
    })
  })()
    .catch(() => null)
    .finally(() => {
      for (const key of keys) pending.delete(key)
    })
  for (const key of keys) pending.set(key, { keys, result })
  return result
}
