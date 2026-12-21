import React, { useRef, useState, useLayoutEffect, useId } from 'react'

// The native popover top layer avoids clipping by the card or fullscreen
// dialog. DSH can scroll the answer while an action is open.
export function ActionMenu({ label, kind, trigger, disabled, children }) {
  const id = useId()
  const button = useRef(),
    panel = useRef()
  const [open, setOpen] = useState(false)
  useLayoutEffect(() => {
    if (!open) return
    const popup = panel.current
    function position() {
      const r = button.current.getBoundingClientRect()
      const top = Math.max(
        8,
        parseFloat(
          getComputedStyle(document.documentElement).getPropertyValue('--dsh-frame-overlay-top'),
        ) || 0,
      )
      if (r.bottom < top || r.top > innerHeight) {
        popup.hidePopover()
        return
      }
      popup.style.left =
        Math.max(8, Math.min(r.right - popup.offsetWidth, innerWidth - popup.offsetWidth - 8)) + 'px'
      const below = r.bottom + 4
      popup.style.top =
        Math.max(
          top,
          below + popup.offsetHeight < innerHeight - 8 ? below : r.top - 4 - popup.offsetHeight,
        ) + 'px'
    }
    position()
    popup.querySelector('button:not(:disabled)')?.focus({ preventScroll: true })
    window.addEventListener('resize', position)
    document.addEventListener('scroll', position, true)
    return () => {
      window.removeEventListener('resize', position)
      document.removeEventListener('scroll', position, true)
    }
  }, [open])
  return (
    <>
      <button
        type="button"
        ref={button}
        data-vr-menu={kind}
        title={label}
        aria-label={label}
        aria-expanded={open}
        disabled={disabled}
        popoverTarget={id}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault()
            panel.current.showPopover({ source: button.current })
          }
        }}
      >
        {trigger}
      </button>
      <div
        id={id}
        popover="auto"
        role="group"
        aria-label={label}
        className="vr-popup"
        ref={panel}
        onToggle={(e) => setOpen(e.currentTarget.matches(':popover-open'))}
        onClick={(e) => {
          if (e.target.closest('button')) {
            panel.current.hidePopover()
            button.current.focus({ preventScroll: true })
          }
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.stopPropagation()
            e.preventDefault()
            panel.current.hidePopover()
            button.current.focus({ preventScroll: true })
          }
          if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return
          e.preventDefault()
          const items = [...panel.current.querySelectorAll('button:not(:disabled)')]
          const i = items.indexOf(document.activeElement)
          const next =
            e.key === 'End'
              ? items.length - 1
              : e.key === 'Home'
                ? 0
                : (i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length
          items[next]?.focus()
        }}
      >
        {children}
      </div>
    </>
  )
}
