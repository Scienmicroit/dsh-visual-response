// One source of truth: the same directory used by DSH's model menu and /model.
// No effort is inferred from visual preferences or persisted by this plugin.
export function modelDirectory(ctx, session) {
  if (!session) return
  try {
    const child = ctx.sessions?.subagentAddress?.(session)
    if (child && child.mode !== 'continuable') return
    return ctx.get?.('modelDirectories')?.directoryFor(session)
  } catch {
    // Older clients and a workspace without a live session lack a model seat.
    return undefined
  }
}

export function effortSettings(state) {
  const { current, groups } = state
  if (!current || !state.routable) return
  const entry = groups.find((g) => g.id === current.provider)?.models.find((m) => m.id === current.model)
  if (!entry?.reasoning) return
  const levels = entry.reasoning.efforts.filter(
    (e) =>
      e.id !== 'off' ||
      entry.reasoning.defaultEffort === 'off' ||
      !['deepseek-account', 'deepseek-official'].includes(current.provider),
  )
  if (!levels.length) return
  const options = Object.fromEntries(levels.map((l) => [l.id, l.name || l.id]))
  if (entry.reasoning.defaultEffort === undefined) options[''] = '模型默认'
  return {
    options,
    value: current.reasoningEffort ?? entry.reasoning.defaultEffort ?? '',
    model: entry.name,
  }
}
export async function changeEffort(directory, expected, value) {
  const state = directory.store.getSnapshot()
  const settings = effortSettings(state)
  if (
    !settings ||
    state.current !== expected ||
    !Object.hasOwn(settings.options, value) ||
    state.pending
  )
    return false
  if (settings.value === value) return true
  const { provider, model } = state.current
  const result = await directory.select({
    provider,
    model,
    ...(value ? { reasoningEffort: value } : {}),
  })
  return !!result?.ok
}
