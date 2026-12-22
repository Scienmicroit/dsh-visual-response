import { useLanguage, t } from './locale.js'
import React, { useCallback, useEffect, useRef, useState } from 'react'
import {
  Menu,
  Tooltip,
  IconQuestionOutlineRegular,
  IconCheckOutlineRegular,
  IconChevronDownOutlineRegular,
  IconChevronLeftOutlineRegular,
  IconFollowsystemOutlineRegular,
  IconEnhanceOutlineRegular,
  IconLayersOutlineRegular,
  IconSlidersTwoOutlineRegular,
  IconEyeOffOutlineRegular,
  IconFlatListOutlineRegular,
  IconGlobeOutlineRegular,
  IconLightOutlineRegular,
  IconSettingsOutlineRegular,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import { useLearning } from './learning.jsx'
import { useAccess } from './access.jsx'
import { progressUsage } from './progress.js'

const endpoint = '/api/dsh-visual-response/preferences'
const changes = new EventTarget()
const noSessions = () => null

export function watchPresets(ctx) {
  const refresh = () => changes.dispatchEvent(new Event('presets'))
  ctx.on?.('connection/reset', refresh)
  ctx.effect(
    () => ctx.get?.('remote')?.$on?.('settings/document-updated', refresh),
    'dsh-visual-response.preset-updates',
  )
}

const icons = {
  inherit: IconFollowsystemOutlineRegular,
  auto: IconEnhanceOutlineRegular,
  rich: IconLayersOutlineRegular,
  simple: IconFlatListOutlineRegular,
  off: IconEyeOffOutlineRegular,
}
// Menu supplies the checkmark on primary rows. Its portalled submenus take a custom label.
function line(text, { note, hint, checked, primary } = {}) {
  return (
    <span className="vr-menu-line" title={hint} data-checked={checked}>
      <span>{text}</span>
      {note && <small>{note}</small>}
      {checked && !primary && <IconCheckOutlineRegular aria-hidden="true" />}
      {checked && <span className="vr-menu-sr">{t('selected')}</span>}
    </span>
  )
}

function choices(group, labels, selected, select, { fallback, hints, disabled } = {}) {
  const primary = group === 'mode'
  return Object.entries(fallback ? { inherit: t('inherit'), ...labels } : labels).map(([key, text]) => {
    const Icon = primary && icons[key]
    return {
      id: group + '-' + key,
      icon: Icon ? <Icon /> : undefined,
      label: line(text, {
        primary,
        note: key === 'inherit' ? labels[fallback] : undefined,
        hint: hints?.[key],
        checked: selected === key,
      }),
      disabled,
      select: () => select(key),
    }
  })
}

export function Modes({
  session,
  sessionId,
  useSessions = noSessions,
  useAgentPresetSeat = noSessions,
}) {
  const id = sessionId ?? session ?? null
  const projected = useSessions((state) => state.byId[id]?.projectionValues?.agentPreset)
  const current = useAgentPresetSeat((state) => state.current)
  const preset = current || projected
  // Replacing the boundary also closes open portals and isolates late reads.
  return <ModeGate key={JSON.stringify([id, preset])} session={id} preset={preset} />
}

function ModeGate({ session, preset }) {
  useLanguage()
  const [caps, set] = useState(null)
  useEffect(() => {
    let pending, timer
    const query = preset ? '?preset=' + encodeURIComponent(preset) : ''
    async function refresh(attempt = 0) {
      clearTimeout(timer)
      pending?.abort()
      const abort = (pending = new AbortController())
      try {
        const res = await fetch('/api/dsh-visual-response/capabilities' + query, {
          cache: 'no-store',
          signal: AbortSignal.any([abort.signal, AbortSignal.timeout(4000)]),
        })
        if (!res.ok) throw Error()
        const next = await res.json()
        if (!['enabled', 'hidden', 'unknown'].includes(next?.status)) throw Error()
        if (abort.signal.aborted) return
        if (!next.unavailable) return set(next)
      } catch {
        if (abort.signal.aborted) return
      }
      set({ status: 'unknown', unavailable: true })
      if (attempt < 2) timer = setTimeout(() => refresh(attempt + 1), [750, 2500][attempt])
    }
    const restart = () => refresh()
    restart()
    changes.addEventListener('presets', restart)
    window.addEventListener('focus', restart)
    return () => {
      clearTimeout(timer)
      pending?.abort()
      changes.removeEventListener('presets', restart)
      window.removeEventListener('focus', restart)
    }
  }, [preset])
  if (!caps)
    return (
      <button
        type="button"
        className="vr-mode"
        disabled
        aria-busy="true"
        title={t('checkingPreset')}
        aria-label={t('checkingPreset')}
      >
        {t('visuals')}
      </button>
    )
  if (caps.status === 'hidden') return null
  return <PreferenceMenu session={session} preset={preset} caps={caps} />
}

export function PreferenceIcon({ size = 16 }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      aria-hidden="true"
    >
      <path d="M3 4v16h18M6 14l5-6 4 5 6-8" />
    </svg>
  )
}

