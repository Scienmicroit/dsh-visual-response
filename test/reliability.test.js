import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm, readdir, writeFile, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { apply, createStore } from '../index.js'
import { writeRecord, maxRecordBytes } from '../records.js'
import { diagramBudget } from '../ui/mermaid.js'
import { pngBlob } from '../ui/export.js'
import { progressUsage, progressWriter, saveProgress, readProgress } from '../ui/progress.js'
const spec = { type: 'formula', title: 'a', content: 'x+1' }
async function area(t) {
  const root = await mkdtemp(join(tmpdir(), 'vr-store-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  return root
}
test('atomic immutable record, abort, legacy metadata, altered content and bounded reads', async (t) => {
  const root = await area(t)
  const db = createStore(root)
  const first = await db.save(spec, 'alpha')
  const file = join(root, first.id + '.json')
  const record = await db.get(first.id)
  await assert.rejects(writeRecord(root, record), { code: 'EEXIST' })
  await assert.rejects(db.save(spec, 'alpha', AbortSignal.abort()))
  assert.deepEqual(await readdir(root), [first.id + '.json'])
  const original = JSON.parse(await readFile(file))
  original.spec.title = 'changed'
  await writeFile(file, JSON.stringify(original))
  await assert.rejects(db.get(first.id), { code: 'checksum' })
  for (const x of [{ version: '1' }, { id: 'x' }, { session: {} }, { version: 2 }, { fromInline: 1 }]) {
    await writeFile(file, JSON.stringify({ ...record, ...x }))
    await assert.rejects(db.get(first.id), { code: 'metadata' })
  }
  await writeFile(file, Buffer.alloc(maxRecordBytes + 1))
  await assert.rejects(db.get(first.id), { code: 'size' })
})
test('optional API failures do not crash the plugin or open web and file permissions', () => {
  for (const omit of ['guard', 'include', 'section', 'context', 'on', 'inject']) {
    const issues = [],
      handlers = {}
    let tool, denied
    const ctx = {
      logger: { warn: (x) => issues.push(x) },
      get: (k) => (k === 'agentPresets' ? { presetForSession: () => 'visual-learning' } : undefined),
      tools: {
        guard() {},
        include(x) {
          tool = x
        },
      },
      systemPrompt: { section() {}, context() {}, getSectionOrder: () => 1 },
      on: (n, f) => (handlers[n] = f),
      effect: () => {},
      inject: () => {},
    }
    for (const target of [ctx, ctx.tools, ctx.systemPrompt]) delete target[omit]
    assert.doesNotThrow(() => apply(ctx))
    if (omit === 'guard') {
      handlers['agent/created']({
        agent: {
          session: { id: 'v' },
          ctx: {
            tools: {
              restrict: ({ deny }) => {
                denied = deny
                return () => {}
              },
            },
          },
        },
      })
      assert.deepEqual(denied, ['web_search', 'web_fetch', 'read', 'read_image'])
      assert(issues.length)
    }
    if (omit === 'section') assert(tool)
  }
})
test('reject malformed exports and limit parsed Mermaid graph counts', () => {
  assert.throws(() => pngBlob('data:image/png;base64,AA=='))
  assert.throws(() => pngBlob('data:image/png;base64,%'))
  assert(
    diagramBudget('flowchart LR\nA-->B', {
      getVertices: () =>
        new Map([
          ['A', 1],
          ['B', 2],
        ]),
    }),
  )
  assert(!diagramBudget('flowchart TD', { getVertices: () => Array(181) }))
  assert(!diagramBudget('sequenceDiagram', { getMessages: () => Array(251) }))
})
test('progress is bounded, validates old data, coalesces playback and warns on failure', (t) => {
  const rows = new Map([['unrelated', 'safe']])
  let writes = 0,
    warning = 0
  const db = {
    get length() {
      return rows.size
    },
    key: (i) => [...rows.keys()][i],
    getItem: (k) => rows.get(k),
    setItem: (k, v) => {
      writes++
      rows.set(k, v)
    },
    removeItem: (k) => rows.delete(k),
  }
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: db })
  t.after(() =>
    original
      ? Object.defineProperty(globalThis, 'localStorage', original)
      : delete globalThis.localStorage,
  )
  const key = 'dsh-visual-response:1:abc'
  const w = progressWriter(key, () => warning++)
  const start = { frame: 0, total: 8, state: {} }
  w.write(start, false)
  w.write({ ...start, view: { visibleX: [0, 8] } }, false)
  w.flush()
  assert.equal(writes, 0)
  for (let i = 0; i < 8; i++) w.write({ frame: i, total: 8, state: {} }, true)
  assert.equal(writes, 0)
  w.flush()
  assert.equal(writes, 1)
  assert.equal(readProgress(key).frame, 7)
  const restored = progressWriter(key)
  restored.write(readProgress(key), false)
  restored.write(readProgress(key), false)
  restored.flush()
  assert.equal(writes, 1)
  restored.write({ ...start, frame: 7, view: { hidden: ['B'] } }, false)
  assert.equal(writes, 2)
  restored.write(start, false)
  assert.equal(readProgress(key).frame, 0)
  restored.write({ ...start, frame: 1 }, true)
  restored.cancel()
  restored.flush()
  assert.equal(writes, 3)
  assert.deepEqual(progressUsage(), { count: 1, bytes: (key.length + rows.get(key).length) * 2 })
  for (const v of [{ state: [] }, { state: {}, frame: 2, total: 1 }, { state: {}, speed: -1 }]) {
    rows.set(key, JSON.stringify(v))
    assert.equal(readProgress(key), undefined)
  }
  assert.deepEqual(progressUsage(), { count: 0, bytes: 0 })
  for (let i = 0; i < 265; i++) assert(saveProgress(key + i, { state: { done: [false, true] } }))
  assert.equal(rows.get('unrelated'), 'safe')
  assert.equal(rows.size, 257)
  assert.equal(progressUsage().count, 256)
  db.setItem = () => {
    throw Object.assign(Error(), { name: 'QuotaExceededError' })
  }
  w.write({ frame: 1, state: {} }, false)
  assert.equal(warning, 1)
  assert.equal(rows.size, 257)
  assert.equal(readProgress(key).frame, 1)
  assert.equal(rows.get('unrelated'), 'safe')
  db.key = () => {
    throw Error('Access denied')
  }
  assert.equal(progressUsage(), null)
})
import { inspectStorage, storageRoute } from '../records.js'
import { utimes } from 'node:fs/promises'
test('storage counts completed inline occurrences once per branch and never writes chat copies', async (t) => {
  const root = await area(t)
  const raw = JSON.stringify({ ...spec, title: '函数 📈' })
  const fence = (s, lang = 'dsh-visual') => '```' + lang + '\n' + s + '\n```'
  const message = (seq, text) => ({
    type: 'assistant/message',
    seq,
    data: {
      message: {
        content: [
          { type: 'reasoning', text: fence(raw) },
          { type: 'text', text },
        ],
      },
    },
  })
  const events = [
    message(0, [fence(raw), fence(raw, 'dsh-vis'), fence('a'.repeat(32)), fence('{}')].join('\n')),
    { ...message(1, fence(raw)), type: 'user/message' },
    message(2, '````md\n' + fence(raw) + '\n````\n```dsh-visual\n' + raw),
    message(3, fence(raw)),
    message(4, fence(raw)),
  ]
  events[3].data.interrupted = true
  const live = { surface: { nodes: [0, 0, 1, 2, 3] }, eventAt: (i) => events[i] }
  const services = {
    sessions: { get: (id) => (id === 'live' ? live : null) },
    sessionQuery: {
      readSurface: async (id) => {
        if (id !== 'cold') throw Error('not available')
        return { events: [events[4]] }
      },
    },
  }
  const route = createStore(root, { get: (name) => services[name] }).storage
  const check = async (id) =>
    (
      await (
        await route(
          new Request('http://test/storage', {
            headers: { 'x-dsh-visual-session': id },
          }),
        )
      ).json()
    ).inline
  const bytes = Buffer.byteLength(raw)
  assert.deepEqual(await check('live'), { count: 2, bytes: 2 * bytes })
  assert.deepEqual(await check('cold'), { count: 1, bytes })
  assert.deepEqual(await check('live'), { count: 2, bytes: 2 * bytes })
  live.surface.nodes = [4]
  assert.deepEqual(await check('live'), { count: 1, bytes })
  assert.equal(await check('missing'), null)
  assert.deepEqual(await readdir(root), [])
})
const historyRequest = (signal) =>
  new Request('http://test/storage', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-dsh-visual': 'storage' },
    body: JSON.stringify({ action: 'history' }),
    signal,
  })
