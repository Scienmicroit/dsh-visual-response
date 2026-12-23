// Coordinate viewport changes and the desktop window being hidden/minimized.
export function observeVisibility(element, change, rootMargin = '0px') {
  let intersects, visible
  function sync() {
    if (intersects === undefined) return
    const next = intersects && !document.hidden
    if (visible === next) return
    visible = next
    change(next)
  }
  const observer = new IntersectionObserver(
    (entries) => {
      const entry = entries.at(-1)
      intersects = entry.isIntersecting && entry.intersectionRatio > 0
      sync()
    },
    { rootMargin, scrollMargin: rootMargin, threshold: 0.000001 },
  )
  observer.observe(element)
  document.addEventListener('visibilitychange', sync)
  return () => {
    observer.disconnect()
    document.removeEventListener('visibilitychange', sync)
  }
}

// Sandboxed frames can wait indefinitely for their first animation frame
// outside the viewport. Count only time in view, including across tab changes.
export function watchFrame(frame, { pause, resume, onTimeout, onFinish }) {
  let remaining = 15000
  let started
  let timer
  let settled = false
  function finish() {
    if (!settled && started !== undefined)
      onFinish(15000 - remaining + (timer === undefined ? 0 : performance.now() - started))
    settled = true
    clearTimeout(timer)
    timer = undefined
  }
  const stop = observeVisibility(frame, (visible) => {
    if (!visible) {
      pause()
      if (timer !== undefined) {
        clearTimeout(timer)
        timer = undefined
        remaining = Math.max(0, remaining - (performance.now() - started))
      }
    } else if (!settled && timer === undefined) {
      resume()
      started = performance.now()
      timer = setTimeout(() => {
        finish()
        onTimeout()
      }, remaining)
    }
  })
  return {
    finish,
    dispose() {
      clearTimeout(timer)
      stop()
    },
  }
}
