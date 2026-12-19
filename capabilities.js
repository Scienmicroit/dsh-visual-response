import { isMap, isSeq, parseDocument } from 'yaml'

const unknown = { status: 'unknown' }
const hidden = { status: 'hidden' }

// Read declarations supplied by the host. Never open a path from the client,
// evaluate a Cordis expression, assemble a model prompt or run a tool.
const persona = '@deepseek-ai/dsh-persona'
const web = '@deepseek-ai/dsh-tool-web'
const native = '@deepseek-ai/dsh-tool-registry-native'
const ptc = '@deepseek-ai/dsh-tool-registry-ptc'

async function readPolicy(content, presets, id) {
  if (typeof content !== 'string' || content.length > 512 * 1024) return null
  const doc = parseDocument(content, { schema: 'core', logLevel: 'silent' })
  if (doc.errors.length || !isSeq(doc.contents)) return null
  // Never expand aliases or interpret !!js. For conditional groups ask DSH
  // which plugin actually mounted, including disabled ancestor groups.
  let inventory, allow
  let complete = false
  let program = false
  const webTools = new Set()
  async function visit(entries, conditional, depth) {
    if (depth > 32 || !isSeq(entries)) throw Error('Invalid preset group')
    for (const entry of entries.items) {
      if (!isMap(entry)) throw Error('Invalid preset entry')
      const disabled = entry.get('disabled')
      if (disabled === true) continue
      const dynamic = conditional || (disabled !== undefined && disabled !== false)
      const name = entry.get('name')
      const config = entry.get('config')
      if (entry.get('group') === true || name === 'cordis:group') {
        await visit(config, dynamic, depth + 1)
        continue
      }
      if (![persona, web, native, ptc].includes(name)) continue
      if (dynamic) {
        inventory ??= await presets.compositionInventory?.()
        const rows = inventory
          ?.find((item) => item.id === id)
          ?.rows.filter(
            (row) => row.moduleName === name && (!entry.has('id') || row.entryId === entry.get('id')),
          )
        if (rows?.length !== 1 || typeof rows[0].enabled !== 'boolean') throw Error('Unknown condition')
        if (!rows[0].enabled) continue
      }
      if (config != null && !isMap(config)) throw Error('Unknown preset config')
      if (name === persona) {
        const flag = config?.get('complete')
        if (flag != null && typeof flag !== 'boolean') throw Error('Dynamic persona')
        if (flag) complete = true
      }
      // Web providers bind to an Agent only after its route becomes ready.
      // A cold lease can establish eligibility, not provider readiness.
      if (name === web) {
        if (config?.get('search') !== false) webTools.add('web_search')
        if (config?.get('fetch') !== false) webTools.add('web_fetch')
      }
      if (name === native && config?.has('allow')) {
        const names = config.get('allow')
        allow = new Set(isSeq(names) ? names.items.map((node) => node?.value) : [])
      }
      if (name === ptc) program = true
    }
  }
  await visit(doc.contents, false, 0)
  return { complete, program, web: !program && [...webTools].some((name) => !allow || allow.has(name)) }
}

export function createCapabilities(ctx, available, supportsInline, revision = () => 0, guarded = true) {
  // A replacement declaring the same id gets a new opaque key. Never retain
  // the lease, prompt, session or preference values in the cache.
  const cache = new WeakMap()
  async function policy(presets, id, key) {
    const generation = revision()
    const saved = cache.get(key)
    if (saved?.generation === generation && saved.until > Date.now()) return saved.flags
    const { content } = await presets.readDocument(id)
    const flags = await readPolicy(content, presets, id)
    if (flags && generation === revision())
      cache.set(key, { generation, flags, until: Date.now() + 30000 })
    return flags
  }
  async function inspect(preset) {
    const presets = ctx.get?.('agentPresets')
    if (!presets?.acquireScope || !presets.readDocument) return unknown
    const { id, broken } = await presets.resolve(preset)
    if (broken) return unknown
    const lease = await presets.acquireScope(id)
    try {
      const inline = supportsInline(id)
      const direct = available(lease.key)
      const has = (name) => !!ctx.tools.get(name, lease.key)
      if (!inline && !direct && !has('run_code')) return hidden
      const flags = await policy(presets, id, lease.key)
      if (!flags) return unknown
      // PTC exposes the program entry, not the names of its SDK bindings.
      // A full persona suppresses sections, but the built-in minimal preset
      // accepts our compact operational context when visualize is admitted.
      const indirect = flags.program && has('run_code')
      const runtime = id === 'minimal' && direct && !!ctx.systemPrompt?.context
      if ((!inline && !direct && !indirect) || (flags.complete && !runtime)) return hidden
      return {
        status: 'enabled',
        web: guarded && inline && (flags.web || has('web_search') || has('web_fetch')),
        files: guarded && inline && (has('read') || has('read_image')),
        adaptive: id === 'visual-learning',
      }
    } finally {
      await lease[Symbol.asyncDispose]()
    }
  }
  return async (req) => {
    const preset = new URL(req.url).searchParams.get('preset')
    if (preset !== null && (!preset.trim() || preset.length > 512))
      return new Response(null, { status: 400 })
    return Response.json(await inspect(preset ?? undefined).catch(() => unknown), {
      headers: { 'cache-control': 'no-store' },
    })
  }
}
