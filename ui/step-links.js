// DSH exposes a fenced-block slot but no inline step/link slot. Enhance only
// deliberate bold phrases in the prose following that block. Leave React's
// text, anchors, selection and all other turns untouched.
const pages = new WeakMap()
const boundary = '[data-text-interaction-source], [data-chat-node-key]'
const pattern = /^第\s*([1-9]\d{0,3})\s*(步|拍|次访问|次操作)\s*[·｜]\s*\S/u
const clock = /^(?:时刻\s*|t\s*=\s*)(0|[1-9]\d{0,2})\s*[·｜]\s*\S/u
export function frameFor(text, kind, cues) {
  const label = text.trim()
  const exact = cues?.find((c) => c.text === label)
  if (exact) return exact.step - 1
  const m = label.match(pattern)
  if (m) {
    if (m[2] === '步') return Number(m[1]) - 1
    if (
      (m[2] === '拍' && kind === 'pipeline') ||
      (m[2] === '次访问' && ['paging', 'tree', 'graph'].includes(kind)) ||
      (m[2] === '次操作' && ['pv', 'stack', 'queue', 'linked'].includes(kind))
    )
      return Number(m[1])
  }
  const t = kind === 'schedule' && label.match(clock)
  return t ? Number(t[1]) : null
}
// The same frame number can tell a different story after editing the data.
// Never let a caption silently point at the user's modified experiment.
export function modifiedScene(spec, p, state) {
  const different = (x, y) => JSON.stringify(x) !== JSON.stringify(y)
  if (spec.numbers && different(spec.numbers, state.numbers)) return true
  if (spec.controls?.some((c) => state[c.key] !== c.value)) return true
  if (!p) return false
  if (state.ops && different(state.ops, p.ops ?? [])) return true
  if (p.kind === 'tree') return state.order !== (p.order ?? 'preorder')
  if (p.kind === 'graph') return state.order !== (p.order ?? 'bfs') || state.start !== (p.start ?? 0)
  if (p.kind === 'schedule')
    return (
      state.policy !== (p.policy ?? 'fcfs') ||
      (state.policy === 'rr' && state.quantum !== (p.quantum ?? 2))
    )
  if (p.kind === 'paging') return state.policy !== (p.policy ?? 'fifo') || state.slots !== (p.slots ?? 3)
  if (p.kind === 'pipeline') return state.forwarding !== (p.forwarding ?? true)
  return false
}
function register(root) {
  const cards = new Map(),
    links = new Map()
  const paint = (node, card, index) => {
    if (!card.modified && index === card.frame) node.setAttribute('aria-current', 'step')
    else node.removeAttribute('aria-current')
  }
  function remove(node) {
    for (const a of ['role', 'tabindex', 'data-vr-step', 'aria-current', 'title'])
      node.removeAttribute(a)
    links.delete(node)
  }
  function scan() {
    const keep = new Set()
    let owner
    for (const node of root.querySelectorAll('.vr-slot,strong')) {
      if (node.classList.contains('vr-slot')) {
        owner = cards.get(node)
        continue
      }
      if (
        !owner ||
        node.closest('.vr-slot,a,button,pre,code,[contenteditable],.katex,[data-message-bubble]') ||
        node.querySelector('a,button,input') ||
        node.closest(boundary) !== owner.slot.closest(boundary)
      )
        continue
      if (!links.has(node) && node.matches('[role],[tabindex],[title],[aria-current]')) continue
      const index = frameFor(node.textContent, owner.kind, owner.cues)
      if (index === null || index < 0 || index >= owner.total) continue
      keep.add(node)
      const old = links.get(node)
      if (old?.card === owner && old.index === index) continue
      links.set(node, { card: owner, index })
      node.setAttribute('role', 'button')
      node.tabIndex = 0
      node.dataset.vrStep = String(index + 1)
      node.title = '跳到「' + owner.title + '」第 ' + (index + 1) + ' 步'
      paint(node, owner, index)
    }
    for (const node of links.keys()) if (!keep.has(node)) remove(node)
  }
  function activate(e) {
    if (e.defaultPrevented || e.altKey || e.metaKey || e.ctrlKey || e.shiftKey) return
    if (e.type === 'keydown' && (e.repeat || !['Enter', ' '].includes(e.key))) return
    const node = e.target.closest?.('strong[data-vr-step]')
    const link = links.get(node)
    if (!link || (e.type === 'click' && e.detail && !getSelection()?.isCollapsed)) return
    e.preventDefault()
    const { card, index } = link
    card.go(index, card.modified)
    card.slot.scrollIntoView({
      block: 'nearest',
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    })
  }
  const observer = new MutationObserver((records) => {
    if (
      records.some(
        (r) => !(r.target.parentElement?.closest('.vr-slot') || r.target.classList?.contains('vr-slot')),
      )
    )
      scan()
  })
  observer.observe(root, { childList: true, subtree: true, characterData: true })
  root.addEventListener('click', activate)
  root.addEventListener('keydown', activate)
  return (card) => {
    cards.set(card.slot, card)
    scan()
    return {
      update({ frame, total, state }) {
        card.modified = modifiedScene(card.spec, card.lesson, state)
        // Until the original inputs are restored the edited timeline may
        // have fewer steps. Check the final bounds again after loading it.
        if (!card.modified) card.originalLength = total
        const bound = card.originalLength ?? 3600
        const changed = card.total !== bound
        card.total = bound
        card.frame = frame
        if (changed) scan()
        for (const [node, link] of links) if (link.card === card) paint(node, card, link.index)
      },
      dispose() {
        cards.delete(card.slot)
        if (cards.size) return scan()
        observer.disconnect()
        root.removeEventListener('keydown', activate)
        root.removeEventListener('click', activate)
        for (const node of links.keys()) remove(node)
        pages.delete(root)
      },
    }
  }
}
export function watchSteps(slot, spec, go) {
  const root = slot.closest(boundary)
  if (!root || root.closest('[data-message-bubble],[data-turn-process-inline]')) return
  if (!pages.has(root)) pages.set(root, register(root))
  const lesson = spec.type === 'lesson' ? JSON.parse(spec.content) : null
  return pages.get(root)({
    slot,
    spec,
    lesson,
    go,
    kind: lesson?.kind ?? 'interactive',
    title: spec.title,
    cues: spec.cues,
    total: 0,
  })
}
