import { fenceFingerprint } from './progress.js'
import { quizFlags, quizIntent } from '../quiz-intent.js'
import { quizState } from '../engine/quiz-state.js'

export { failedQuiz } from './fences.js'

export function quizSource(lesson, state) {
  if (quizState(lesson, state).reveal) return JSON.stringify(lesson)
  return JSON.stringify(lesson, (k, value) =>
    ['answer', 'why', 'feedback'].includes(k) ? undefined : value,
  )
}

// Newly generated single questions end the message. Older cards may have
// unrelated teaching sections after them, so suppress their answer keys only.
export function quizPolicy(spec) {
  if (spec?.type !== 'lesson') return
  const p = typeof spec.content === 'string' ? JSON.parse(spec.content) : spec.content
  if ((p?.kind === 'quiz' && p.grading) || (p?.kind === 'quizSet' && p.layout)) return 'end'
  if (p?.kind === 'quiz' || p?.kind === 'quizSet') return 'key'
}

// Only coalesce adjacent revisions with the same ordered prompts and options.
export function quizGroup(spec) {
  if (spec?.type !== 'lesson') return
  const p = typeof spec.content === 'string' ? JSON.parse(spec.content) : spec.content
  if (p?.kind === 'quizSet')
    return fenceFingerprint(JSON.stringify(p.questions.map((q) => [q.question, q.options])))
}
export const correction =
  /更正|修正|纠正|勘误|有误|笔误|写错|重新给出|\b(?:typo|correction|corrected|let me correct|mistake|revised|fixing)\b/i

// Match explicit disclosures, never a bare option value. Strip only common
// Markdown decoration so live prose and copied Markdown follow the same rules.
const answerTitle =
  /^(?:(?:正确|参考|标准)?答案(?:[与及和]解析)?|解析|解答|(?:correct |reference )?answers?(?: key)?(?: (?:and|&) (?:reasoning|explanations?|solutions?))?|solutions?|explanations?)[:：]?$/i
const answerZh =
  /(?:^|[。！：；，\s])(?:本题|这道题的?|如果你(?:的)?)?(?:(?:正确|参考|标准)?答案(?:与解析|及解析)?|正确选项|解析|解答)\s*(?:[:：＝=]|(?:应该|应当)?[为是](?!什么)|应选|[A-H\d]\b)/i
const answerEn =
  /(?:^|[.!?]\s+)(?:the )?(?:(?:correct|right) )?(?:answers?(?: key)?|solution|explanation)\s*(?:[:：=]|(?:is|are)\b|[A-H\d]\b)/i
const choice =
  /^(?:应选|正确的是|选(?:择)?\s*[A-H]\b|(?:选项\s*|option )?[A-H]\s*(?:是正确的|正确(?:[。！,，]|$)|is (?:the )?(?:correct|right)\b))/i
const reason =
  /^(?:因为|理由|原因|解题思路|如果选|若选|其余选项|其他选项|错因|[A-H][.、:：)）]|because\b|why\b|if you (?:chose|picked)\b)/i

// A filled sample can be the actual key. Drop the invitation alone, not the questions.
const sample =
  /(?:例[如子]|比如|示例|格式|写成|回复|作答|提交|e\.g\.|example|such as|format|reply|respond|submit|like this|write as).{0,70}(?:\d{1,2}\s*[.、:：)\-]?\s*[A-H](?![a-z])|\b[A-H](?:[\s,、，/]+[A-H]){1,11}\b)/i
const keyLine =
  /^\s*["“‘'(（「]?\s*(?:\d{1,2}\s*[:：.)、\-]?\s*[A-H][ ,，、;；]*){2,12}[。.!）)”’'"]?\s*$/i

