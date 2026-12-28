export const picked = (q, i) => Number.isInteger(i) && i >= 0 && i < q.options.length

// Strip a model's list markers only when the whole set is numbered in order.
// Keep the source intact for saved progress, and preserve decimals and number lists.
export function quizPrompts(questions) {
  const prompts = questions.map((q) => q.question)
  const numbered = prompts.map((text) => /^(\d+)(?:[.．]\s+|、\s*(?!\d))(\S[\s\S]*)$/.exec(text))
  return numbered.every((m, i) => m && Number(m[1]) === i + 1) ? numbered.map((m) => m[2]) : prompts
}

// A local choice is graded immediately. A set requires all choices, and a
// chat-graded question never has a local solution, even in restored state.
export function quizState(p, state = {}) {
  const set = p.kind === 'quizSet'
  const i = set && Number.isInteger(state.current) && p.questions[state.current] ? state.current : 0
  const q = set ? p.questions[i] : p
  const choice = set ? state.answers?.[i] : state.choice
  const chosen = picked(q, choice)
  const reveal = set
    ? state.submitted === true &&
      Array.isArray(state.answers) &&
      state.answers.length === p.questions.length &&
      p.questions.every((item, j) => picked(item, state.answers[j]))
    : p.grading !== 'chat' && chosen
  const feedback = reveal && q.feedback?.[choice]
  return { q, choice, chosen, feedback, reveal }
}
