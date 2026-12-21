import React, { useLayoutEffect, useRef, useState } from 'react'

const endPauseMs = 500

export function CardTitle({ title }) {
  const box = useRef()
  const text = useRef()
  const tip = useRef()
  const [overflow, setOverflow] = useState(false)
  useLayoutEffect(() => {
    const measure = () => {
      const width = box.current.clientWidth
      const extra = text.current.offsetWidth - width
      if (width && extra > 0) {
        // Preserve the travel speed. Each turn spans two adjacent half-pauses.
        const travelMs = Math.min(7200, Math.max(1040, extra * 14))
        const duration = travelMs + endPauseMs
        box.current.style.setProperty('--vr-title-shift', -extra + 'px')
        box.current.style.setProperty('--vr-title-time', duration + 'ms')
        box.current.style.setProperty('--vr-title-hold', (endPauseMs / 2 / duration) * 100 + '%')
      }
      setOverflow(width > 0 && extra > 0)
    }
    // The title can change width independently of its slot when fonts load.
    const observer = new ResizeObserver(measure)
    observer.observe(box.current)
    observer.observe(text.current)
    measure()
    return () => observer.disconnect()
  }, [title])

  useLayoutEffect(() => {
    if (!overflow) return
    const label = box.current
    const popup = tip.current
    let dismissed = false
    const hide = () => {
      dismissed = false
      window.removeEventListener('keydown', escape)
      if (popup.matches(':popover-open')) popup.hidePopover()
      popup.textContent = ''
    }
    const position = (x, y) => {
      const left = Math.min(x + 12, innerWidth - popup.offsetWidth - 8)
      const top = y + 16 + popup.offsetHeight <= innerHeight - 8 ? y + 16 : y - popup.offsetHeight - 12
      popup.style.left = Math.max(8, left) + 'px'
      popup.style.top = Math.max(8, top) + 'px'
    }
    function show(e) {
      if (e.pointerType === 'touch') return
      if (e.type === 'focus' && !label.matches(':focus-visible')) return
      popup.textContent = title
      popup.showPopover()
      window.addEventListener('keydown', escape)
      if (e.type === 'focus') {
        const rect = label.getBoundingClientRect()
        position(rect.left, rect.bottom)
      } else position(e.clientX, e.clientY)
    }
    function move(e) {
      // A resize can clip the title while the pointer is already over it.
      if (dismissed) return
      if (popup.matches(':popover-open')) position(e.clientX, e.clientY)
      else show(e)
    }
    function escape(e) {
      if (e.key !== 'Escape') return
      e.preventDefault()
      hide()
      dismissed = true
    }
    const controller = new AbortController()
    const { signal } = controller
    label.addEventListener('pointerenter', show, { signal })
    label.addEventListener('pointermove', move, { signal })
    label.addEventListener('pointerleave', hide, { signal })
    label.addEventListener('focus', show, { signal })
    label.addEventListener('blur', hide, { signal })
    return () => {
      controller.abort()
      hide()
    }
  }, [overflow, title])
  return (
    <>
      <div className="vr-heading" ref={box} tabIndex={overflow ? 0 : undefined}>
        <span ref={text}>{title}</span>
      </div>
      {overflow && <div className="vr-title-tip" ref={tip} popover="manual" aria-hidden="true" />}
    </>
  )
}
