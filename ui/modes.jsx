import { effortSettings, changeEffort } from './effort.js'
import { Learning } from './learning.jsx'
import React, { useState, useEffect, useRef, useSyncExternalStore } from 'react'
const labels = { auto: '自动', rich: '图文并茂', simple: '简洁', off: '关闭' }
const tips = {
  auto: '按问题选择文字、静态图或交互演示',
  rich: '按知识点配图，静态图和交互演示可单用或混用',
  simple: '优先文字，按需配简明图解',
  off: '停用新回答的可视化，保留历史图卡',
}
const detailLabels = { auto: '自动', brief: '简短', normal: '适中', detailed: '详尽' }
const detailTips = {
  auto: '由所选模式和问题决定回答深度',
  brief: '先给结论，保留关键依据',
  normal: '解释主要步骤，按需举例',
  detailed: '展开原理、步骤、实例与适用条件，Low 档也可选详尽',
}
const endpoint = '/api/dsh-visual-response/preferences'
const changes = new EventTarget()
const noSessions = () => null
function Choice({ name, options, group, value, fallback, hint, disabled, onChange }) {
  return (
    <div className="vr-choice" role="group" aria-label={name}>
      <div className="vr-bar">
        <b>{name}</b>
        {fallback && <small>全局 · {options[fallback]}</small>}
      </div>
      <div className="vr-options">
        {(fallback ? ['inherit', ...Object.keys(options)] : Object.keys(options)).map((key) => (
          <button
            type="button"
            className={group}
            key={key}
            disabled={disabled}
            aria-pressed={key === value}
            onClick={() => onChange(key)}
          >
            <span>{options[key] || '跟随全局'}</span>
          </button>
        ))}
      </div>
      <small>{hint}</small>
    </div>
  )
}
function Effort({ directory, disabled }) {
  const state = useSyncExternalStore(
    (cb) => directory.store.subscribe(cb),
    () => directory.store.getSnapshot(),
  )
  const [error, fail] = useState(false)
  const info = effortSettings(state)
  if (!info) return null
  return (
    <Choice
      name="推理强度"
      group="vr-effort"
      options={info.options}
      value={info.value}
      disabled={disabled || !!state.pending || state.status === 'loading'}
      hint={
        error
          ? '切换失败，请在 DSH 模型菜单确认当前档位。'
          : '与 DSH 模型菜单同步，切换也会更新新会话的默认档位。'
      }
      onChange={async (value) => {
        fail(false)
        try {
          fail(!(await changeEffort(directory, state.current, value)))
        } catch {
          fail(true)
        }
      }}
    />
  )
}
export function Modes({ session = null, sessionId, useSessions = noSessions, Access, directory }) {
  const preset = useSessions((state) => state.byId[sessionId ?? session]?.projectionValues?.agentPreset)
  const teaching = preset === 'visual-learning'
  const running = useSessions((state) => state.byId[sessionId ?? session]?.running)

  const [data, update] = useState(null),
    [busy, wait] = useState(false),
    [error, fail] = useState('')
  const dialog = useRef(),
    seq = useRef(0)
  const [open, setOpen] = useState(false)
  const [global, setGlobal] = useState(false)
  async function sync(change) {
    const serial = ++seq.current
    wait(true)
    fail('')
    try {
      const res = await fetch(
        endpoint + (change || !session ? '' : '?session=' + encodeURIComponent(session)),
        {
          signal: AbortSignal.timeout(6000),
          cache: 'no-store',
          ...(change
            ? {
                method: 'POST',
                headers: { 'content-type': 'application/json', 'x-dsh-visual': 'preferences' },
                body: JSON.stringify({ session: global ? null : session, ...change }),
              }
            : {}),
        },
      )
      if (!res.ok) throw Error()
      const next = await res.json()
      if (seq.current !== serial) return
      if (change && global) {
        next.override = data.override
        next.mode = next.override ?? next.global
        next.overrideDetail = data.overrideDetail
        next.detail = next.overrideDetail ?? next.globalDetail
      }
      update(next)
      if (change) changes.dispatchEvent(new CustomEvent('mode', { detail: seq }))
    } catch {
      if (serial === seq.current) fail('偏好未同步，请重试。')
    } finally {
      if (serial === seq.current) wait(false)
    }
  }
  useEffect(() => {
    update(null)
    setGlobal(!session)
    sync()
    const refresh = (e) => {
      if (e.detail !== seq) sync()
    }
    changes.addEventListener('mode', refresh)
    window.addEventListener('focus', refresh)
    return () => {
      seq.current++
      changes.removeEventListener('mode', refresh)
      window.removeEventListener('focus', refresh)
    }
  }, [session])
  const disabled = busy || !data || (!global && !session)
  const visual = global ? data?.global : data?.mode
  const detail = global ? data?.globalDetail : data?.detail
  return (
    <>
      <button
        type="button"
        className="vr-mode vr-small"
        title={
          data ? '配图 · ' + labels[data.mode] + '　回答 · ' + detailLabels[data.detail] : '可视化偏好'
        }
        aria-label="会话可视化偏好"
        onClick={() => {
          setGlobal(!session)
          setOpen(true)
          dialog.current.showModal()
          sync()
        }}
      >
        <svg
          viewBox="0 0 24 24"
          width="18"
          height="18"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          aria-hidden="true"
        >
          <path d="M3 4v16h18M6 14l5-6 4 5 6-8" />
        </svg>
        <span>{labels[data?.mode] || '可视化'}</span>
      </button>
      <dialog
        className="vr-preferences"
        ref={dialog}
        onClose={() => setOpen(false)}
        aria-label="可视化偏好"
        onClick={(e) => {
          if (e.target === dialog.current) dialog.current.close()
        }}
      >
        <section>
          <div className="vr-bar">
            <div className="vr-switch" role="group" aria-label="设置范围">
              <button
                type="button"
                disabled={!session}
                aria-pressed={!global}
                onClick={() => setGlobal(false)}
              >
                当前会话
              </button>
              <button type="button" aria-pressed={global} onClick={() => setGlobal(true)}>
                全局默认
              </button>
            </div>
            <button type="button" onClick={() => dialog.current.close()} aria-label="关闭设置">
              ✕
            </button>
          </div>
          <p>{global ? '应用于跟随全局的选项。' : '回答详尽度控制正文深度，与模型推理强度独立。'}</p>
          <Choice
            name="配图偏好"
            group="vr-option"
            options={labels}
            value={global ? visual : (data?.override ?? 'inherit')}
            fallback={!global && data?.global}
            hint={
              visual === 'auto' && teaching && !global
                ? '按知识点穿插图解，结合所附课件，可配交互演示'
                : tips[visual]
            }
            disabled={disabled}
            onChange={(mode) => sync({ mode })}
          />
          <Choice
            name="回答详尽度"
            group="vr-detail"
            options={detailLabels}
            value={global ? detail : (data?.overrideDetail ?? 'inherit')}
            fallback={!global && data?.globalDetail}
            hint={detailTips[detail]}
            disabled={disabled}
            onChange={(detail) => sync({ detail })}
          />
          {open && !global && directory && (
            <Effort key={'effort-' + session} directory={directory} disabled={disabled || running} />
          )}
          {open && !global && session && Access && (teaching || preset === 'visual-chat') && (
            <Access session={session} preset={preset} />
          )}
          {open && !global && teaching && session && data && (
            <Learning key={'learning-' + session} session={session} mode={data.mode} />
          )}
          <div role="status">
            {error ? (
              <button type="button" onClick={() => sync()}>
                {error}
              </button>
            ) : busy ? (
              '正在同步…'
            ) : data ? (
              '配图 · ' + labels[visual] + '　回答 · ' + detailLabels[detail]
            ) : (
              ''
            )}
          </div>
        </section>
      </dialog>
    </>
  )
}
