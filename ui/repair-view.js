// DSH can render the same step once for reasoning and once for the reply.
// Keep both replies mounted so their card state survives switching.
export function replyNodes(flow, turn, pair) {
  if (!flow || !Number.isSafeInteger(turn) || !pair) return
  const steps = [
    ...flow.querySelectorAll(
      '[data-chat-flow-kind="assistant-step"][data-chat-group-part="response"][data-chat-turn="' +
        turn +
        '"]',
    ),
  ]
  const nodes = JSON.parse(pair).map((key) => steps.find((el) => el.dataset.chatNodeKey === key))
  if (nodes.every((el) => el && !el.hasAttribute('data-turn-process-hidden'))) return nodes
}

export function inUse(node) {
  return node.contains(document.activeElement) || !!node.querySelector('[data-modal]')
}

export function hideReply(node, owner = 'switch') {
  node.setAttribute('data-vr-folded', owner)
  return () => {
    if (node.dataset.vrFolded === owner) node.removeAttribute('data-vr-folded')
  }
}
