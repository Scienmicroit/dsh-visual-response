import React, { useState, useEffect } from 'react'
import { progressKey } from './progress.js'

const endpoint = '/api/dsh-visual-response/learning'
let pending = Promise.resolve()
// Preserve click order even when a second selection immediately corrects the first.
function post(session, action, extra = {}) {
  const result = pending.then(() =>
    fetch(endpoint, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-dsh-visual': 'learning' },
      body: JSON.stringify({ session, action, ...extra }),
      signal: AbortSignal.timeout(3500),
    }),
  )
  pending = result.catch(() => {})
  return result
}
export function recordGrade(session, spec, data) {
  if (
    !session ||
    spec.type !== 'lesson' ||
    typeof data?.correct !== 'boolean' ||
    !Number.isInteger(data.frame)
  )
    return
  const lesson = JSON.parse(spec.content)
  if (lesson.kind === 'quizSet' && (data.frame < 0 || data.frame >= lesson.questions.length)) return
  const kind = lesson.kind === 'quizSet' ? 'quiz' : lesson.kind
  const card = progressKey(session, null, spec).split(':').at(-1)
  post(session, 'grade', { kind, card, frame: data.frame, correct: data.correct }).catch(() => {})
}

export function Learning({ session, mode }) {
  const [current, set] = useState()
  const [busy, wait] = useState(true)
  const [error, fail] = useState(false)
  const [cleared, reset] = useState(false)
  async function sync(action) {
    wait(true)
    fail(false)
    try {
      await pending
      const result = action
        ? await post(session, action)
        : await fetch(endpoint + '?session=' + encodeURIComponent(session), {
            cache: 'no-store',
            signal: AbortSignal.timeout(3500),
          })
      if (!result.ok) throw Error()
      set(await result.json())
      reset(action === 'clear')
    } catch {
      fail(true)
    } finally {
      wait(false)
    }
  }
  useEffect(() => {
    sync()
  }, [session, mode])
  const enabled = current?.enabled
  const info =
    mode === 'off'
      ? '可视化已关闭，讲解调整已暂停。'
      : !enabled
        ? '本会话不再根据追问和作答调整讲解。'
        : [
            current?.last && '最近作答 · ' + current.last,
            current?.strategy && '上次建议 · ' + current.strategy,
          ]
            .filter(Boolean)
            .join('　') || (cleared ? '已清除本次讲解记录。' : '根据追问和作答调整下一次讲解。')
  return (
    <div className="vr-learning">
      <div className="vr-bar">
        <b>自适应讲解</b>
        <button
          type="button"
          role="switch"
          aria-label="自适应讲解"
          aria-checked={!!enabled}
          disabled={busy || !current}
          onClick={() => sync(enabled ? 'disable' : 'enable')}
        >
          {busy ? '同步中' : enabled ? '已开启' : '已关闭'}
        </button>
      </div>
      {error ? (
        <button type="button" onClick={() => sync()}>
          同步失败，重试
        </button>
      ) : (
        current && <small role="status">{info}</small>
      )}
      {enabled && (
        <>
          <small>仅在本次会话暂存作答情况。相关追问会附上讲解建议，30 分钟无活动后失效。</small>
          <button type="button" disabled={busy} onClick={() => sync('clear')}>
            清除讲解记录
          </button>
        </>
      )}
    </div>
  )
}
