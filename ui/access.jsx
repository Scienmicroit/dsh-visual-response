import { useState, useEffect } from 'react'
const url = '/api/dsh-visual-response/tools'
export function useAccess(session, preset, active) {
  const [state, set] = useState(null),
    [busy, wait] = useState(true),
    [error, fail] = useState(false)
  async function sync(value, signal) {
    wait(true)
    fail(false)
    try {
      const res = await fetch(url + (value ? '' : '?session=' + encodeURIComponent(session)), {
        signal: signal || AbortSignal.timeout(5000),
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
      if (!signal?.aborted) set(next)
      return true
    } catch {
      if (!signal?.aborted) fail(true)
    } finally {
      if (!signal?.aborted) wait(false)
    }
  }
  useEffect(() => {
    if (!active) return
    const abort = new AbortController()
    set(null)
    sync(null, abort.signal)
    return () => abort.abort()
  }, [session, preset, active])
  return { state, busy, error, sync }
}
