import { protectRecord, recoverRecord, readRecord, writeRecord, storageRoute } from './records.js'
import { diagnosis } from './ui/diagnostics.js'
import { registerRepair } from './repair.js'
import { registerAccess } from './access.js'
import { visualGuidance } from './guidance.js'
import { createAdaptive, registerAdaptive, isLearningSession } from './adaptive.js'
import { preferences, registerVisual, supportsInline } from './preferences.js'
import { randomBytes } from 'node:crypto'
import { readFile, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { homedir } from 'node:os'
import { inlineParent, patchSpec, toolParameters } from './revisions.js'
import { validate, isId, kinds } from './spec.js'

export const name = 'dsh-visual-response'
export const inject = ['tools', 'systemPrompt']
export function createStore(root, ctx) {
  // DSH requires a lossless JSON tool result. Hand off the snapshot separately
  // to presentationMeta, even when the host has cloned the result.
  const snapshots = new Map()
  async function get(id, session) {
    try {
      return await readRecord(root, id)
    } catch (e) {
      if (
        session &&
        isId(id) &&
        ['ENOENT', 'size', 'metadata', 'json', 'schema', 'checksum', 'archive'].includes(e.code)
      ) {
        try {
          return await recoverRecord(root, id, ctx, session)
        } catch {}
      }
      throw e
    }
  }
  async function save(args, session, signal, context, fromInline = false) {
    const editing = Object.hasOwn(args, 'patch')
    let spec, parent
    if (editing) {
      const inline = Object.hasOwn(args, 'previousTitle')
      if (!session || Object.keys(args).length !== 2 || (!inline && !isId(args.previous)))
        throw Error('Patch requires exactly one previous id or previousTitle')
      if (inline) {
        if (context?.id !== session) throw Error('Invalid revision scope')
        const original = inlineParent(context, args.previousTitle)
        spec = patchSpec(original, args.patch)
        parent = await save(original, session, signal, undefined, true)
      } else {
        parent = await get(args.previous, session)
        if (session !== parent.session) throw Error('Previous visual unavailable in this conversation')
        spec = patchSpec(parent.spec, args.patch)
      }
      spec.previous = parent.id
    } else {
      spec = validate(args)
      parent = spec.previous ? await get(spec.previous, session) : null
    }
    if (!editing && parent && (!session || session !== parent.session))
      throw Error('Previous visual unavailable in this conversation')
    const id = randomBytes(16).toString('hex')
    const version = (parent?.version ?? 0) + 1
    const record = { id, version, session, spec, ...(fromInline ? { fromInline: true } : {}) }
    const raw = await writeRecord(root, record, signal)
    const result = { id, version }
    if (session) {
      try {
        const snapshot = await protectRecord(root, record, raw)
        if (snapshot) {
          snapshots.set(id, snapshot)
          if (snapshots.size > 32) snapshots.delete(snapshots.keys().next().value)
        }
      } catch {
        ctx?.logger?.warn?.('DSH Visual Response: recovery copy unavailable')
      }
    }
    return result
  }
  function takeSnapshot(id) {
    const snapshot = snapshots.get(id)
    snapshots.delete(id)
    return snapshot ? { snapshot } : {}
  }
  return { get, save, takeSnapshot, storage: storageRoute(root, ctx) }
}
export function createTool(store, prefs) {
  return {
    name: 'visualize',
    host: 'independent',
    parameters: toolParameters,
    guidance: {
      order: 'TOOL_REPORT',
      text: visualGuidance,
      retirement:
        'The visualize tool is unavailable. Its inline visualization guidance no longer applies.',
    },
    description:
      'Use when explicitly requested, for custom HTML/SVG programs or revisions. Otherwise embed built-ins (including sliders and playback) in a dsh-visual JSON fence without calling this tool. Arguments: title, type, optional controls, content (JSON string for structured types). Never invent data. Embed the returned id once in a dsh-visual fence.',
    async execute(args, exec) {
      try {
        if (prefs && !args.previous && args.patch === undefined && args.appearance === undefined) {
          const { appearance } = prefs.get()
          if (appearance !== 'default') args = { ...args, appearance }
        }
        return await store.save(args, exec.agent?.session?.id, exec.signal, exec.agent?.session)
      } catch (error) {
        if (error.code || exec.signal?.aborted || args.patch !== undefined || args.previous) throw error
        throw Error(diagnosis(error, args.language === 'en', true))
      }
    },
    output: {
      schema: {
        type: 'object',
        properties: { id: { type: 'string' }, version: { type: 'integer' } },
        required: ['id', 'version'],
        additionalProperties: false,
      },
      render: (args, v) => [
        {
          type: 'text',
          text:
            args?.language === 'en'
              ? 'Visual v' +
                v.version +
                ' saved. Embed this fence once near the relevant explanation. No further preview or verification call is needed.\n```dsh-visual\n' +
                v.id +
                '\n```'
              : '已保存对话卡片 v' +
                v.version +
                '。本图已可嵌入，无需再调用工具预览或检查。将以下三行原样插在相关段落一次，说明图中要点。\n```dsh-visual\n' +
                v.id +
                '\n```',
        },
      ],
      presentationMeta: (args, v) => ({
        id: v.id,
        version: v.version,
        ...(isId(args?.previous) ? { previous: args.previous } : {}),
        ...store.takeSnapshot?.(v.id),
      }),
    },
    presentCall: (args) => ({
      card: 'generic',
      title: typeof args?.title === 'string' ? args.title : 'DSH Visual Response',
      rawInput: args,
    }),
  }
}
export function apply(ctx) {
  const root = join(process.env.DSH_HOME || join(homedir(), '.dsh'), name)
  const prefs = preferences(root, (id) => learning.clear(id))
  const learning = createAdaptive(prefs, Date.now, (id) => isLearningSession(ctx, id))
  const store = createStore(root, ctx)
  const tool = createTool(store, prefs)
  const reported = new Map()
  // Only fixed diagnostics. No user prompts, record identifiers or contents.
  function diagnostic(code) {
    if (Date.now() - (reported.get(code) ?? 0) < 30000) return
    reported.set(code, Date.now())
    ctx.logger?.warn?.('DSH Visual Response: ' + code)
  }
  function feature(label, setup, fallback) {
    try {
      return setup()
    } catch {
      ctx.logger?.warn?.('DSH Visual Response: unavailable ' + label)
      return fallback
    }
  }
  const disabled = () => false
  const { current, active, available, section } = feature(
    'guidance',
    () => registerVisual(ctx, tool, prefs),
    { current: () => null, active: disabled, available: disabled, section: false },
  )
  const access = feature('tool restrictions', () => registerAccess(ctx, root, current), {
    guarded: false,
    request: () => new Response(null, { status: 503 }),
  })
  feature('learning', () =>
    registerAdaptive(ctx, tool, learning, (scope) => active(scope) && !current(scope)?.writing),
  )
  feature('repair', () => registerRepair(ctx, active, current, store.get, diagnostic))
  let revision = 0
  const invalidate = () => {
    revision++
  }
  for (const event of ['tools/change', 'system-prompt/change'])
    feature(event, () => ctx.on?.(event, invalidate, { global: true }))
  const capabilities = capabilityRoute(
    async (retry) => {
      const url = new URL('./dist/capabilities.js', import.meta.url)
      if (retry) {
        // Node can remember a failed module evaluation. Only change its URL
        // when retrying, and reuse it for the same unchanged file.
        const { mtimeMs } = await stat(url)
        url.searchParams.set('revision', String(mtimeMs))
      }
      const { createCapabilities } = await import(url.href)
      return createCapabilities(
        ctx,
        available,
        section ? supportsInline : disabled,
        () => revision,
        access.guarded,
      )
    },
    () =>
      ctx.logger?.warn?.(
        'DSH Visual Response: 模式检测加载失败，请检查插件安装。Preset detection failed to load. Check the plugin installation.',
      ),
  )
  // Only expose routes through DSH's authenticated connection. No standalone listener.
  feature('connection', () =>
    ctx.inject(['connection'], (web) =>
      feature('routes', () =>
        mountRoutes(web, store, prefs, learning, access, capabilities, diagnostic),
      ),
    ),
  )
}

// Deduplicate concurrent loads. A single failed request to a working handler
// must not invalidate the module or change permissions.
export function capabilityRoute(load, warn, now = Date.now) {
  let handler,
    pending,
    failures = 0,
    retryAt = 0
  async function init() {
    try {
      const next = await load(failures > 0)
      if (typeof next !== 'function') throw Error('Invalid capabilities handler')
      handler = next
    } catch {
      retryAt = now() + [500, 2000, 10000][Math.min(failures++, 2)]
      warn?.()
    } finally {
      pending = undefined
    }
  }
  return async (req) => {
    if (!handler && now() >= retryAt) await (pending ??= Promise.resolve().then(init))
    if (handler) return handler(req)
    return Response.json(
      { status: 'unknown', unavailable: true },
      { headers: { 'cache-control': 'no-store' } },
    )
  }
}
function mountRoutes(ctx, store, prefs, learning, access, capabilities, diagnostic) {
  function unavailable(category, status, detail = category) {
    diagnostic('load-' + detail)
    return new Response('Visual unavailable', {
      status,
      headers: { 'cache-control': 'no-store', 'x-visual-error': category },
    })
  }
  const route = (path, fetch, methods = ['GET']) =>
    ctx.connection.fetch.register({
      path: '/api/' + name + '/' + path,
      methods,
      requestBody: 'buffered',
      fetch,
    })
  ctx.effect(() => {
    const stops = [
      route('capabilities', capabilities),
      route('storage', store.storage, ['GET', 'POST']),
      route('tools', access.request, ['GET', 'POST']),
      route('learning', learning.request, ['GET', 'POST']),
      route('preferences', prefs.request, ['GET', 'POST']),
      route('record', async (req) => {
        try {
          const { id, version, spec, fromInline, recovered } = await store.get(
            new URL(req.url).searchParams.get('id'),
            req.headers.get('x-dsh-visual-session'),
          )
          return Response.json(
            { id, version, spec, fromInline, recovered },
            { headers: { 'cache-control': 'no-store' } },
          )
        } catch (e) {
          if (e.code === 'ENOENT' || e.code === 'invalidId') return unavailable('missing', 404)
          if (['size', 'metadata', 'json', 'schema', 'checksum', 'archive'].includes(e.code))
            return unavailable('damaged', 422, e.code)
          return unavailable('storage', 503)
        }
      }),
    ]
    for (const type of kinds)
      stops.push(
        route(type, async () => {
          try {
            return new Response(await readFile(new URL('./dist/' + type + '.js', import.meta.url)), {
              headers: {
                'content-type': 'text/plain; charset=utf-8',
                'cache-control': 'private, no-cache',
                'x-content-type-options': 'nosniff',
              },
            })
          } catch {
            return unavailable('bundle', 503)
          }
        }),
      )
    return async () => {
      for (const stop of stops.reverse()) await stop()
    }
  }, name + '.routes')
}
