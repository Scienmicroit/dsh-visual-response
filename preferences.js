import { turnScenes, ordinary, sceneText, illustration } from './scenes.js'
import { appearances } from './spec.js'
import { currentPreset } from './adaptive.js'
import { instructions, turnInstructions, turnLanguage } from './guidance.js'
import { createHash } from 'node:crypto'
import { readSetting, writeSetting } from './settings-file.js'
import { join } from 'node:path'

const modes = ['auto', 'rich', 'simple', 'off']
const details = ['auto', 'brief', 'normal', 'detailed']
export function preferences(root, onDisable) {
  const dir = join(root, 'preferences')
  function path(id) {
    if (id === null) return join(dir, 'default')
    if (typeof id !== 'string' || !id.trim() || id.length > 512) throw Error('Invalid session')
    return join(dir, createHash('sha256').update(id).digest('hex'))
  }
  // Tool discovery is synchronous. Reading these small files also picks up
  // changes made by a second DSH process sharing this profile.
  function read(file, choices, invalid = null) {
    try {
      const value = readSetting(file)
      return choices.includes(value) ? value : invalid
    } catch (e) {
      return e.code === 'ENOENT' ? null : invalid
    }
  }
  function get(id = null) {
    // Retain the existing visual files. Each setting inherits independently.
    const defaults = path(null)
    const current = id === null ? null : path(id)
    const global = read(defaults, modes, 'off') ?? 'auto'
    const override = current && read(current, modes, 'off')
    const globalDetail = read(defaults + '.detail', details) ?? 'auto'
    const overrideDetail = current && read(current + '.detail', details)
    return {
      global,
      override,
      mode: override ?? global,
      appearance: read(defaults + '.appearance', appearances) ?? 'default',
      globalDetail,
      overrideDetail,
      detail: overrideDetail ?? globalDetail,
    }
  }
  async function write(id, suffix, choices, value) {
    const file = path(id) + suffix
    if (id !== null && value === 'inherit') return writeSetting(file, null)
    if (!choices.includes(value)) throw Error('Invalid preference')
    await writeSetting(file, value)
  }
  async function set(id, mode) {
    await write(id, '', modes, mode)
    if (mode === 'off') onDisable?.(id)
    return get(id)
  }
  async function setDetail(id, detail) {
    await write(id, '.detail', details, detail)
    return get(id)
  }
  // Opt-out only. No performance or prompt data is stored in preferences.
  function learningEnabled(id) {
    return read(path(id) + '.learning', ['off'], 'off') === null
  }
  async function setLearning(id, enabled) {
    if (typeof enabled !== 'boolean') throw Error('Invalid learning preference')
    await writeSetting(path(id) + '.learning', enabled ? null : 'off')
  }
  async function request(req) {
    try {
      if (req.method === 'GET') {
        const params = new URL(req.url).searchParams
        return Response.json(get(params.get('session')), { headers: { 'cache-control': 'no-store' } })
      }
      if (
        req.method !== 'POST' ||
        req.headers.get('content-type')?.split(';')[0] !== 'application/json' ||
        req.headers.get('x-dsh-visual') !== 'preferences'
      )
        return new Response(null, { status: 403 })
      const body = await req.text()
      if (body.length > 2048) return new Response(null, { status: 413 })
      const data = JSON.parse(body)
      if (!Object.hasOwn(data, 'session') || Object.keys(data).length !== 2)
        throw Error('Expected session and a single preference')
      const headers = { 'cache-control': 'no-store' }
      if (data.session === null && Object.hasOwn(data, 'appearance')) {
        await write(null, '.appearance', appearances, data.appearance)
        return Response.json(get(), { headers })
      }
      if (Object.hasOwn(data, 'detail'))
        return Response.json(await setDetail(data.session, data.detail), { headers })
      if (Object.hasOwn(data, 'mode'))
        return Response.json(await set(data.session, data.mode), { headers })
      throw Error('Unknown preference')
    } catch {
      return new Response('Preference unavailable', { status: 400 })
    }
  }
  return { get, set, setDetail, request, learningEnabled, setLearning }
}

export const supportsInline = (preset) => ['visual-chat', 'visual-learning'].includes(preset)

