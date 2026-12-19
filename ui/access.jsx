import { useState, useEffect, useRef } from 'react'
const url = '/api/dsh-visual-response/tools'
export function useAccess(session, preset, active) {
  const [state, set] = useState(null),
    [busy, wait] = useState(true),
    [error, fail] = useState(false)
  const seq = useRef(0)
  async function sync(value, signal) {
    const serial = ++seq.current
    const fresh = () => serial === seq.current && !signal?.aborted
    wait(true)
    fail(false)
    try {
      const res = await fetch(url + (value ? '' : '?session=' + encodeURIComponent(session)), {
        signal: signal
          ? AbortSignal.any([signal, AbortSignal.timeout(5000)])
          : AbortSignal.timeout(5000),
        cache: 'no-store',
        ...(value
          ? {
              method: 'POST',
              headers: { 'content-type': 'application/json', 'x-dsh-visual': 'tools' },
              body: JSON.stringify({ session, value }),
            }
          : {}),
      })
      if (!res.ok) throw Error()
      const next = await res.json()
      if (fresh()) set(next)
      return fresh()
    } catch {
      if (fresh()) fail(true)
    } finally {
      if (fresh()) wait(false)
    }
  }
  useEffect(() => {
    if (!active) return
    const abort = new AbortController()
    set(null)
    sync(null, abort.signal)
    return () => {
      seq.current++
      abort.abort()
    }
  }, [session, preset, active])
  return { state, busy, error, sync }
}
