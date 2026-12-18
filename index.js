import { registerRepair } from './repair.js'
import { registerAccess } from './access.js'
import { visualGuidance } from './guidance.js'
import { createAdaptive, registerAdaptive, isLearningSession } from './adaptive.js'
import { preferences, registerVisual, supportsInline } from './preferences.js'
import { randomBytes } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { homedir } from 'node:os'
import { inlineParent, patchSpec, toolParameters } from './revisions.js'
import { validate, storedFigures, isId, kinds } from './spec.js'

export const name = 'dsh-visual-response'
export const inject = ['tools', 'systemPrompt']
export function createStore(root) {
  async function get(id) {
    if (!isId(id)) throw Error('Invalid visual id')
    const record = JSON.parse(await readFile(join(root, id + '.json'), 'utf8'))
    storedFigures(record.spec)
    return record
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
        parent = await get(args.previous)
        if (session !== parent.session) throw Error('Previous visual unavailable in this conversation')
        spec = patchSpec(parent.spec, args.patch)
      }
      spec.previous = parent.id
    } else {
      spec = validate(args)
      parent = spec.previous ? await get(spec.previous) : null
    }
    if (!editing && parent && (!session || session !== parent.session))
      throw Error('Previous visual unavailable in this conversation')
    const id = randomBytes(16).toString('hex')
    const version = (parent?.version ?? 0) + 1
    await mkdir(root, { recursive: true, mode: 0o700 })
    await writeFile(
      join(root, id + '.json'),
      JSON.stringify({ id, version, session, spec, ...(fromInline ? { fromInline: true } : {}) }),
      {
        flag: 'wx',
        mode: 0o600,
        signal,
      },
    )
    return { id, version }
  }
  return { get, save }
}
export function createTool(store) {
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
      'Use when explicitly requested, for custom programs or revisions. Otherwise embed built-ins (including sliders and playback) in a dsh-visual JSON fence without calling this tool. Arguments: title, type, optional controls, content (JSON string for structured types). Never invent data. Embed the returned id once in a dsh-visual fence.',
    async execute(args, exec) {
      return store.save(args, exec.agent?.session?.id, exec.signal, exec.agent?.session)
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
      presentationMeta: (args, v) => (isId(args?.previous) ? { ...v, previous: args.previous } : v),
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
  const store = createStore(root)
  const tool = createTool(store)
  const { current, active, available } = registerVisual(ctx, tool, prefs)
  registerAdaptive(ctx, tool, learning, active)
  registerRepair(ctx, active, current)
  const access = registerAccess(ctx, root, current)
  let capabilities
  let revision = 0
  const invalidate = () => {
    revision++
  }
  ctx.on('tools/change', invalidate, { global: true })
  ctx.on('system-prompt/change', invalidate, { global: true })
  ctx.inject(['connection'], (web) =>
    mountRoutes(web, store, prefs, learning, access, async (req) => {
      capabilities ??= import('./dist/capabilities.js').then(({ createCapabilities }) =>
        createCapabilities(ctx, available, supportsInline, () => revision),
      )
      return (await capabilities)(req)
    }),
  )
}
function mountRoutes(ctx, store, prefs, learning, access, capabilities) {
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
      route('tools', access.request, ['GET', 'POST']),
      route('learning', learning.request, ['GET', 'POST']),
      route('preferences', prefs.request, ['GET', 'POST']),
      route('record', async (req) => {
        try {
          const { id, version, spec, fromInline } = await store.get(
            new URL(req.url).searchParams.get('id'),
          )
          return Response.json(
            { id, version, spec, fromInline },
            { headers: { 'cache-control': 'no-store' } },
          )
        } catch {
          return new Response('Visual unavailable', { status: 404 })
        }
      }),
    ]
    for (const type of kinds)
      stops.push(
        route(
          type,
          async () =>
            new Response(await readFile(new URL('./dist/' + type + '.js', import.meta.url)), {
              headers: {
                'content-type': 'text/plain; charset=utf-8',
                'cache-control': 'private, no-cache',
                'x-content-type-options': 'nosniff',
              },
            }),
        ),
      )
    return async () => {
      for (const stop of stops.reverse()) await stop()
    }
  }, name + '.routes')
}
