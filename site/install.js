// PAT-001: the dialog owns the button's appearance until it lands.
export function installDialog(button, dialog, close) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const entry = dialog.querySelector('.entry')
  const content = dialog.querySelector('.instructions')
  entry.append(...Array.from(button.childNodes, (node) => node.cloneNode(true)))
  let flight, watch, timeout

  function rect(el) {
    const { left, top, width, height } = el.getBoundingClientRect()
    const { backgroundColor, borderRadius, boxShadow, opacity } = getComputedStyle(el)
    return {
      left: left + 'px',
      top: top + 'px',
      width: width + 'px',
      height: height + 'px',
      backgroundColor,
      borderRadius,
      boxShadow,
      opacity,
      margin: '0px',
    }
  }

  function target() {
    for (const el of [button, document.querySelector('#language')]) {
      const r = el.getBoundingClientRect()
      if (
        r.width &&
        r.height &&
        r.bottom > 0 &&
        r.top < innerHeight &&
        r.right > 0 &&
        r.left < innerWidth &&
        getComputedStyle(el).visibility === 'visible'
      )
        return el
    }
  }

  function stop() {
    cancelAnimationFrame(watch)
    clearTimeout(timeout)
    flight = null
    for (const a of dialog.getAnimations({ subtree: true })) if (!a.effect.pseudoElement) a.cancel()
  }
  function finish() {
    stop()
    if (dialog.dataset.modal !== 'closing') return
    dialog.close()
    delete dialog.dataset.modal
    delete button.dataset.away
    ;(target() || document.querySelector('.brand')).focus({ preventScroll: true })
  }

  function travel(open) {
    if (open === (dialog.dataset.modal === 'open')) return
    const fresh = !dialog.open
    const from = rect(fresh ? button : dialog)
    const label = fresh ? 1 : getComputedStyle(entry).opacity
    const body = fresh ? 0 : getComputedStyle(content).opacity
    stop()
    if (fresh) {
      entry.style.font = getComputedStyle(button).font
      button.dataset.away = ''
      dialog.showModal()
    }
    dialog.dataset.modal = open ? 'open' : 'closing'
    if (reduced.matches || document.hidden) return finish()
    const duration = open ? 400 : 300
    const deadline = performance.now() + duration
    const easing = open ? 'cubic-bezier(.34,1.2,.64,1)' : 'ease-out'
    const center = {
      left: parseFloat(from.left) + parseFloat(from.width) / 2 + 'px',
      top: parseFloat(from.top) + parseFloat(from.height) / 2 + 'px',
      width: '0px',
      height: '0px',
      margin: '0px',
      opacity: 0,
    }
    let last
    function move(start) {
      const anchor = open ? dialog : target()
      const end = anchor ? { ...rect(anchor), opacity: open || anchor === button ? 1 : 0 } : center
      if (last && ['left', 'top', 'height', 'width'].every((key) => last[key] === end[key])) return
      last = end
      const current = start || rect(dialog)
      flight?.cancel()
      const run = dialog.animate([current, end], {
        duration: start ? duration : Math.max(0, deadline - performance.now()),
        easing,
        fill: 'both',
      })
      flight = run
      run.onfinish = () => {
        if (flight === run) finish()
      }
    }
    move(from)
    function follow() {
      if (performance.now() >= deadline) return
      move()
      watch = requestAnimationFrame(follow)
    }
    if (!open) watch = requestAnimationFrame(follow)
    const fade = (el, a, b, delay, ms) =>
      el.animate([{ opacity: a }, { opacity: b }], {
        duration: ms,
        delay,
        fill: 'both',
        easing: 'ease-out',
      })
    fade(entry, label, open || target() !== button ? 0 : 1, open ? 0 : 205, 95)
    fade(content, body, open ? 1 : 0, open ? 110 : 0, open ? 230 : 130)
    timeout = setTimeout(finish, duration + 80)
  }
  button.onclick = () => travel(true)
  close.onclick = () => travel(false)
  dialog.oncancel = (e) => {
    e.preventDefault()
    travel(false)
  }
  reduced.addEventListener('change', () => {
    if (reduced.matches && flight) finish()
  })
}