test('on-demand history counts shared prefixes once, preserves independent copies and reports missing chats', async (t) => {
  const root = await area(t)
  const raw = JSON.stringify({ ...spec, title: '图卡 🟩' })
  const fence = (src) => ['```dsh-visual', src, '```'].join('\n')
  const reply = (seq, text) => ({
    seq,
    time: 123 + seq,
    type: 'assistant/message',
    data: { message: { content: [{ type: 'text', text }] } },
  })
  const first = reply(0, fence(raw))
  const events = [
    first,
    reply(1, [fence(raw), fence(raw), fence('a'.repeat(32)), fence('{}')].join('\n')),
    { ...first, seq: 2, type: 'user/message' },
    { ...first, seq: 3, data: { ...first.data, interrupted: true } },
  ]
  const ids = ['fork', 'parent', 'fork', 'other', 'missing', 'old', 'archive']
  const opened = [],
    closed = []
  let lists = 0
  const services = {
    sessionPersistence: {},
    sessionQuery: {
      listSessions: async () => {
        lists++
        return ids.map((id) => ({
          header: { id },
          formatStatus: id === 'old' ? 'migration-required' : 'current',
        }))
      },
      async observeSession(id, options) {
        opened.push(id)
        return {
          cursor: 3,
          inheritedEventCount: id === 'fork' ? 1 : 0,
          data: {
            async readEvents(from, to) {
              assert.equal(options.projectionMode, 'none')
              assert.deepEqual([from, to], [0, 4])
              if (id === 'missing') throw Error('cannot open')
              return id === 'fork' ? events : [first]
            },
          },
          [Symbol.dispose]() {
            closed.push(id)
          },
        }
      },
    },
  }
  const route = storageRoute(root, { get: (name) => services[name] })
  await route(new Request('http://test/storage'))
  assert.equal(lists, 0)
  const bad = historyRequest()
  bad.headers.delete('x-dsh-visual')
  assert.equal((await route(bad)).status, 403)
  for (let i = 0; i < 2; i++) {
    const response = await route(historyRequest())
    const text = await response.text()
    const rows = text
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line))
    assert.equal(rows[0].checked, 0)
    assert.deepEqual(rows.at(-1), {
      total: 6,
      checked: 6,
      skipped: 2,
      count: 5,
      bytes: 5 * Buffer.byteLength(raw),
      done: true,
    })
    assert.doesNotMatch(text, /fork|parent|图卡|archive|cannot open/)
    assert.deepEqual(closed, opened)
    assert(!opened.includes('old'))
    ids.reverse()
  }
  assert.equal(lists, 2)
  assert.deepEqual(await readdir(root), [])
  delete services.sessionPersistence
  assert.equal((await route(historyRequest())).status, 503)
})

