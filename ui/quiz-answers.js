// Newly generated single questions end the message. Older cards may have
// unrelated teaching sections after them, so suppress their answer keys only.
export function quizPolicy(spec) {
  if (spec?.type !== 'lesson') return
  const p = typeof spec.content === 'string' ? JSON.parse(spec.content) : spec.content
  if (p?.kind === 'quiz' && p.grading) return 'end'
  if (p?.kind === 'quiz' || p?.kind === 'quizSet') return 'key'
}

// Match explicit disclosures, never a bare option value. Strip only common
// Markdown decoration so live prose and copied Markdown follow the same rules.
const answerTitle =
  /^(?:(?:正确|参考|标准)?答案(?:与解析|及解析)?|解析|解答|answers?(?: key)?|solution|explanation)[:：]?$/i
const answerZh =
  /(?:^|[。！：；，\s])(?:本题|这道题的?|如果你(?:的)?)?(?:(?:正确|参考|标准)?答案(?:与解析|及解析)?|正确选项|解析|解答)\s*(?:[:：＝=]|(?:应该|应当)?[为是](?!什么)|应选|[A-H\d]\b)/i
const answerEn =
  /(?:^|[.!?]\s+)(?:the )?(?:(?:correct|right) )?(?:answers?(?: key)?|solution|explanation)\s*(?:[:：=]|(?:is|are)\b|[A-H\d]\b)/i
const choice =
  /^(?:应选|正确的是|选(?:择)?\s*[A-H]\b|(?:选项\s*|option )?[A-H]\s*(?:是正确的|正确(?:[。！,，]|$)|is (?:the )?(?:correct|right)\b))/i
const reason =
  /^(?:因为|理由|原因|解题思路|如果选|若选|其余选项|其他选项|错因|[A-H][.、:：)）]|because\b|why\b|if you (?:chose|picked)\b)/i

function answerFilter() {
  let section = false
  let explaining = false
  return (raw, heading) => {
    const text = raw
      .trim()
      .replace(/[*_`]/g, '')
      .replace(/^[>#\s✅✔☑💡-]+/u, '')
      .replace(/^(?:第?\d+题?)[.、)）:：]\s*/, '')
    if (!text) return false
    if (heading) section = explaining = false
    if (answerTitle.test(text)) section = true
    if (section) return true
    explaining =
      answerZh.test(text) ||
      answerEn.test(text) ||
      choice.test(text) ||
      (explaining && reason.test(text))
    if (heading && explaining) section = true
    return explaining
  }
}

export function omitQuizAnswers(markdown) {
  const hide = answerFilter()
  let fence
  return markdown
    .split('\n')
    .filter((line) => {
      // Preserve unrelated fenced examples, including literals such as "Answer: B".
      const mark = line.match(/^ {0,3}(`{3,}|~{3,})/)?.[1]
      if (fence) {
        if (mark?.startsWith(fence) && line.trim() === mark) fence = undefined
        return true
      }
      if (mark) {
        fence = mark
        return true
      }
      return !hide(line, /^\s*#{1,6}\s/.test(line))
    })
    .join('\n')
}

// A DSH fence owns the card, while the model's extra explanation is a
// sibling owned by the host. Leave the message and React's text intact.
export function watchQuizAnswers(slot, policy) {
  const seat = slot.closest('[data-slot]')?.parentElement
  const root = seat?.parentElement
  if (!root?.closest('[data-chat-node-key]') || root.closest('[data-message-bubble]')) return
  let hidden = new Set()
  function scan() {
    const hide = answerFilter()
    const next = new Set()
    for (let n = seat.nextElementSibling; n; n = n.nextElementSibling) {
      if (
        n.matches('[data-slot],[data-chat-node-key],[data-turn-tail]') ||
        n.querySelector('[data-slot],[data-chat-node-key],[data-turn-tail]')
      )
        break
      if (policy === 'end' || hide(n.textContent, /^H\d$/.test(n.tagName))) {
        if (!hidden.has(n)) n.setAttribute('data-vr-quiz-hidden', '')
        next.add(n)
      }
    }
    for (const n of hidden) if (!next.has(n)) n.removeAttribute('data-vr-quiz-hidden')
    hidden = next
  }
  const observer = new MutationObserver(scan)
  observer.observe(root, { childList: true, subtree: true, characterData: true })
  scan()
  return () => {
    observer.disconnect()
    for (const n of hidden) n.removeAttribute('data-vr-quiz-hidden')
  }
}
