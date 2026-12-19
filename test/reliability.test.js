import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm, readdir, writeFile, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { apply, createStore } from '../index.js'
import { writeRecord, maxRecordBytes } from '../records.js'
import { diagramBudget } from '../ui/mermaid.js'
import { pngBlob } from '../ui/export.js'
import { progressWriter, saveProgress, readProgress } from '../ui/progress.js'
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
  for (let i = 0; i < 8; i++) w.write({ frame: i, total: 8, state: {} }, true)
  assert.equal(writes, 0)
  w.flush()
  assert.equal(writes, 1)
  assert.equal(readProgress(key).frame, 7)
  for (const v of [{ state: [] }, { state: {}, frame: 2, total: 1 }, { state: {}, speed: -1 }]) {
    rows.set(key, JSON.stringify(v))
    assert.equal(readProgress(key), undefined)
  }
  for (let i = 0; i < 265; i++) assert(saveProgress(key + i, { state: { done: [false, true] } }))
  assert.equal(rows.get('unrelated'), 'safe')
  assert.equal(rows.size, 257)
  db.setItem = () => {
    throw Object.assign(Error(), { name: 'QuotaExceededError' })
  }
  w.write({ frame: 1, state: {} }, false)
  assert.equal(warning, 1)
  assert.equal(rows.get('unrelated'), 'safe')
})
import { inspectStorage, storageRoute } from '../records.js'
import { utimes } from 'node:fs/promises'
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
