import { useLanguage, t } from './locale.js'
import React, { useCallback, useEffect, useRef, useState } from 'react'
import {
  Menu,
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

const endpoint = '/api/dsh-visual-response/preferences'
const changes = new EventTarget()
const noSessions = () => null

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

export function Modes({ session = null, sessionId, useSessions = noSessions }) {
  useLanguage()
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
  const webLabels = { off: t('offline'), auto: t('webAuto'), on: t('webOn') }
  const webTips = {
    off: t('offlineTip'),
    auto: t('webAutoTip'),
    on: t('webOnTip'),
  }

  const preset = useSessions((state) => state.byId[sessionId ?? session]?.projectionValues?.agentPreset)
  const teaching = preset === 'visual-learning'

  const [data, update] = useState(null),
    [busy, wait] = useState(false),
    [error, fail] = useState('')

  const trigger = useRef(null)
  const seq = useRef(0)
  const writing = useRef(false)
  const [open, setOpen] = useState(false)
  const [global, setGlobal] = useState(!session)
  // A save can finish after dismissal or after a different menu has been opened.
  const menuId = useRef(0)
  const close = useCallback(() => {
    menuId.current++
    setOpen(false)
  }, [])
  const local = open && !global && !!session
  const hasTools = teaching || preset === 'visual-chat'
  const access = useAccess(session, preset, local && hasTools)
  const learning = useLearning(session, data?.mode, local && teaching)

  async function sync(change) {
    if (writing.current) return
    writing.current = !!change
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
    close()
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
  }, [session, close])
  const disabled = busy || !data
  const mode = global ? data?.global : (data?.override ?? 'inherit')
  const detail = global ? data?.globalDetail : (data?.overrideDetail ?? 'inherit')
  const items = [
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
      label: line(t('tools'), { note: error ? t('retry') : webLabels[state?.web] }),
      disabled: busy && !state,
      select: () => {
        sync()
      },
      submenu: error
        ? undefined
        : [
            { type: 'label', id: 'web', text: t('web') },
            ...choices('web', webLabels, state?.web, (web) => sync({ ...state, web }), {
              hints: webTips,
              disabled: busy || !state,
            }),
            { type: 'separator', id: 'local' },
            {
              id: 'files',
              label: line(t('read'), { checked: state?.files }),
              disabled: busy || !state,
              select: () => sync({ ...state, files: !state.files }),
            },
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
          <svg
            viewBox="0 0 24 24"
            width="16"
            height="16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            aria-hidden="true"
          >
            <path d="M3 4v16h18M6 14l5-6 4 5 6-8" />
          </svg>
          <span>{labels[data?.mode] || t('visuals')}</span>
          <IconChevronDownOutlineRegular className="vr-chevron" aria-hidden="true" />
        </button>
      }
    />
  )
}
