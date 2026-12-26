// Chromium sends a trackpad pinch as a pixel wheel event with a synthetic
// Ctrl flag. An actual Control key press can occur in either side of the frame.
export function watchControl(update) {
  const key = (e) => {
    if (e.key === 'Control' && !e.repeat) update(e.type === 'keydown')
  }
  const clear = () => update(false)
  window.addEventListener('keydown', key, true)
  window.addEventListener('keyup', key, true)
  window.addEventListener('blur', clear)
  return () => {
    window.removeEventListener('keydown', key, true)
    window.removeEventListener('keyup', key, true)
    window.removeEventListener('blur', clear)
  }
}

// Anchorback Motion MOT-005. The toolbar and its sandbox have different time
// origins. Share one start instant and easing, even across postMessage.
export const slideStart = () =>
  matchMedia('(prefers-reduced-motion: reduce)').matches
    ? 0
    : performance.timeOrigin + document.timeline.currentTime

export function slide(element, frames, start) {
  const animation = element.animate(frames, {
    duration: 300,
    easing: 'cubic-bezier(.2, .75, .25, 1)',
    fill: 'both',
  })
  animation.startTime = start - performance.timeOrigin
  return animation
}

// The sheet clips the unscaled layout box so scrollbars cover exactly the
// painted figure, even when a tall diagram is scaled down to fit the window.
export function viewport(stage, root, report) {
  const sheet = root.parentElement
  const control = 'input,button,select,textarea,a,[data-action],[role=slider],[role=button]'
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  let w, h, scale, shown, min, max, mode, unwatch, motion, tick
  let held = false
  const fit = () => Math.min(stage.offsetWidth / w, stage.offsetHeight / h)
  function paint(next) {
    shown = next
    sheet.style.width = w * next + 'px'
    sheet.style.height = h * next + 'px'
    root.style.transform = 'scale(' + next + ')'
    controller.onScale?.()
  }
  function stop() {
    cancelAnimationFrame(tick)
    motion?.cancel()
    motion = null
  }
  function finish() {
    if (motion) motion.finish()
  }
  function layout(width, height) {
    if (!mode || !stage.offsetWidth || !stage.offsetHeight) return
    const previous = { w, h, min, max, scale }
    w = width
    h = height
    min = Math.min(0.25, fit())
    max = Math.max(12, stage.offsetWidth / w)
    if (mode === 'all') scale = fit()
    else if (mode === 'width') scale = widthScale()
    else scale = Math.max(min, Math.min(max, scale))
    // Repeated measurements during playback must not interrupt a transition.
    if (
      min === previous.min &&
      max === previous.max &&
      scale === previous.scale &&
      w === previous.w &&
      h === previous.h
    )
      return
    stop()
    paint(scale)
    report({ min, max, scale })
  }
  function widthScale() {
    const full = stage.offsetWidth / w
    if (full * h <= stage.offsetHeight) return full
    // Measure the vertical scrollbar without displaying the destination.
    stage.style.overflowY = 'scroll'
    const width = stage.clientWidth
    stage.style.overflowY = ''
    return width / w
  }
  function zoom(next, { start = 0, target = 'free', point, notify = true } = {}) {
    stop()
    const from = shown
    scale = Math.min(max, Math.max(min, next))
    mode = target
    const cx = point?.clientX ?? stage.clientWidth / 2
    const cy = point?.clientY ?? stage.clientHeight / 2
    const box = root.getBoundingClientRect()
    const x = (cx - box.left) / from
    const y = (cy - box.top) / from
    const left = stage.scrollLeft
    const top = stage.scrollTop
    if (notify) report({ min, max, scale, start })
    if (start && !reduced.matches && (from !== scale || (mode !== 'free' && (left || top))))
      motion = slide(sheet, [], start)
    function update() {
      const p = motion?.effect.getComputedTiming().progress ?? 1
      // Interpolate on the logarithmic scale of the rail, about a fixed anchor.
      paint(p === 1 ? scale : from * (scale / from) ** p)
      if (mode === 'free') stage.scrollTo(x * shown - cx, y * shown - cy)
      else stage.scrollTo(left * (1 - p), top * (1 - p))
      if (p < 1) tick = requestAnimationFrame(update)
      else stop()
    }
    update()
  }
  function fitTo(target) {
    zoom(target === 'all' ? fit() : widthScale(), { target, start: slideStart() })
  }
  const wheel = (e) => {
    // Let the scroll container handle ordinary wheels and two-finger swipes
    // natively, including inertia. Keep canvas libraries from consuming them.
    e.stopPropagation()
    if (!e.ctrlKey) return
    e.preventDefault()
    if (held || e.deltaMode !== WheelEvent.DOM_DELTA_PIXEL) {
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? stage.clientHeight : 1
      stage.scrollBy(e.deltaX * unit, e.deltaY * unit)
    } else if (scale && e.deltaY && !e.target.closest(control)) {
      const factor = Math.exp(-Math.sign(e.deltaY) * Math.min(0.35, Math.abs(e.deltaY) * 0.012))
      zoom(shown * factor, { point: e })
    }
  }
  stage.addEventListener('dblclick', (e) => {
    if (mode && scale && !e.target.closest(control)) fitTo('all')
  })
  const controller = {
    get active() {
      return !!mode
    },
    get scale() {
      return shown ?? 1
    },
    show(enabled) {
      if (enabled === this.active) return
      stage.scrollTo(0, 0)
      stage.classList.toggle('zoom-view', enabled)
      if (enabled) {
        mode = 'all'
        reduced.addEventListener('change', finish)
        unwatch = watchControl((down) => (held = down))
        stage.addEventListener('wheel', wheel, { passive: false, capture: true })
      } else {
        stop()
        reduced.removeEventListener('change', finish)
        stage.removeEventListener('wheel', wheel, true)
        unwatch()
        held = false
        mode = scale = shown = null
        sheet.style.width = sheet.style.height = root.style.transform = ''
        this.onScale?.()
      }
      this.onChange?.(enabled)
    },
    command(action) {
      if (!mode) return
      if (typeof action === 'boolean') held = action
      if (!scale) return
      // Step to the next 10% mark, even after a continuous zoom or fit.
      if (action === 'zoomOut') zoom((Math.ceil(scale * 10) - 1) / 10, { start: slideStart() })
      if (action === 'zoomIn') zoom((Math.floor(scale * 10) + 1) / 10, { start: slideStart() })
      if (action === 'fitWidth') fitTo('width')
      if (action === 'fitAll') fitTo('all')
      // The slider already reflects this input. Don't echo older positions
      // back across the frame while the pointer is moving.
      if (Number.isFinite(action?.scale) && Number.isFinite(action.start))
        zoom(action.scale, { start: action.start, notify: false })
    },
    layout,
  }
  return controller
}
