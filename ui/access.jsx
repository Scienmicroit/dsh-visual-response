import React, { useState, useEffect } from 'react'
const url = '/api/dsh-visual-response/tools'
export function Access({ session, preset }) {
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
      set(await res.json())
    } catch {
      if (!signal?.aborted) fail(true)
    } finally {
      if (!signal?.aborted) wait(false)
    }
  }
  useEffect(() => {
    const abort = new AbortController()
    set(null)
    sync(null, abort.signal)
    return () => abort.abort()
  }, [session, preset])
  return (
    <div className="vr-choice">
      <div className="vr-bar">
        <b>本会话工具</b>
        <small>受 DSH 权限限制</small>
      </div>
      <div className="vr-options" role="group" aria-label="网页查询">
        {Object.entries({ off: '不联网', auto: '按需联网', on: '可联网' }).map(([k, label]) => (
          <button
            key={k}
            type="button"
            disabled={busy || !state}
            aria-pressed={state?.web === k}
            onClick={() => sync({ ...state, web: k })}
          >
            {label}
          </button>
        ))}
      </div>
      <small>
        {state?.web === 'auto'
          ? '仅在要求查证、最新信息或提供链接时开放网页工具。'
          : state?.web === 'on'
            ? '由模型判断是否搜索或读取网页。'
            : '不提供网页搜索和抓取。'}
      </small>
      <label className="vr-file-access">
        <input
          type="checkbox"
          checked={!!state?.files}
          disabled={busy || !state}
          onChange={(e) => sync({ ...state, files: e.target.checked })}
        />{' '}
        允许本会话只读文件和图片
      </label>
      {error && (
        <button type="button" onClick={() => sync()}>
          工具偏好未同步，重试
        </button>
      )}
    </div>
  )
}
