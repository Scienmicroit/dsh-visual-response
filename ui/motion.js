// Anchorback Motion MOT-001 / MOT-002. The native dialog keeps its original
// slot, iframe and focus scope for the entire trip, including the return.
const expand = { duration: 400, easing: 'cubic-bezier(.34,1.2,.64,1)' }
const collapse = { duration: 300, easing: 'ease-out' }

function transform(base, rect) {
  return `translate(${rect.left - base.left}px,${rect.top - base.top}px) scale(${rect.width / base.width},${rect.height / base.height})`
}

function center(rect) {
  return { left: rect.left + rect.width / 2, top: rect.top + rect.height / 2, width: 0, height: 0 }
}

// Counter the shell's scale on the title and toolbar. Sampling the reciprocal
// once lets the compositor run both tracks without a JS layout loop.
function counterScale(from, base) {
  return Array.from({ length: 13 }, (_, i) => {
    const t = i / 12
    const x = base.width / (from.width * (1 - t) + base.width * t)
    const y = base.height / (from.height * (1 - t) + base.height * t)
    return { transform: `scale(${x},${y})` }
  })
}

export function attachMotion(dialog, anchor, toggle, onChange) {
  const body = dialog.querySelector('.vr-body')
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  let active = false,
    closing = false,
    controls = [],
    flight,
    snapshot,
    watch,
    timeout,
    generation = 0

  function destination() {
    const r = anchor.getBoundingClientRect()
    if (
      !r.width ||
      !r.height ||
      anchor.checkVisibility?.({ visibilityProperty: true, opacityProperty: true }) === false
    )
      return null
    return r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth ? r : null
  }

  function place(rect) {
    dialog.style.setProperty('--vr-x', rect.left + 'px')
    dialog.style.setProperty('--vr-y', rect.top + 'px')
    dialog.style.setProperty('--vr-width', rect.width + 'px')
  }

  function cancelFlight() {
    flight?.cancel()
    flight = null
    for (const control of controls) control.cancel()
    controls = []
  }

  function stop() {
    generation++
    clearTimeout(timeout)
    cancelAnimationFrame(watch)
    snapshot?.skipTransition()
    snapshot = null
    cancelFlight()
  }

  function finish() {
    stop()
    if (!closing) return
    dialog.close()
    dialog.open = true
    delete dialog.dataset.modal
    for (const name of ['--vr-x', '--vr-y', '--vr-width']) dialog.style.removeProperty(name)
    anchor.style.height = ''
    active = closing = false
    onChange('inline')
    toggle.focus({ preventScroll: true })
  }

  function move(from, opacity, target, duration) {
    cancelFlight()
    const base = dialog.getBoundingClientRect()
    if (!base.width || !base.height || duration <= 0) return finish()
    // A different step or a submitted answer can change the natural height
    // while fullscreen. Reserve the measured inline height before landing.
    if (closing && target && target.height !== base.height) {
      anchor.style.height = base.height + 'px'
      target = destination()
    }
    const end = closing ? target || center(from) : base
    const timing = { easing: (closing ? collapse : expand).easing, duration, fill: 'both' }
    const animation = dialog.animate(
      [
        { transform: transform(base, from), opacity },
        { transform: transform(base, end), opacity: closing && !target ? 0 : 1 },
      ],
      timing,
    )
    flight = animation
    animation.startTime = document.timeline.currentTime
    if (end.width && from.width && from.height) {
      const frames = counterScale(from, base)
      for (const el of dialog.querySelectorAll('.vr-heading, .vr-actions')) {
        const control = el.animate(frames, timing)
        control.startTime = animation.startTime
        controls.push(control)
      }
    }
    animation.finished.then(
      () => {
        if (flight === animation) finish()
      },
      () => {},
    )
    return target
  }

  // Follow layout shifts without restarting a 300 ms close on each change.
  // The backdrop and the content handoff keep their original timelines.
  function follow(target, deadline) {
    let height = dialog.offsetHeight
    function track() {
      if (!closing || document.timeline.currentTime >= deadline) return
      const next = destination()
      const resized = height !== dialog.offsetHeight
      if (
        next?.left !== target?.left ||
        next?.top !== target?.top ||
        next?.width !== target?.width ||
        next?.height !== target?.height ||
        resized
      ) {
        const from = dialog.getBoundingClientRect()
        // Undo the iframe's layout change before sampling its visual bounds.
        if (resized && dialog.offsetHeight) from.height *= height / dialog.offsetHeight
        const opacity = getComputedStyle(dialog).opacity
        if (next) place(next)
        target = move(from, opacity, next, deadline - document.timeline.currentTime)
        height = dialog.offsetHeight
      }
      if (closing) watch = requestAnimationFrame(track)
    }
    watch = requestAnimationFrame(track)
  }

  function travel(returning) {
    // Sample before cancelling: an interrupted move starts at the displayed
    // rectangle, even when reversing an offscreen fade.
    const from = dialog.getBoundingClientRect()
    const opacity = getComputedStyle(dialog).opacity
    const interrupted = !!flight || !!snapshot
    stop()
    closing = returning
    if (!active) {
      anchor.style.height = from.height + 'px'
      dialog.close()
      place(from)
      dialog.dataset.modal = 'origin'
      dialog.showModal()
      toggle.focus({ preventScroll: true })
      active = true
    }
    const id = generation
    const duration = (closing ? collapse : expand).duration
    const update = () => {
      if (id !== generation) return
      const target = closing ? destination() : null
      if (target) place(target)
      dialog.dataset.modal = closing ? 'closing' : 'open'
      onChange(dialog.dataset.modal)
      if (reduced.matches || document.hidden) return finish()
      const deadline = document.timeline.currentTime + duration
      const position = move(from, opacity, target, duration)
      if (id !== generation) return
      if (closing) follow(position, deadline)
      timeout = setTimeout(() => {
        if (id === generation) finish()
      }, duration + 80)
    }

    // A scoped snapshot bridges the single iframe resize. The title, controls
    // and host page stay live. Older engines retain the same transform.
    if (
      !interrupted &&
      !body.hidden &&
      body.startViewTransition &&
      !reduced.matches &&
      !document.hidden
    ) {
      snapshot = body.startViewTransition(update)
      snapshot.ready.catch(() => {}) // skipped when the user reverses direction
    } else update()
  }

  function close() {
    if (active && !closing) travel(true)
  }
  function reduce() {
    if (!active || !reduced.matches) return
    if (!closing) {
      dialog.dataset.modal = 'open'
      onChange('open')
    }
    finish()
  }
  dialog.oncancel = (event) => {
    event.preventDefault()
    close()
  }
  // PAT-002: the transparent part of a closing backdrop is still modal.
  const block = (event) => {
    if (active && event.target === dialog) event.preventDefault()
  }
  dialog.addEventListener('pointerdown', block)
  dialog.addEventListener('wheel', block, { passive: false })
  reduced.addEventListener('change', reduce)
  return {
    close,
    toggle: () => travel(active && !closing),
    dispose() {
      stop()
      dialog.oncancel = null
      dialog.removeEventListener('pointerdown', block)
      dialog.removeEventListener('wheel', block)
      reduced.removeEventListener('change', reduce)
    },
  }
}
