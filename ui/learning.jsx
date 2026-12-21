import { local } from '../locale/language.js'
import { t } from './locale.js'
import { useState, useEffect, useRef } from 'react'
import { progressKey } from './progress.js'

const feedback = {
  启发提示: 'Hints',
  入门引导: 'Getting started',
  原题换解: 'A different approach',
  核对思路: 'Review the reasoning',
  概念详解: 'In-depth explanation',
  原题分步: 'Step by step',
  对比辨析: 'Compare concepts',
  完整解题: 'Full solution',
  原题拆解: 'Break down the problem',
  精简结论: 'Brief conclusion',
  辨析错因: 'Review mistakes',
  换例拆解: 'Try another example',
  巩固关键条件: 'Review key conditions',
  深入拓展: 'Go deeper',
  换例演示: 'Another example',
  解释这一步: 'Explain this step',
  已改对: 'Corrected',
  答对: 'Correct',
  待巩固: 'Needs practice',
}
const describe = (message) => local(message, feedback[message] ?? message)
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
export function recordGrade(session, spec, data, key) {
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
  const card = progressKey(key || session, null, spec)
    .split(':')
    .at(-1)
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
      ? t('paused')
      : !enabled
        ? t('disabled')
        : [
            current?.last && t('recent') + describe(current.last),
            current?.strategy && t('suggested') + describe(current.strategy),
          ]
            .filter(Boolean)
            .join('　') || (cleared ? t('cleared') : t('adaptTip'))
  return { enabled, info, busy, error, sync }
}