export function registerVisual(ctx, tool, prefs) {
  let included = false,
    section = false
  const current = turnScenes(ctx)
  const setting = (scope) => {
    try {
      return prefs.get(scope?.session?.id ?? null)
    } catch {
      return { mode: 'off', detail: 'auto' }
    }
  }
  function inlineOnly(scope) {
    const preset = currentPreset(ctx, scope?.session?.id, scope)
    return section && supportsInline(preset) && ordinary(current(scope), preset === 'visual-learning')
  }
  // Inspect only a cold preset lease, never a live agent. Let DSH apply the real
  // tool registry and masks without mistaking our own off switch for a ban.
  const probes = new WeakSet()
  function available(key) {
    if (!key || key.session) throw Error('Expected a preset scope')
    probes.add(key)
    try {
      return included && ctx.tools?.get?.(tool.name, key) === tool
    } finally {
      probes.delete(key)
    }
  }
  const offersTool = (scope) =>
    probes.has(scope) || (setting(scope).mode !== 'off' && !inlineOnly(scope))
  // DSH reserves run_code for the PTC root. This tests a route, not a
  // permission grant: the host still owns the bindings and call guards.
  function route(scope) {
    if (inlineOnly(scope)) return 'inline'
    if (included && ctx.tools?.get?.(tool.name, scope) === tool) return 'direct'
    if (included && ctx.tools?.get?.('run_code', scope)) return 'ptc'
  }
  const active = (scope) => setting(scope).mode !== 'off' && !!route(scope)
  function register(name, target, method, arg) {
    if (typeof target?.[method] === 'function') {
      try {
        target[method](arg)
        return true
      } catch {}
    }
    ctx.logger?.warn?.('DSH Visual Response: unavailable ' + name)
    return false
  }
  included = register('tools.include', ctx.tools, 'include', {
    get: (name, scope) => (name === tool.name && offersTool(scope) ? tool : undefined),
    getAll: (scope) => (offersTool(scope) ? [tool] : []),
  })
  const presetOf = (scope) => currentPreset(ctx, scope?.session?.id, scope)
  let split = false
  function guidance(scope, preset) {
    const { mode, detail } = setting(scope)
    const path = route(scope)
    if (mode !== 'off' && (!path || (preset === 'minimal' && path !== 'direct'))) return ''
    return instructions(
      current(scope),
      preset,
      path === 'inline',
      tool.guidance.text,
      mode,
      detail,
      path === 'ptc',
      split && supportsInline(preset),
    )
  }
  function components(scope, preset) {
    const scene = current(scope)
    if (!scene) return ''
    const { mode, appearance } = setting(scope)
    if (mode === 'off') return ''
    const path = route(scope)
    if (!path) return ''
    const learning = preset === 'visual-learning'
    const compact = preset === 'minimal' || path === 'ptc'
    return [
      sceneText(scene, path === 'inline', learning, mode, compact),
      illustration(scene, mode, learning),
      turnLanguage(scene, mode),
      !scene.plain &&
        appearance &&
        appearance !== 'default' &&
        (appearance === 'auto'
          ? scene.english
            ? 'For each new figure choose top-level appearance: academic for analysis, textbook for teaching, infographic for comparisons.'
            : '新图卡顶层填写 appearance，按场景选择 academic（分析）、textbook（教学）或 infographic（对比）。'
          : scene.english
            ? 'On every new figure set top-level appearance to "' + appearance + '".'
            : '每张新图卡顶层填写 "appearance":"' + appearance + '"。'),
    ]
      .filter(Boolean)
      .join('\n')
  }
  const order = ctx.systemPrompt?.getSectionOrder?.(tool.guidance.order) ?? 0
  section = register('systemPrompt.section', ctx.systemPrompt, 'section', {
    name: 'tool:visualize',
    order,
    retirement: tool.guidance.retirement,
    text: ({ scope }) => {
      const preset = presetOf(scope)
      return preset === 'minimal' ? '' : guidance(scope, preset)
    },
  })
  // Keep the complete minimal persona intact. DSH delivers operational
  // settings through a separate context even with optional contexts off.
  if (typeof ctx.systemPrompt?.context === 'function')
    split = register('systemPrompt.context', ctx.systemPrompt, 'context', {
      name: 'dsh-visual-response.preferences',
      order,
      required: true,
      interpolate: false,
      text: ({ scope }) => {
        const preset = presetOf(scope)
        if (supportsInline(preset)) {
          const { mode, detail } = setting(scope)
          if (mode !== 'off' && !route(scope)) return ''
          return turnInstructions(current(scope), preset, mode, detail)
        }
        if (preset !== 'minimal') return ''
        const text = guidance(scope, 'minimal')
        return text && [text, components(scope, 'minimal')].filter(Boolean).join('\n')
      },
    })
  if (typeof ctx.systemPrompt?.context === 'function')
    register('systemPrompt.context', ctx.systemPrompt, 'context', {
      name: 'dsh-visual-response.components',
      order,
      interpolate: false,
      text: ({ scope }) => {
        const preset = presetOf(scope)
        return preset === 'minimal' ? '' : components(scope, preset)
      },
    })
  return { current, active, available, section, included }
}
