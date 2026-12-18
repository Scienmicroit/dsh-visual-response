import React, { useMemo } from 'react'
import { useLanguage } from './locale.js'
import { zh, en, messagesFor } from './messages.js'

const keys = new Map([
  ['visual-chat', 'chat'],
  ['visual-learning', 'learning'],
])

// DSH's native picker only looks up built-in names. Project the two bundled
// rows into its read view. Never mutate a store, change an ID or persist a
// translation. Leave user-renamed presets and descriptions alone.
export function localizePresetState(snapshot, messages) {
  function translate(row) {
    const key = keys.get(row?.id)
    if (!key || row.name !== zh[key + 'Name']) return row
    const name = messages[key + 'Name'] ?? en[key + 'Name']
    const description =
      row.description === zh[key + 'Description']
        ? (messages[key + 'Description'] ?? en[key + 'Description'])
        : row.description
    return row.name === name && row.description === description ? row : { ...row, name, description }
  }
  const field = Array.isArray(snapshot?.options) ? 'options' : 'rows'
  if (!Array.isArray(snapshot?.[field])) return snapshot
  const rows = snapshot[field].map(translate)
  const error = snapshot.error
  const preset = translate(error?.preset)
  if (rows.every((r, i) => r === snapshot[field][i]) && preset === error?.preset) return snapshot
  return {
    ...snapshot,
    [field]: rows,
    ...(preset !== error?.preset ? { error: { ...error, preset } } : {}),
  }
}

function localized(Component, prop) {
  return function PresetLabels(props) {
    const language = useLanguage()
    const useNative = props[prop]
    const useLocalized = useMemo(() => {
      const cache = new WeakMap()
      return (select, ...rest) =>
        useNative(
          (state) => {
            if (!state || typeof state !== 'object') return select(state)
            if (!cache.has(state)) cache.set(state, localizePresetState(state, messagesFor(language)))
            return select(cache.get(state))
          },
          ...rest,
        )
    }, [useNative, language])
    return React.createElement(
      Component,
      typeof useNative === 'function' ? { ...props, [prop]: useLocalized } : props,
    )
  }
}

// Use normal slot priorities to delegate to DSH's own components, selectors
// and callbacks. Unload/reload with the original. If the contract changes or
// another plugin owns a higher-priority view, leave the host slot untouched.
const slots = [
  ['conversation.hero.agentPreset', undefined, 'useAgentPresetSeat'],
  ['conversation.input.left', 'agent-preset', 'useAgentPresetSeat'],
  ['conversation.session.header.actions', 'agent-preset', 'useAgentPresets'],
  ['settings.section', 'agent-presets', 'useAgentPresetSection'],
]
export function installPresetNames(ctx) {
  const host = ctx.slots
  if (!host.entries || !host.subscribe) return
  for (const [name, id, prop] of slots) {
    host.inject(name, () => {
      let original, release
      function refresh() {
        const matches = host.entries(name).filter((e) => e.options.id === id)
        const next = matches.find(
          (e) =>
            e.locale === 'settings.agentPreset' &&
            (e.options.priority ?? 0) === 0 &&
            typeof e.component === 'function' &&
            typeof e.inject === 'function' &&
            !e.children &&
            !e.store,
        )
        if (next === original) return
        release?.()
        release = undefined
        original = next
        if (!next || matches.some((e) => (e.options.priority ?? 0) < 0)) return
        // The settings sidebar enumerates every registration, including
        // lower-priority entries. A second registration duplicates its tab.
        // Decorate the existing view only where DSH exposes a writable entry.
        // Its controller, stored data, actions and navigation stay untouched.
        if (name === 'settings.section') {
          if (!Object.getOwnPropertyDescriptor(next, 'component')?.writable) return
          const native = next.component
          const view = localized(native, prop)
          next.component = view
          release = () => {
            if (next.component === view) next.component = native
          }
          return
        }
        release = host.register(
          { ...next.options, name, locale: next.locale, inject: next.inject, priority: -1 },
          localized(next.component, prop),
        )
      }
      refresh()
      const stop = host.subscribe(name, refresh)
      return () => {
        stop()
        release?.()
      }
    })
  }
}
