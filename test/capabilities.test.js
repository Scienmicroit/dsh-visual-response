import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createCapabilities } from '../capabilities.js'
import { registerVisual, supportsInline } from '../preferences.js'

const complete = '- name: "@deepseek-ai/dsh-persona"\n  config: { complete: true }'
function fixture() {
  let source
  const generations = new Map()
  const state = { documents: {}, blocked: new Set(), tools: new Set(), opened: 0, released: 0, reads: 0 }
  const registry = {
    resolve: async (id = 'standard') => ({ id }),
    async acquireScope(id) {
      state.opened++
      if (!generations.has(id)) generations.set(id, { id })
      return {
        key: generations.get(id),
        [Symbol.asyncDispose]() {
          state.released++
        },
      }
    },
    async readDocument(id) {
      state.reads++
      return { content: state.documents[id] ?? '[]' }
    },
  }
  const ctx = {
    get: (name) => (name === 'agentPresets' ? registry : null),
    tools: {
      include: (s) => {
        source = s
      },
      get(name, key) {
        if (state.blocked.has(key.id)) return
        return state.tools.has(name) || source.get(name, key)
      },
    },
    systemPrompt: { section() {}, context() {}, getSectionOrder: () => 1 },
  }
  const { available } = registerVisual(
    ctx,
    { name: 'visualize', guidance: {} },
    { get: () => ({ mode: 'off' }) },
  )
  const handle = createCapabilities(ctx, available, supportsInline, () => state.revision ?? 0)
  const read = async (id) => {
    const req = new Request('http://localhost/' + (id ? '?preset=' + encodeURIComponent(id) : ''))
    const res = await handle(req)
    assert.equal(res.headers.get('cache-control'), 'no-store')
    return res.json()
  }
  return { state, generations, ctx, registry, read }
}

test('PTC requires a mounted program registry and entry, minimal requires a usable operational context', async () => {
  const { state, read, ctx } = fixture()
  const declaration = '- name: "@deepseek-ai/dsh-tool-registry-ptc"'
  state.documents.ptc = state.documents.program = declaration
  state.documents.unmounted = declaration + '\n  disabled: true'
  state.documents.minimal = complete
  const entry = ctx.tools.get
  let running = false
  ctx.tools.get = (name, key) =>
    key.id === 'minimal' ? entry(name, key) : running && name === 'run_code'
  assert.equal((await read('ptc')).status, 'hidden')
  running = true
  const enabled = { status: 'enabled', web: false, files: false, adaptive: false }
  for (const id of ['ptc', 'program', 'minimal']) assert.deepEqual(await read(id), enabled)
  for (const id of ['unmounted', 'unrelated']) assert.equal((await read(id)).status, 'hidden')
  state.blocked.add('minimal')
  assert.equal((await read('minimal')).status, 'hidden')
  state.blocked.clear()
  delete ctx.systemPrompt.context
  assert.equal((await read('minimal')).status, 'hidden')
  assert.equal(state.opened, state.released)
})

test('button follows the preset, independent of a user disabling visuals', async () => {
  const { state, read, ctx, generations } = fixture()
  state.documents.chat = state.documents.learning = complete
  state.blocked.add('chat')
  assert.equal((await read()).status, 'enabled')
  assert.equal(ctx.tools.get('visualize', generations.get('standard')), undefined)
  assert.equal((await read('chat')).status, 'hidden')
  assert.equal((await read('learning')).status, 'hidden')
  for (const id of ['visual-chat', 'visual-learning']) {
    state.blocked.add(id)
    assert.deepEqual(await read(id), {
      status: 'enabled',
      web: false,
      files: false,
      adaptive: id === 'visual-learning',
    })
  }
  assert.equal(state.opened, state.released)
})

test('optional web and file controls follow individual capabilities', async () => {
  const { state, read } = fixture()
  state.tools.add('web_fetch')
  assert.deepEqual(await read('visual-chat'), {
    status: 'enabled',
    web: true,
    files: false,
    adaptive: false,
  })
  state.tools.clear()
  state.tools.add('read_image')
  assert.deepEqual(await read('visual-learning'), {
    status: 'enabled',
    web: false,
    files: true,
    adaptive: true,
  })
  assert.deepEqual(await read('standard'), {
    status: 'enabled',
    web: false,
    files: false,
    adaptive: false,
  })
})

test('unavailable host or uncertain declaration leaves a recovery path and no leaked lease', async () => {
  const { state, read, registry } = fixture()
  state.documents.bad = 'not: [valid'
  assert.equal((await read('bad')).status, 'unknown')
  registry.readDocument = async () => {
    throw Error('changing')
  }
  assert.equal((await read('replaced')).status, 'unknown')
  delete registry.acquireScope
  assert.equal((await read('legacy')).status, 'unknown')
  assert.equal(state.opened, state.released)
})

test('third party mode eligibility follows live restrictions and prompt groups, not names', async () => {
  const { state, read, registry } = fixture()
  state.documents.chat = '[]'
  assert.equal((await read('chat')).status, 'enabled')
  state.blocked.add('custom')
  assert.equal((await read('custom')).status, 'hidden')
  state.blocked.delete('custom')
  assert.equal((await read('custom')).status, 'enabled')
  const group =
    '- name: cordis:group\n  group: true\n  disabled: CONDITION\n  config:\n    ' +
    complete.replaceAll('\n', '\n    ')
  state.documents.static = group.replace('CONDITION', 'false')
  state.documents.disabled = group.replace('CONDITION', 'true')
  state.documents.dynamic = group.replace('CONDITION', '!!js "env.condition"')
  assert.equal((await read('static')).status, 'hidden')
  assert.equal((await read('disabled')).status, 'enabled')
  assert.equal((await read('dynamic')).status, 'unknown')
  registry.compositionInventory = async () => [
    { id: 'dynamic', rows: [{ moduleName: '@deepseek-ai/dsh-persona', enabled: false }] },
  ]
  assert.equal((await read('dynamic')).status, 'enabled')
  assert.equal(state.opened, state.released)
})

test('cache is bound to the mounted revision and invalidated on host changes', async () => {
  const { state, read, generations } = fixture()
  await read('custom')
  assert.equal((await read('custom')).status, 'enabled')
  assert.equal(state.reads, 1)
  state.documents.custom = complete
  generations.delete('custom')
  assert.equal((await read('custom')).status, 'hidden')
  state.documents.custom = '[]'
  state.revision = 1
  assert.equal((await read('custom')).status, 'enabled')
  assert.equal(state.reads, 3)
  assert.equal(state.opened, state.released)
})

test('agent-only web tools can be configured before the route is ready within the preset allowlist', async () => {
  const { state, read } = fixture()
  const plugins =
    '- name: "@deepseek-ai/dsh-tool-web"\n  config: {search: false}\n- name: "@deepseek-ai/dsh-tool-registry-native"\n  config: {allow: [visualize, web_fetch]}'
  state.documents['visual-chat'] = plugins
  state.documents['visual-learning'] = plugins.replace('web_fetch', 'web_search')
  assert.equal((await read('visual-chat')).web, true)
  assert.equal((await read('visual-learning')).web, false)
})