function answerFilter(practice = false) {
  let section = 0
  let legacy = false
  let explaining = false
  return (raw, heading, policy) => {
    if (raw === null) {
      if (!section) legacy = policy === 'key'
      return !!section
    }
    if (practice && (sample.test(raw.replace(/[*_`]/g, '')) || keyLine.test(raw.trim()))) return true
    const text = raw
      .trim()
      .replace(/[*_`]/g, '')
      .replace(/^[>#\s✅✔☑💡-]+/u, '')
      .replace(/^(?:第?\d+题?)[.、)）:：]\s*/, '')
    if (!text) return !!section
    // Older quizzes allow later material. A higher-level heading closes
    // their key, but nested answers and plain practice stay protected.
    if (heading && (!practice || (legacy && heading < section))) {
      section = 0
      explaining = false
    }
    if (section) return true
    if (answerTitle.test(text)) {
      section = heading || 1
      return true
    }
    explaining =
      answerZh.test(text) ||
      answerEn.test(text) ||
      choice.test(text) ||
      (explaining && reason.test(text))
    if ((heading || practice) && explaining) section = heading || 7
    return explaining
  }
}

export function omitQuizAnswers(markdown, hide = answerFilter()) {
  let fence, skipCode
  return markdown
    .split('\n')
    .filter((line) => {
      // Preserve unrelated fenced examples, including literals such as "Answer: B".
      const mark = line.match(/^ {0,3}(`{3,}|~{3,})/)?.[1]
      if (fence) {
        if (mark?.startsWith(fence) && line.trim() === mark) fence = undefined
        return !skipCode
      }
      if (mark) {
        fence = mark
        skipCode = hide(mark, false)
        return !skipCode
      }
      return !hide(line, /^\s*(#{1,6})\s/.exec(line)?.[1].length)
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
    const group = seat.querySelector('[data-vr-group]')?.dataset.vrGroup
    let corrected = false
    for (let n = seat.nextElementSibling; n; n = n.nextElementSibling) {
      if (
        n.matches('[data-slot],[data-chat-node-key],[data-turn-tail]') ||
        n.querySelector('[data-slot],[data-chat-node-key],[data-turn-tail]')
      ) {
        if (group && corrected && n.querySelector('[data-vr-group]')?.dataset.vrGroup === group) {
          seat.setAttribute('data-vr-quiz-hidden', '')
          next.add(seat)
        }
        break
      }
      corrected ||= group && correction.test(n.textContent)
      if (policy === 'end' || corrected || hide(n.textContent, /^H\d$/.test(n.tagName))) {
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

// Limit the guard to the turn that asks for practice. Later grading, review
// and ordinary solutions must stay visible, including in historical sessions.
export function practiceTurn(snapshot, turn) {
  if (!Number.isSafeInteger(turn)) return false
  for (const key of snapshot.locations.getTurn(turn)) {
    const node = snapshot.nodes.get(key)
    if (node?.kind !== 'user') continue
    const content = node.data?.content
    if (!Array.isArray(content)) return false
    const q = content
      .filter((c) => c.type === 'text')
      .map((c) => c.text)
      .join('\n')
      .slice(0, 2400)
      .split(/\n(?:以下是当前画面数据|Current view for reference only|\x60{3}|>)/)[0]
      .trim()
    return (
      quizIntent.test(q) &&
      !quizFlags(
        q,
        content.some((c) => c.type === 'image'),
      ).noQuiz &&
      !/请逐题判定|错了|错题分析|(?<!不要|不用|别|不|勿|无需)(?:附|含|带|给出|列出|告诉我).{0,6}(?:答案|解析)|(?:grade|review|solve) (?:my|these|this)|(?<!not |never |n’t |n't )(?:with|include|show|provide|give) (?:the )?(?:answers?|solutions?|key)\b/i.test(
        q,
      )
    )
  }
  return false
}

export function practiceParts(parts) {
  const hide = answerFilter(true)
  return parts.map((part) =>
    typeof part === 'string' ? omitQuizAnswers(part, hide) : hide(null, 0, part.policy) ? '' : part,
  )
}

export function watchPractice(anchor, turn, live) {
  const root = anchor?.closest('[data-chat-flow],[data-conversation-scroll]')
  if (!root || !Number.isSafeInteger(turn)) return
  // DSH wraps the entire message in a slot, as well as each Markdown fence.
  // Skip just the fence contents so ordinary paragraphs still get checked.
  const fence = '[data-slot="conversation.chat.markdown.fence"]'
  const selector =
    '[data-chat-flow-kind="assistant-step"]:not([data-chat-group-part="reasoning"])[data-chat-turn="' +
    turn +
    '"]'
  let hidden = new Set()
  function scan() {
    const next = new Set()
    for (const step of root.querySelectorAll(selector)) {
      const hide = answerFilter(true)
      for (const n of step.querySelectorAll('p,li,pre,table,h1,h2,h3,h4,h5,h6,' + fence)) {
        if (
          step.contains(n.parentElement.closest(fence + ',pre,table')) ||
          n.closest('[data-message-bubble]')
        )
          continue
        const concealed = n.matches(fence)
          ? hide(null, 0, n.querySelector('[data-vr-quiz]')?.dataset.vrQuiz)
          : hide(n.textContent, n.tagName[0] === 'H' ? Number(n.tagName[1]) : 0)
        if (concealed) {
          n.setAttribute('data-vr-practice-hidden', '')
          next.add(n)
        }
      }
    }
    for (const n of hidden) if (!next.has(n)) n.removeAttribute('data-vr-practice-hidden')
    hidden = next
  }
  scan()
  const observer = new MutationObserver(scan)
  if (live) observer.observe(root, { childList: true, subtree: true, characterData: true })
  return () => {
    observer.disconnect()
    for (const n of hidden) n.removeAttribute('data-vr-practice-hidden')
  }
}
