import { useState, useEffect, useRef } from 'react'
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

export function useLearning(session, mode, active) {
  const [current, set] = useState()
  const [busy, wait] = useState(true)
  const [error, fail] = useState(false)
  const [cleared, reset] = useState(false)
  const seq = useRef(0)
  async function sync(action) {
    const serial = ++seq.current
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
      const next = await result.json()
      if (serial !== seq.current) return
      set(next)
      reset(action === 'clear')
      return action !== 'clear'
    } catch {
      if (serial === seq.current) fail(true)
    } finally {
      if (serial === seq.current) wait(false)
    }
  }
  useEffect(() => {
    if (!active) return
    set(undefined)
    sync()
    return () => {
      seq.current++
    }
  }, [session, mode, active])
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
  return { enabled, info, busy, error, sync }
}