function preferenceLabels() {
  const labels = { auto: t('auto'), rich: t('rich'), simple: t('simple'), off: t('off') }
  const tips = {
    auto: t('autoTip'),
    rich: t('richTip'),
    simple: t('simpleTip'),
    off: t('offTip'),
  }
  const detailLabels = {
    auto: t('auto'),
    brief: t('brief'),
    normal: t('normal'),
    detailed: t('detailed'),
  }
  const detailTips = {
    auto: t('autoDetail'),
    brief: t('briefTip'),
    normal: t('normalTip'),
    detailed: t('detailedTip'),
  }
  return { labels, tips, detailLabels, detailTips }
}

function usePreferences(session, global) {
  const [data, update] = useState(null),
    [busy, wait] = useState(false),
    [error, fail] = useState('')

  const seq = useRef(0)
  const writing = useRef(false)

  async function sync(change) {
    if (writing.current) return
    writing.current = !!change
    const serial = ++seq.current
    // Focus refreshes can overlap an open menu. Only writes block another
    // choice. Its newer serial also rejects the stale GET response.
    wait(!!change)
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
      // A settings page may close while its write is still in flight.
      if (change) changes.dispatchEvent(new CustomEvent('mode', { detail: seq }))
      if (seq.current !== serial) return
      if (change && global && session) {
        next.override = data.override
        next.mode = next.override ?? next.global
        next.overrideDetail = data.overrideDetail
        next.detail = next.overrideDetail ?? next.globalDetail
      }
      update(next)
      return true
    } catch {
      if (serial === seq.current) fail(true)
    } finally {
      if (serial === seq.current) {
        writing.current = false
        wait(false)
      }
    }
  }
  useEffect(() => {
    writing.current = false
    update(null)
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
  return { data, busy, error, sync }
}

// Use the same Menu and anchor layout as DSH's Settings preference rows.
function SettingsSelect({ title, labels, hints, value, busy, onChange }) {
  const [open, setOpen] = useState(false)
  const trigger = useRef(null)
  const close = useCallback(() => setOpen(false), [])
  const selected = labels[value] ?? '…'
  return (
    <div className="vr-defaults-row">
      <div className="vr-defaults-text">
        <div>{title}</div>
        <div className="vr-defaults-note">{hints[value]}</div>
      </div>
      <Menu
        open={open}
        onClose={close}
        items={Object.entries(labels).map(([id, label]) => ({ id, label }))}
        selectedId={value}
        onSelect={(id) => {
          trigger.current?.focus({ preventScroll: true })
          close()
          if (!busy && id !== value) onChange(id)
        }}
        align="end"
        portal
        anchor={
          <button
            type="button"
            className="vr-defaults-selector"
            ref={trigger}
            disabled={!value}
            aria-disabled={busy || !value}
            aria-label={title + ' · ' + selected}
            aria-haspopup="menu"
            aria-expanded={open}
            onClick={() => !busy && setOpen((v) => !v)}
          >
            {selected}
            <IconChevronDownOutlineRegular aria-hidden="true" />
          </button>
        }
      />
    </div>
  )
}

function storageSize(bytes) {
  if (bytes < 1024) return bytes + ' B'
  const unit = bytes < 1024 ** 2 ? 1 : bytes < 1024 ** 3 ? 2 : 3
  return (bytes / 1024 ** unit).toFixed(1) + ' ' + ['B', 'KiB', 'MiB', 'GiB'][unit]
}

function MetricLabel({ label }) {
  return (
    <>
      {t(label)}
      <Tooltip label={t(label + 'Help')} side="top" maxWidth={300} portal openOnClick>
        <button type="button" className="vr-storage-info" aria-label={t(label)}>
          <IconQuestionOutlineRegular aria-hidden="true" />
        </button>
      </Tooltip>
    </>
  )
}

function Metric({ label, value }) {
  return (
    <div>
      <dt>
        <MetricLabel label={label} />
      </dt>
      <dd>{value ?? '—'}</dd>
    </div>
  )
}

const storageEndpoint = '/api/dsh-visual-response/storage'
const storageHeaders = { 'content-type': 'application/json', 'x-dsh-visual': 'storage' }
const estimate = (group) => group && (group.bytes ? t('storageApprox') : '') + storageSize(group.bytes)

function HistoryUsage({ disabled }) {
  const language = useLanguage()
  const scan = useRef(null)
  const [state, set] = useState({})
  useEffect(() => () => scan.current?.abort(), [])
  async function start() {
    if (scan.current) {
      scan.current.abort()
      scan.current = null
      set({ cancelled: true })
      return
    }
    const controller = new AbortController()
    scan.current = controller
    set({ running: true })
    try {
      const response = await fetch(storageEndpoint, {
        method: 'POST',
        headers: storageHeaders,
        body: JSON.stringify({ action: 'history' }),
        signal: controller.signal,
      })
      if (!response.ok) throw Error()
      let buffer = '',
        result
      for await (const chunk of response.body.pipeThrough(new TextDecoderStream())) {
        controller.signal.throwIfAborted()
        const lines = (buffer + chunk).split('\n')
        buffer = lines.pop()
        for (const line of lines) {
          result = JSON.parse(line)
          if (!result.done) set({ ...result, running: true })
        }
      }
      controller.signal.throwIfAborted()
      if (!result?.done || buffer || result.checked !== result.total) throw Error()
      set({ ...result, time: new Date() })
    } catch {
      if (!controller.signal.aborted) set({ error: true })
    } finally {
      if (scan.current === controller) scan.current = null
    }
  }
  const { total, checked, skipped, running, done } = state
  return (
    <div className="vr-storage-history">
      <div>
        <div className="vr-storage-history-title">
          <MetricLabel label="historyInline" />
        </div>
        <div aria-live="polite" aria-atomic="true">
          {done && (!total || skipped < total) && (
            <strong>
              {state.count} {t(state.count === 1 ? 'historyFigure' : 'historyFigures')} ·{' '}
              {estimate(state)}
            </strong>
          )}
          <div className="vr-storage-help">
            {running
              ? t('historyScanning')
              : done
                ? t('historyRead')
                : t(
                    state.error ? 'historyError' : state.cancelled ? 'historyCancelled' : 'historyIntro',
                  )}
            {total != null && ` ${running ? checked : checked - skipped} / ${total}`}
            {done && ` · ${state.time.toLocaleTimeString(language, { hour12: false })}`}
          </div>
          {done && skipped > 0 && <div role="alert">{t('historySkipped').replace('#', skipped)}</div>}
        </div>
      </div>
      <button
        type="button"
        className="vr-defaults-selector"
        onClick={start}
        disabled={disabled && !running}
      >
        {t(running ? 'historyCancel' : done ? 'historyRefresh' : 'historyScan')}
      </button>
    </div>
  )
}

function StorageSettings({ session }) {
  const language = useLanguage()
  const [data, set] = useState(null),
    [busy, wait] = useState(false),
    [error, fail] = useState(false)
  const [confirm, ask] = useState(false)
  async function run(action) {
    if (busy) return
    wait(true)
    fail(false)
    ask(false)
    try {
      const r = await fetch(storageEndpoint, {
        cache: 'no-store',
        signal: AbortSignal.timeout(60000),
        headers: {
          ...(session && { 'x-dsh-visual-session': session }),
          ...(action && storageHeaders),
        },
        ...(action && { method: 'POST', body: JSON.stringify({ action }) }),
      })
      if (!r.ok) throw Error()
      set({ ...(await r.json()), progress: progressUsage() })
    } catch {
      fail(true)
    } finally {
      wait(false)
    }
  }
  const count = (n, unit = '条') => (n == null ? null : language === 'zh' ? n + ' ' + unit : n)
  return (
    <>
      <h3 className="vr-storage-title">{t('storageTitle')}</h3>
      <div className="vr-defaults-card vr-storage" aria-busy={busy}>
        {data ? (
          <>
            <div role="status" aria-atomic="true">
              <dl className="vr-storage-usage">
                <Metric label="storageInline" value={count(data.inline?.count, '张')} />
                <Metric label="storageFiles" value={count(data.records)} />
                <Metric label="storageProgress" value={count(data.progress?.count)} />
                <Metric label="storageSource" value={estimate(data.inline)} />
                <Metric label="storageUsed" value={storageSize(data.bytes)} />
                <Metric label="storageProgressSize" value={estimate(data.progress)} />
              </dl>
            </div>
            <div className="vr-storage-help">
              <div>{t(!session ? 'storageNoChat' : data.inline ? 'storageTip' : 'storageNoInline')}</div>
              {!data.progress && <div>{t('storageNoProgress')}</div>}
              <div>{t('storageCleanup')}</div>
              {(confirm || data.packed > 0) && <div>{t('storageDowngrade')}</div>}
            </div>
            <details className="vr-storage-details">
              <summary>{t('storageDetails')}</summary>
              <dl className="vr-storage-usage">
                {['packed', 'temporary', 'invalid', 'skipped'].map((label) => (
                  <Metric key={label} label={label} value={data[label]} />
                ))}
              </dl>
            </details>
          </>
        ) : (
          <div>{t('storageIntro')}</div>
        )}
        {error && <div role="alert">{t('storageError')}</div>}
        <div className="vr-storage-actions">
          <button className="vr-defaults-selector" disabled={busy} onClick={() => run()}>
            {t(busy ? 'storageBusy' : data ? 'storageRefresh' : 'storageRead')}
          </button>
          {data && (
            <button
              className="vr-defaults-selector"
              disabled={busy}
              onClick={() => (confirm ? run('compact') : ask(true))}
            >
              {t(confirm ? 'storageConfirm' : 'storageClean')}
            </button>
          )}
          {confirm && (
            <button className="vr-defaults-selector" disabled={busy} onClick={() => ask(false)}>
              {t('storageCancel')}
            </button>
          )}
          {!!data?.packed && (
            <button className="vr-defaults-selector" disabled={busy} onClick={() => run('restore')}>
              {t('storageRestore')}
            </button>
          )}
        </div>
        <HistoryUsage disabled={busy || confirm} />
      </div>
    </>
  )
}

export function GlobalPreferences({ sessions }) {
  useLanguage()
  const session = React.useSyncExternalStore(
    sessions.subscribe,
    () => Object.values(sessions.getSnapshot().byId).find((row) => row.retainedBy?.mainView > 0)?.id,
  )
  const { labels, tips, detailLabels, detailTips } = preferenceLabels()
  const { data, busy, error, sync } = usePreferences(null, true)
  return (
    <section className="vr-defaults">
      <h2>{t('preferences')}</h2>
      <h3>{t('global')}</h3>
      <div className="vr-defaults-card" aria-busy={busy}>
        <SettingsSelect
          title={t('visualPreference')}
          labels={labels}
          hints={tips}
          value={data?.global}
          busy={busy}
          onChange={(mode) => sync({ mode })}
        />
        <SettingsSelect
          title={t('detail')}
          labels={detailLabels}
          hints={detailTips}
          value={data?.globalDetail}
          busy={busy}
          onChange={(detail) => sync({ detail })}
        />
        <SettingsSelect
          title={t('appearance')}
          labels={{
            default: t('standardStyle'),
            academic: t('academic'),
            textbook: t('textbook'),
            infographic: t('infographic'),
            auto: t('autoStyle'),
          }}
          hints={{
            default: t('standardStyleTip'),
            academic: t('academicTip'),
            textbook: t('textbookTip'),
            infographic: t('infographicTip'),
            auto: t('autoStyleTip'),
          }}
          value={data?.appearance}
          busy={busy}
          onChange={(appearance) => sync({ appearance })}
        />
      </div>
      <div className="vr-defaults-note">{t('globalHint')}</div>
      {error && (
        <div role="alert">
          {t('syncError')}
          <button type="button" className="vr-defaults-selector" onClick={() => sync()}>
            {t('retry')}
          </button>
        </div>
      )}
      <StorageSettings key={session} session={session} />
    </section>
  )
}

function PreferenceMenu({ session, preset, caps }) {
  useLanguage()
  const { labels, tips, detailLabels, detailTips } = preferenceLabels()
  const webLabels = { off: t('offline'), auto: t('webAuto'), on: t('webOn') }
  const webTips = {
    off: t('offlineTip'),
    auto: t('webAutoTip'),
    on: t('webOnTip'),
  }

  const teaching = caps.adaptive

  const trigger = useRef(null)
  const [open, setOpen] = useState(false)
  const [global, setGlobal] = useState(!session)
  const { data, busy, error, sync } = usePreferences(session, global)
  // A save can finish after dismissal or after a different menu has been opened.
  const menuId = useRef(0)
  const close = useCallback(() => {
    menuId.current++
    setOpen(false)
  }, [])
  const local = open && !global && !!session
  const hasTools = caps.web || caps.files
  const access = useAccess(session, preset, local && hasTools)
  const learning = useLearning(session, data?.mode, local && teaching)

  const disabled = busy || !data
  const mode = global ? data?.global : (data?.override ?? 'inherit')
  const detail = global ? data?.globalDetail : (data?.overrideDetail ?? 'inherit')
  const items = [
    ...(caps.status === 'unknown'
      ? [
          {
            type: 'label',
            id: 'unknown',
            text: t(caps.unavailable ? 'presetUnavailable' : 'unknownPreset'),
          },
        ]
      : []),
    { type: 'label', id: 'scope', text: global ? t('globalVisual') : t('sessionVisual') },
    ...choices('mode', labels, mode, (mode) => sync({ mode }), {
      fallback: !global && data?.global,
      disabled,
      hints: local && teaching ? { ...tips, auto: t('studyTip') } : tips,
    }),
    { type: 'separator', id: 'more' },
    {
      id: 'detail',
      icon: <IconSlidersTwoOutlineRegular />,
      label: line(t('detail'), {
        note: detailLabels[global ? data?.globalDetail : data?.detail],
        hint: t('detailTip'),
      }),
      disabled,
      submenu: choices('detail', detailLabels, detail, (detail) => sync({ detail }), {
        fallback: !global && data?.globalDetail,
        hints: detailTips,
        disabled,
      }),
    },
  ]
  if (error)
    items.push({
      id: 'retry',
      label: t('syncError'),
      select: () => {
        sync()
      },
    })
  if (local && hasTools) {
    const { state, busy, error, sync } = access
    items.push({
      id: 'tools',
      icon: <IconGlobeOutlineRegular />,
      label: line(t('tools'), { note: error ? t('retry') : caps.web && webLabels[state?.web] }),
      disabled: busy && !state,
      select: () => {
        sync()
      },
      submenu: error
        ? undefined
        : [
            ...(caps.web
              ? [
                  { type: 'label', id: 'web', text: t('web') },
                  ...choices('web', webLabels, state?.web, (web) => sync({ ...state, web }), {
                    hints: webTips,
                    disabled: busy || !state,
                  }),
                ]
              : []),
            ...(caps.web && caps.files ? [{ type: 'separator', id: 'local' }] : []),
            ...(caps.files
              ? [
                  {
                    id: 'files',
                    label: line(t('read'), { checked: state?.files }),
                    disabled: busy || !state,
                    select: () => sync({ ...state, files: !state.files }),
                  },
                ]
              : []),
          ],
    })
  }
  if (local && teaching) {
    const { enabled, info, busy, error, sync } = learning
    items.push({
      id: 'learning',
      icon: <IconLightOutlineRegular />,
      label: line(t('adaptive'), {
        note: error ? t('retry') : enabled == null ? '' : enabled ? t('enabled') : t('off'),
      }),
      // Keep the native child menu mounted while clearing the record.
      disabled: busy && enabled == null,
      select: () => {
        sync()
      },
      submenu: error
        ? undefined
        : [
            ...choices(
              'learning',
              { enable: t('enabled'), disable: t('off') },
              enabled ? 'enable' : 'disable',
              sync,
              { disabled: busy },
            ),
            { type: 'separator', id: 'progress' },
            { type: 'label', id: 'status', text: info },
            ...(enabled
              ? [
                  { type: 'label', id: 'lifetime', text: t('lifetime') },
                  {
                    id: 'clear',
                    label: line(t('clear')),
                    disabled: busy,
                    select: () => sync('clear'),
                  },
                ]
              : []),
          ],
    })
  }
  if (session) {
    items.push(
      { type: 'separator', id: 'scope-divider' },
      {
        id: 'change-scope',
        icon: global ? <IconChevronLeftOutlineRegular /> : <IconSettingsOutlineRegular />,
        label: line(global ? t('returnSession') : t('global')),
        disabled: busy,
        select: () => {
          setGlobal(!global)
        },
      },
    )
  }
  async function choose(id) {
    const entry = items.flatMap((item) => item.submenu ?? [item]).find((item) => item.id === id)
    if (entry?.disabled || !entry?.select) return
    const current = menuId.current
    if ((await entry.select()) && current === menuId.current) {
      close()
      if (document.activeElement === document.body || document.activeElement?.closest('[role=menu]'))
        trigger.current?.focus({ preventScroll: true })
    }
  }
  return (
    <Menu
      open={open}
      items={items}
      selectedId={'mode-' + mode}
      onSelect={choose}
      onClose={close}
      side="top"
      portal
      listClassName="vr-preferences"
      submenuBackLabel={t('back')}
      anchor={
        <button
          type="button"
          ref={trigger}
          className="vr-mode"
          title={
            data
              ? t('visualTitle') + labels[data.mode] + t('answerTitle') + detailLabels[data.detail]
              : t('preferences')
          }
          aria-label={t('chatPreferences')}
          aria-haspopup="menu"
          aria-expanded={open}
          onClick={() => {
            if (open) return close()
            setGlobal(!session)
            setOpen(true)
            sync()
          }}
        >
          <PreferenceIcon />
          <span>{labels[data?.mode] || t('visuals')}</span>
          <IconChevronDownOutlineRegular className="vr-chevron" aria-hidden="true" />
        </button>
      }
    />
  )
}
