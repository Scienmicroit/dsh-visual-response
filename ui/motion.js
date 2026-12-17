// The inline card itself becomes the modal. Keep its layout slot and iframe alive.
export function attachMotion(dialog, anchor, toggle, onChange) {
  let active = false,
    closing = false,
    flight,
    watch,
    deadline
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  function visible() {
    const r = anchor.getBoundingClientRect()
    return r.width > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth
      ? r
      : null
  }
  function transform(from, to) {
    if (!to) return 'scale(.02)'
    return (
      'translate(' +
      (to.left - from.left) +
      'px,' +
      (to.top - from.top) +
      'px) scale(' +
      to.width / from.width +
      ',' +
      to.height / from.height +
      ')'
    )
  }
  function finish() {
    cancelAnimationFrame(watch)
    flight?.cancel()
    flight = null
    if (!closing) return
    dialog.close()
    dialog.open = true
    delete dialog.dataset.modal
    anchor.style.height = ''
    active = closing = false
    onChange(false)
    toggle.focus({ preventScroll: true })
  }
  function move(start, end, duration) {
    flight?.cancel()
    if (motion.matches || duration <= 0) return finish()
    flight = dialog.animate([start, end], {
      duration,
      easing: closing ? 'ease-out' : 'cubic-bezier(.34,1.2,.64,1)',
      fill: 'both',
    })
    const current = flight
    flight.finished.then(
      () => {
        if (flight === current) finish()
      },
      () => {},
    )
  }
  function open() {
    if (active && !closing) return
    const before = dialog.getBoundingClientRect()
    cancelAnimationFrame(watch)
    flight?.cancel()
    if (!active) {
      anchor.style.height = before.height + 'px'
      dialog.close()
      dialog.dataset.modal = 'open'
      dialog.showModal()
      active = true
      onChange(true)
    }
    closing = false
    move({ transform: transform(dialog.getBoundingClientRect(), before) }, { transform: 'none' }, 400)
  }
  function close() {
    if (!active || closing) return
    closing = true
    deadline = performance.now() + 300
    let last = ''
    function track() {
      if (!closing) return
      const target = visible()
      const key = target
        ? [target.left, target.top, target.width, target.height, innerWidth, innerHeight].join(',')
        : 'fade'
      if (performance.now() >= deadline) return finish()
      if (key !== last) {
        last = key
        const before = dialog.getBoundingClientRect(),
          opacity = getComputedStyle(dialog).opacity
        flight?.cancel()
        const base = dialog.getBoundingClientRect()
        move(
          { transform: transform(base, before), opacity },
          { transform: transform(base, target), opacity: target ? 1 : 0 },
          deadline - performance.now(),
        )
      }
      if (closing) watch = requestAnimationFrame(track)
    }
    track()
  }
  dialog.oncancel = (e) => {
    e.preventDefault()
    close()
  }
  dialog.onclick = (e) => {
    if (e.target === dialog && active) {
      const r = dialog.getBoundingClientRect()
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) close()
    }
  }
  return {
    close,
    toggle: () => (active && !closing ? close() : open()),
    dispose() {
      cancelAnimationFrame(watch)
      flight?.cancel()
      flight = null
      dialog.oncancel = dialog.onclick = null
    },
  }
}
