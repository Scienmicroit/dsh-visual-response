import React, { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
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
  IconThinkOutlineRegular,
  IconGlobeOutlineRegular,
  IconLightOutlineRegular,
  IconSettingsOutlineRegular,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import { effortSettings, changeEffort } from './effort.js'
import { useLearning } from './learning.jsx'
import { useAccess } from './access.jsx'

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

const icons = {
  inherit: IconFollowsystemOutlineRegular,
  auto: IconEnhanceOutlineRegular,
  rich: IconLayersOutlineRegular,
  simple: IconFlatListOutlineRegular,
  off: IconEyeOffOutlineRegular,
}
const webLabels = { off: '不联网', auto: '按需联网', on: '可联网' }
const webTips = {
  off: '不提供网页搜索和抓取',
  auto: '仅在要求查证、最新信息或提供链接时开放网页工具',
  on: '由模型判断是否搜索或读取网页',
}

// Menu supplies the checkmark on primary rows. Its portalled submenus take a custom label.
function line(text, { note, hint, checked, primary } = {}) {
  return (
    <span className="vr-menu-line" title={hint} data-checked={checked}>
      <span>{text}</span>
      {note && <small>{note}</small>}
      {checked && !primary && <IconCheckOutlineRegular aria-hidden="true" />}
      {checked && <span className="vr-menu-sr">已选中</span>}
    </span>
  )
}

function choices(group, labels, selected, select, { fallback, hints, disabled } = {}) {
  const primary = group === 'mode'
  return Object.entries(fallback ? { inherit: '跟随全局', ...labels } : labels).map(([key, text]) => {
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

function useEffort(directory) {
  const state = useSyncExternalStore(
    useCallback((cb) => directory?.store.subscribe(cb) ?? (() => {}), [directory]),
    () => directory?.store.getSnapshot(),
  )
  const [error, fail] = useState(false)
  const info = state && effortSettings(state)
  if (!info) return null
  return {
    ...info,
    error,
    busy: !!state.pending || state.status === 'loading',
    async select(value) {
      fail(false)
      try {
        if (await changeEffort(directory, state.current, value)) return true
      } catch {
        // Leave the menu open to let the user retry the native model switch.
      }
      fail(true)
    },
  }
}

export function Modes({ session = null, sessionId, useSessions = noSessions, directory }) {
  const preset = useSessions((state) => state.byId[sessionId ?? session]?.projectionValues?.agentPreset)
  const teaching = preset === 'visual-learning'
  const running = useSessions((state) => state.byId[sessionId ?? session]?.running)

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
  const effort = useEffort(local ? directory : null)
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
      if (serial === seq.current) fail('偏好未同步，请重试。')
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
    { type: 'label', id: 'scope', text: global ? '全局默认 · 配图偏好' : '当前会话 · 配图偏好' },
    ...choices('mode', labels, mode, (mode) => sync({ mode }), {
      fallback: !global && data?.global,
      disabled,
      hints:
        local && teaching ? { ...tips, auto: '按知识点穿插图解，结合所附课件，可配交互演示' } : tips,
    }),
    { type: 'separator', id: 'more' },
    {
      id: 'detail',
      icon: <IconSlidersTwoOutlineRegular />,
      label: line('回答详尽度', {
        note: detailLabels[global ? data?.globalDetail : data?.detail],
        hint: '控制正文深度，与推理强度独立',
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
      label: error,
      select: () => {
        sync()
      },
    })
  if (effort) {
    items.push({
      id: 'effort',
      icon: <IconThinkOutlineRegular />,
      label: line('推理强度', {
        note: effort.options[effort.value],
        hint: running ? '请等待本轮回答结束' : effort.model,
      }),
      disabled: running || effort.busy,
      submenu: [
        {
          type: 'label',
          id: 'model',
          text: effort.error ? '切换失败，请重试' : '同步更新 DSH 新会话默认档位',
        },
        ...choices('effort', effort.options, effort.value, effort.select, {
          disabled: running || effort.busy,
        }),
      ],
    })
  }
  if (local && hasTools) {
    const { state, busy, error, sync } = access
    items.push({
      id: 'tools',
      icon: <IconGlobeOutlineRegular />,
      label: line('本会话工具', { note: error ? '重试' : webLabels[state?.web] }),
      disabled: busy && !state,
      select: () => {
        sync()
      },
      submenu: error
        ? undefined
        : [
            { type: 'label', id: 'web', text: '网页查询 · 受 DSH 权限限制' },
            ...choices('web', webLabels, state?.web, (web) => sync({ ...state, web }), {
              hints: webTips,
              disabled: busy || !state,
            }),
            { type: 'separator', id: 'local' },
            {
              id: 'files',
              label: line('只读文件和图片', { checked: state?.files }),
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
      label: line('自适应讲解', {
        note: error ? '重试' : enabled == null ? '' : enabled ? '开启' : '关闭',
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
              { enable: '开启', disable: '关闭' },
              enabled ? 'enable' : 'disable',
              sync,
              { disabled: busy },
            ),
            { type: 'separator', id: 'progress' },
            { type: 'label', id: 'status', text: info },
            ...(enabled
              ? [
                  { type: 'label', id: 'lifetime', text: '仅本次会话，30 分钟无活动后失效' },
                  {
                    id: 'clear',
                    label: line('清除讲解记录'),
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
        label: line(global ? '返回当前会话' : '全局默认'),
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
      submenuBackLabel="返回"
      anchor={
        <button
          type="button"
          ref={trigger}
          className="vr-mode"
          title={
            data ? '配图 · ' + labels[data.mode] + '　回答 · ' + detailLabels[data.detail] : '可视化偏好'
          }
          aria-label="会话可视化偏好"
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
          <span>{labels[data?.mode] || '可视化'}</span>
          <IconChevronDownOutlineRegular className="vr-chevron" aria-hidden="true" />
        </button>
      }
    />
  )
}