test('history scan is exclusive, cancellable and retries from a fresh catalog', async (t) => {
  const root = await area(t)
  const started = Promise.withResolvers(),
    stopped = Promise.withResolvers()
  const query = {
    listSessions: async () => [{ header: { id: 'cold' } }],
    observeSession: async (id, { signal }) => {
      started.resolve()
      return new Promise((resolve, reject) =>
        signal.addEventListener('abort', () => {
          stopped.resolve()
          reject(signal.reason)
        }),
      )
    },
  }
  const route = storageRoute(root, { get: () => query })
  const controller = new AbortController()
  const first = await route(historyRequest(controller.signal))
  await started.promise
  assert.equal((await route(historyRequest())).status, 409)
  controller.abort()
  await stopped.promise
  assert.doesNotMatch(await first.text(), /"done":true/)
  query.listSessions = async () => []
  assert.match(await (await route(historyRequest())).text(), /"done":true/)
  query.listSessions = async () => {
    throw Error('no directory')
  }
  assert.doesNotMatch(await (await route(historyRequest())).text(), /"done":true/)
})

test('explicit cleanup verifies archives, preserves branches and restores byte-identical JSON', async (t) => {
  const root = await area(t),
    store = createStore(root)
  const old = await store.save({ ...spec, content: 'x+'.repeat(200) + 'x' }, 'a')
  const next = await store.save({ ...spec, previous: old.id }, 'a')
  const path = join(root, old.id + '.json'),
    data = await readFile(path)
  const stale = join(root, '.visual-00000000-0000-0000-0000-000000000000.tmp')
  const other = join(root, 'unknown.tmp')
  await writeFile(stale, 'x')
  await utimes(stale, 1, 1)
  await writeFile(other, 'kept')
  const bad = join(root, '0'.repeat(32) + '.json')
  await writeFile(bad, '{}')
  const route = storageRoute(root)
  assert.equal((await route(new Request('http://test/storage', { method: 'POST' }))).status, 403)
  const before = await inspectStorage(root)
  assert.equal(before.temporary, 1)
  assert.equal(before.invalid, 1)
  const result = await route(
    new Request('http://test/storage', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-dsh-visual': 'storage' },
      body: '{"action":"compact"}',
    }),
  )
  const after = await result.json()
  assert.equal(after.skipped, 0)
  assert(after.bytes < before.bytes)
  assert(after.packed > 0)
  assert.equal(after.invalid, 1)
  assert.equal(after.temporary, 0)
  assert.equal(await readFile(other, 'utf8'), 'kept')
  assert.equal((await store.get(next.id)).spec.previous, old.id)
  assert.equal((await store.get(old.id)).version, 1)
  const third = await store.save({ ...spec, previous: next.id }, 'a')
  assert.equal(third.version, 3)
  assert.equal((await inspectStorage(root, 'restore')).packed, 0)
  assert.deepEqual(await readFile(path), data)
})
