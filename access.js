import { createHash } from 'node:crypto'
import { readSetting, writeSetting } from './settings-file.js'
import { join } from 'node:path'
import { currentPreset } from './adaptive.js'

const presets = ['visual-chat', 'visual-learning']
const optional = ['web_search', 'web_fetch', 'read', 'read_image']
const safe = { web: 'off', files: false }
const valid = (value) =>
  value &&
  ['off', 'auto', 'on'].includes(value.web) &&
  typeof value.files === 'boolean' &&
  Object.keys(value).length === 2
export function accessSettings(root, presetFor) {
  const dir = join(root, 'preferences')
  const path = (id, preset) =>
    join(
      dir,
      createHash('sha256')
        .update(preset + '\0' + id)
        .digest('hex') + '.tools',
    )
  function settings(id, preset) {
    if (!presets.includes(preset) || !id) return safe
    try {
      const value = JSON.parse(readSetting(path(id, preset)))
      return valid(value) ? value : safe
    } catch (e) {
      return e.code === 'ENOENT' && preset === 'visual-chat' ? { web: 'auto', files: false } : safe
    }
  }
  async function request(req) {
    try {
      let id, value
      if (req.method === 'GET') id = new URL(req.url).searchParams.get('session')
      else {
        if (
          req.method !== 'POST' ||
          req.headers.get('x-dsh-visual') !== 'tools' ||
          req.headers.get('content-type')?.split(';')[0] !== 'application/json'
        )
          return new Response(null, { status: 403 })
        const body = await req.text()
        if (body.length > 2048) return new Response(null, { status: 413 })
        const data = JSON.parse(body)
        if (!valid(data.value) || Object.keys(data).length !== 2) throw Error()
        id = data.session
        value = data.value
      }
      if (typeof id !== 'string' || !id.trim() || id.length > 512) throw Error()
      const preset = presetFor(id)
      if (!presets.includes(preset)) return new Response(null, { status: 403 })
      if (value) await writeSetting(path(id, preset), JSON.stringify(value))
      return Response.json(settings(id, preset), { headers: { 'cache-control': 'no-store' } })
    } catch {
      return new Response('Invalid settings', { status: 400 })
    }
  }
  return { settings, request }
}

export function optionalDenied(setting, scene) {
  const web = !scene?.noWeb && (setting.web === 'on' || (setting.web === 'auto' && scene?.web))
  return optional.filter((name) => (name.startsWith('web_') ? !web : !setting.files))
}
// Apply a mask on the preset's inherited tools. Never add a capability to a
// standard agent, change host approval policy or bypass provider readiness.
export function registerAccess(ctx, root, current) {
  const { request, settings } = accessSettings(root, (id) => currentPreset(ctx, id))
  const masks = new Map()
  let guarded = false
  const presetOf = (agent) => agent?.session?.id && currentPreset(ctx, agent.session.id, agent)
  const deny = (agent) => {
    const preset = presetOf(agent)
    if (!presets.includes(preset)) return null
    if (!guarded) return optional
    return optionalDenied(settings(agent.session.id, preset), current(agent))
  }
  try {
    if (typeof ctx.tools?.guard === 'function') {
      ctx.tools.guard((exec) => {
        if (optional.includes(exec.name) && deny(exec.agent)?.includes(exec.name))
          return { reason: '当前会话未启用该能力。请根据已有材料作答。' }
      })
      guarded = true
    }
  } catch {
    guarded = false
  }
  if (!guarded)
    ctx.logger?.warn?.('DSH Visual Response: tools.guard unavailable, blocking optional tools.')
  function dispose(agent) {
    masks.get(agent)?.release()
    masks.delete(agent)
  }
  function refresh(agent) {
    const denied = deny(agent)
    const key = denied?.join(',')
    if (!key) {
      dispose(agent)
      return
    }
    if (masks.get(agent)?.key === key) return
    if (typeof agent.ctx?.tools?.restrict !== 'function') {
      if (!guarded) throw Error('DSH Visual Response: cannot enforce tool restrictions')
      return
    }
    const release = agent.ctx.tools.restrict({ deny: denied })
    dispose(agent)
    masks.set(agent, { key, release })
  }
  ctx.on('agent/created', ({ agent }) => refresh(agent), { global: true })
  ctx.on(
    'agent/inbox/claimed',
    ({ agent, message }) => {
      if (message.source?.kind === 'user') refresh(agent)
    },
    { global: true },
  )
  ctx.on('agent/disposed', ({ agent }) => dispose(agent), { global: true })
  ctx.effect(
    () => () => {
      for (const agent of masks.keys()) dispose(agent)
    },
    'dsh-visual-response: preset tool scope',
  )
  for (const a of ctx.get?.('agents')?.list?.() || []) refresh(a)
  // Some native providers register their usage instructions independently of
  // the registry. Suppress stale instructions for tools absent in this step.
  ctx.on('system-prompt/assemble', async (_, { scope, toolStep }, next) => {
    const a = await next()
    if (!presets.includes(presetOf(scope))) return a
    const disabled = (name) =>
      toolStep?.declarations
        ? !toolStep.declarations.some((t) => t.name === name)
        : !ctx.tools?.get?.(name, scope)
    const hidden = optional.filter(disabled).map((name) => 'tool:' + name)
    // DSH registers the computer-use manual separately from its tool.
    if (disabled('cua') && disabled('run_code')) hidden.push('computer-use:dsh-cua')
    return {
      ...a,
      sections: a.sections.map((s) => (hidden.includes(s.name) ? { ...s, text: '' } : s)),
    }
  })
  return { guarded, request: guarded ? request : () => new Response(null, { status: 503 }) }
}
