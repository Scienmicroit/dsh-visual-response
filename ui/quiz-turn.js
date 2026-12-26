import { picked, quizState } from '../engine/quiz-state.js'
import { readProgress, saveProgress } from './progress.js'
import { quizReference } from './quiz-submit.js'

// Keep the group on the actual reply. A replacement reply can share its turn
// number with the original, and two windows can show the same conversation.
const replies = new WeakMap()
const hidden = '[data-message-bubble],[data-vr-folded],[data-vr-quiz-hidden],[data-turn-process-hidden]'

function groupFor(root) {
  const cards = new Map()
  let busy = false
  let failed = false

  function snapshot(scope) {
    // Include lazy placeholders so the first visible question cannot send early.
    const slots = [...root.querySelectorAll('[data-vr-member]')].filter(
      (node) => !node.closest(hidden) && (!cards.has(node) || cards.get(node).scope === scope),
    )
    const members = slots.map((node) => cards.get(node)).filter(Boolean)
    // Lazy record references have no type until the host resolves their IDs.
    const unknown = [...root.querySelectorAll('.vr-pending:not([data-vr-parsed])')].filter(
      (node) => !node.closest(hidden),
    )
    if (members.some((m) => m.chat))
      for (const node of unknown) node.dispatchEvent(new Event('vr-load-record'))
    const total = slots.length
    const done = members.filter((m) => m.sent != null || m.pick != null || m.complete).length
    const batch = total > 1 || members.some((m) => m.pick != null)
    const waiting =
      unknown.length > 0 || slots.some((node) => node.closest('[data-streaming],[data-vr-streaming]'))
    return { members, total, done, batch, waiting }
  }

  function refresh() {
    for (const scope of new Set([...cards.values()].map((m) => m.scope))) {
      const { members, ...status } = snapshot(scope)
      for (const m of members) {
        if (!m.chat) continue
        const next = { ...status, busy, failed, pick: m.pick, sent: m.sent }
        const signature = JSON.stringify(next)
        if (signature !== m.last) {
          m.last = signature
          m.update(next)
        }
      }
    }
  }

  const observer = new MutationObserver(refresh)
  observer.observe(root, {
    subtree: true,
    childList: true,
    attributeFilter: [
      'data-streaming',
      'data-vr-streaming',
      'data-vr-folded',
      'data-turn-process-hidden',
      'data-vr-member',
    ],
  })
  const stream = root.parentElement?.closest('[data-streaming]')
  if (stream) observer.observe(stream, { attributeFilter: ['data-streaming'] })

  async function act(card, event, choice) {
    const { members, total, done, batch, waiting } = snapshot(card.scope)
    card.last = undefined
    if (busy || waiting || !members.includes(card) || card.sent != null || document.hidden)
      return refresh()
    if (event === 'quizPick' && batch && picked(card.quiz, choice)) {
      const saved = readProgress(card.key)?.state
      if (picked(card.quiz, saved?.choice)) {
        card.sent = saved.choice
        return refresh()
      }
      for (const m of members) if (m.key === card.key) m.pick = choice
      failed = false
      if (!saveProgress(card.key, { state: { pendingChoice: choice } })) card.warn()
      return refresh()
    }
    const questions = members.filter((m) => m.chat && m.sent == null)
    const unique = [...new Map(questions.map((m) => [m.key, m])).values()]
    if (
      (batch ? event !== 'quizSubmit' || done !== total : event !== 'quizChoice') ||
      questions.some(
        (m) =>
          !m.slot.isConnected || m.slot.closest('[data-chat-node-key]')?.dataset.chatNodeKey !== m.owner,
      )
    )
      return refresh()
    const items = unique.map((m) => ({
      key: m.key,
      quiz: m.quiz,
      choice: batch ? m.pick : choice,
      number: members.indexOf(m) + 1,
    }))
    busy = true
    failed = false
    refresh()
    try {
      const result = await card.submit(items, card.warn, {
        ...quizReference(card.slot, card.language),
        batch,
      })
      failed = !result
      if (result) {
        const sent = new Map(items.map((item, i) => [item.key, result[i]]))
        for (const m of cards.values()) {
          if (m.scope !== card.scope || !sent.has(m.key)) continue
          m.sent = sent.get(m.key)
          m.pick = undefined
        }
        if (cards.get(card.slot) === card) card.close()
      }
    } catch {
      failed = true
    } finally {
      busy = false
      refresh()
    }
  }

  return {
    join(card) {
      const { slot, quiz, key } = card
      if (card.chat) {
        const state = readProgress(key)?.state
        if (picked(quiz, state?.choice)) card.sent = state.choice
        else if (picked(quiz, state?.pendingChoice)) card.pick = state.pendingChoice
      }
      cards.set(slot, card)
      refresh()
      return {
        act: (event, choice) => act(card, event, choice),
        state(state) {
          if (card.chat) return
          const complete = quizState(quiz, state).reveal
          if (card.complete !== complete) {
            card.complete = complete
            refresh()
          }
        },
        dispose() {
          cards.delete(slot)
          if (cards.size) refresh()
          else {
            observer.disconnect()
            replies.delete(root)
          }
        },
      }
    },
  }
}

export function joinQuiz(card) {
  const root = card.slot.closest('[data-chat-turn]') || card.slot.closest('[data-chat-node-key]')
  if (!root || !card.key || card.slot.closest('[data-message-bubble]')) return
  if (!replies.has(root)) replies.set(root, groupFor(root))
  return replies.get(root).join(card)
}
