import { turnScenes, ordinary, sceneText, illustration } from './scenes.js'
import { currentPreset, isLearningSession } from './adaptive.js'
import { instructions, turnLanguage } from './guidance.js'
import { createHash, randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { mkdir, writeFile, rename, unlink } from 'node:fs/promises'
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
  function read(file, choices) {
    try {
      const value = readFileSync(file, 'utf8')
      return choices.includes(value) ? value : null
    } catch (e) {
      if (e.code === 'ENOENT') return null
      throw e
    }
  }
  function get(id = null) {
    // Retain the existing visual files. Each setting inherits independently.
    const defaults = path(null)
    const current = id === null ? null : path(id)
    const global = read(defaults, modes) ?? 'auto'
    const override = current && read(current, modes)
    const globalDetail = read(defaults + '.detail', details) ?? 'auto'
    const overrideDetail = current && read(current + '.detail', details)
    return {
      global,
      override,
      mode: override ?? global,
      globalDetail,
      overrideDetail,
      detail: overrideDetail ?? globalDetail,
    }
  }
  async function write(id, suffix, choices, value) {
    const file = path(id) + suffix
    if (id !== null && value === 'inherit') {
      try {
        await unlink(file)
      } catch (e) {
        if (e.code !== 'ENOENT') throw e
      }
    } else {
      if (!choices.includes(value)) throw Error('Invalid preference')
      await mkdir(dir, { recursive: true, mode: 0o700 })
      const temp = file + '.' + randomUUID()
      await writeFile(temp, value, { flag: 'wx', mode: 0o600 })
      try {
        await rename(temp, file)
      } finally {
        await unlink(temp).catch(() => {})
      }
    }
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
    try {
      return readFileSync(path(id) + '.learning', 'utf8') !== 'off'
    } catch (e) {
      if (e.code === 'ENOENT') return true
      throw e
    }
  }
  async function setLearning(id, enabled) {
    const file = path(id) + '.learning'
    if (enabled) {
      try {
        await unlink(file)
      } catch (e) {
        if (e.code !== 'ENOENT') throw e
      }
    } else {
      await mkdir(dir, { recursive: true, mode: 0o700 })
      try {
        await writeFile(file, 'off', { flag: 'wx', mode: 0o600 })
      } catch (e) {
        if (e.code !== 'EEXIST') throw e
      }
    }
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

export function registerVisual(ctx, tool, prefs) {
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
    return (
      ['visual-chat', 'visual-learning'].includes(preset) &&
      ordinary(current(scope), preset === 'visual-learning')
    )
  }
  const offersTool = (scope) => setting(scope).mode !== 'off' && !inlineOnly(scope)
  const active = (scope) =>
    setting(scope).mode !== 'off' && (inlineOnly(scope) || ctx.tools.get(tool.name, scope) === tool)
  ctx.tools.include({
    get: (name, scope) => (name === tool.name && offersTool(scope) ? tool : undefined),
    getAll: (scope) => (offersTool(scope) ? [tool] : []),
  })
  ctx.systemPrompt.section({
    name: 'tool:visualize',
    order: ctx.systemPrompt.getSectionOrder(tool.guidance.order),
    retirement: tool.guidance.retirement,
    text: ({ scope }) => {
      const { mode, detail } = setting(scope)
      if (mode !== 'off' && !active(scope)) return ''
      const preset = currentPreset(ctx, scope?.session?.id, scope)
      return instructions(current(scope), preset, inlineOnly(scope), tool.guidance.text, mode, detail)
    },
  })
  ctx.systemPrompt.context?.({
    name: 'dsh-visual-response.components',
    order: ctx.systemPrompt.getSectionOrder(tool.guidance.order),
    interpolate: false,
    text: ({ scope }) => {
      const scene = current(scope)
      if (!scene || !active(scope)) return ''
      const learning = isLearningSession(ctx, scope?.session?.id, scope)
      const { mode } = setting(scope)
      return [
        sceneText(scene, inlineOnly(scope), learning, mode),
        illustration(scene, mode, learning),
        turnLanguage(scene, mode),
      ]
        .filter(Boolean)
        .join('\n')
    },
  })
  return { current, active }
}
