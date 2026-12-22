// DSH owns both assistant nodes. Leave them and their playback state in
// place, and undo our presentation change on failure or on unmount.
export function foldOriginal(marker, turn, [first, last], tokens, t) {
  const flow = marker.closest('[data-chat-flow]')
  if (!flow || !Number.isSafeInteger(turn)) return
  // Reasoning and response can share the very same chat node key. Only
  // touch the response, even when the host expands its process section.
  const steps = [
    ...flow.querySelectorAll(
      '[data-chat-flow-kind="assistant-step"][data-chat-group-part="response"][data-chat-turn="' +
        turn +
        '"]',
    ),
  ]
  const original = steps.find((el) => el.dataset.chatNodeKey === first)
  const final = steps.find((el) => el.dataset.chatNodeKey === last)
  if (!original || !final || original.hasAttribute('data-turn-process-hidden')) return
  const fence = '[data-plugin="dsh-visual-response"][data-slot="conversation.chat.markdown.fence"]'
  const count = original.querySelectorAll(fence).length
  const expected = tokens.filter((p) => typeof p !== 'string').length
  if (!expected || expected < count) return
  if (
    original.querySelector('[data-text-interaction-source] > p') &&
    !tokens.some((p) => typeof p === 'string' && p.trim())
  )
    return

  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'vr-repair-toggle'
  let expanded = false
  function restore() {
    original.removeAttribute('data-vr-original')
    original.removeAttribute('data-vr-folded')
    button.remove()
  }
  function sync() {
    // A deferred inline card has already passed parseInline. Do not force
    // distant iframes to load. A later rendering failure restores the original.
    if (
      final.querySelector('.vr-alert,.vr-fallback,.vr-invalid') ||
      final.querySelectorAll(fence).length !== expected ||
      final.querySelectorAll(fence + ' :is(.vr-card,.vr-pending[data-vr-parsed])').length !== expected
    )
      return restore()
    if (!button.isConnected) {
      if (!final.querySelector('.vr-card') || final.querySelector('.vr-loading')) return
      if (original.contains(document.activeElement) || original.querySelector('[data-modal]')) return
      original.setAttribute('data-vr-original', '')
      original.prepend(button)
    }
    original.toggleAttribute('data-vr-folded', !expanded)
    if (button.getAttribute('aria-expanded') === String(expanded)) return
    button.setAttribute('aria-expanded', String(expanded))
    button.textContent = t(expanded ? 'hideOriginal' : 'showOriginal')
  }
  button.onclick = () => {
    expanded = !expanded
    sync()
  }
  const watcher = new MutationObserver(sync)
  watcher.observe(final, { childList: true, subtree: true })
  sync()
  return () => {
    watcher.disconnect()
    restore()
  }
}
