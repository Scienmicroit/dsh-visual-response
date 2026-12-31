import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, writeFile, readFile, rm, unlink } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createTool, createStore } from '../index.js'
import { sceneFor } from '../scenes.js'
import { registerRepair } from '../repair.js'
import { diagnosis } from '../ui/diagnostics.js'
import { parseInline } from '../ui/inline.js'
import { insertDraft } from '../ui/draft.js'
const plot = { type: 'formula', title: 'f', content: 'x^2' }
async function nudges(q, text, tool, error) {
  let stop,
    count = 0
  const events = []
  if (tool)
    events.push(
      {
        type: 'assistant/message',
        data: { turn: 1, message: { content: [{ type: 'tool-call', name: tool, id: 't' }] } },
      },
      {
        type: 'tool/result',
        data: {
          turn: 1,
          message: { toolCallId: 't', isError: !!error, content: [{ type: 'text', text: error }] },
        },
      },
    )
  events.push({
    type: 'assistant/message',
    data: { turn: 1, message: { content: [{ type: 'text', text }] } },
  })
  const session = {
    header: { version: 4 },
    surface: { nodes: events.map((e, i) => i) },
    eventAt: (i) => events[i],
  }
  const agent = {
    session,
    steer() {
      count++
    },
  }
  registerRepair(
    { on: (n, f) => (stop = f) },
    () => true,
    () => ({ ...sceneFor(q), turn: 1 }),
  )
  await stop({ agent, turn: 1 })
  await stop({ agent, turn: 1 })
  return count
}
test('missing visual is corrected once, never on source requests, writes, denials, success or offers', async () => {
  const svg = ['```svg', '<svg><rect/></svg>', '```'].join('\n')
  const q = '请画一张柱状图',
    promise = '我来给你画一张交互式图表。'
  assert.equal(await nudges(q, promise), 1)
  assert.equal(await nudges('Please draw a chart', "I'll draw a chart."), 1)
  assert.equal(await nudges(q, svg), 1)
  assert.equal(await nudges(q, '<svg><circle/></svg>'), 1)
  assert.equal(await nudges(q, '图示如下：'), 1)
  assert.equal(await nudges(q, '', 'visualize', 'VR-103 · content.series'), 1)
  for (const args of [
    [q, promise, 'visualize'],
    [q, promise, 'visualize', 'Denied'],
    [q, promise, 'edit'],
    ['只要源码，画一张图', svg],
    [q, svg.slice(0, -3)],
    ['不要配图', promise],
    [q, '如果需要，我可以画一张图。'],
    [q, 'Would you like a chart?'],
  ])
    assert.equal(await nudges(...args), 0)
})
test('a printed tool request alone cannot satisfy an explicit figure request', async () => {
  const q = '能手绘个图看看吗'
  const raw = '\n<｜｜DSML｜｜ calls>\n<｜｜DSML｜｜ invoke name="example"/>\n</｜｜DSML｜｜ calls>'
  assert.equal(await nudges(q, raw), 1)
  assert.equal(await nudges('Draw a chart', '<tool_call>{"name":"example"}</tool_call>'), 1)
  assert.equal(await nudges('解释这段文本', raw), 0)
  assert.equal(await nudges('请给我画图的源码', raw), 0)
  assert.equal(await nudges(q, '示例：' + raw), 0)
  assert.equal(await nudges(q, raw, 'visualize', 'Denied'), 0)
})
test('coded errors identify fields without passing untrusted text into repair instructions', () => {
  for (const [input, path] of [
    [{ type: 'lesson', title: 'a', content: { kind: 'incline', untrusted: true } }, 'content.untrusted'],
    [
      {
        type: 'chart',
        title: 'a',
        content: { kind: 'bar', labels: ['x'], series: [{ name: 'x', data: [1, 2] }] },
      },
      'content.series[0].data',
    ],
    [
      { type: 'function', title: 'a', content: { curves: [{ name: 'x', expr: 'alien(x)' }] } },
      'content.curves[0].expr',
    ],
  ])
    assert.throws(
      () => parseInline(JSON.stringify(input)),
      (e) => diagnosis(e, false).includes(path) && !diagnosis(e, true, true).includes('untrusted'),
    )
})
test('verified small session snapshots and large local backups recover without overwriting the primary', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'vr-backup-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const events = []
  const ctx = {
    get: (n) => (n === 'sessionQuery' ? { readSurface: async () => ({ events }) } : undefined),
  }
  const store = createStore(root, ctx),
    tool = createTool(store)
  for (const size of [5, 10000]) {
    const spec = { ...plot, content: 'x'.repeat(size) }
    const value = await tool.execute(spec, { agent: { session: { id: 's' } } })
    assert.deepEqual(Reflect.ownKeys(value), ['id', 'version'])
    const meta = tool.output.presentationMeta(spec, structuredClone(value))
    assert.equal(!!meta.snapshot, size < 8192)
    assert.equal(JSON.stringify(value).includes('snapshot'), false)
    events.push({ type: 'tool/result', data: { meta } })
    const file = join(root, value.id + '.json')
    await writeFile(file, '{}')
    assert.deepEqual((await store.get(value.id, 's')).spec, spec)
    assert.equal(await readFile(file, 'utf8'), '{}')
    await unlink(file)
    assert.equal((await store.get(value.id, 's')).recovered, true)
    await assert.rejects(store.get(value.id, 'other'))
    if (meta.snapshot) meta.snapshot = 'bad'
    else await writeFile(join(root, value.id + '.recovery.gz'), 'broken')
    await assert.rejects(store.get(value.id, 's'))
  }
})
test('only replace unchanged card drafts, merge cards, require explicit append after edits', () => {
  const binding = {},
    state = { draftRev: 0, draft: '' }
  const input = {
    for: () => ({ state: { getSnapshot: () => state } }),
    requestDraftInitialization(b, { prompt, whenDraftExists: mode }) {
      if (mode === 'keep' && state.draft) return 'preserved'
      state.draft = (mode === 'append' ? state.draft : '') + prompt
      state.draftRev++
      return 'applied'
    },
  }
  const insert = (text, id) => insertDraft(input, binding, text, id)
  assert(insert('A', 'one'))
  assert(insert('B', 'two'))
  assert(insert('C', 'one'))
  assert.equal(state.draft, 'C\n\nB')
  state.draft = 'manual'
  assert.equal(insert('Z', 'one'), 'confirm')
  assert.equal(state.draft, 'manual')
  assert(insertDraft(input, binding, 'Z', null, true))
  assert.equal(state.draft, 'manualZ')
})

import { preferences } from '../preferences.js'
import { colorsFor, seriesMark } from '../engine/palette.js'
import { readProgress, saveProgress } from '../ui/progress.js'

test('global themes are validated, inherited by new tool cards and frozen in history', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'vr-theme-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const prefs = preferences(root)
  const set = (appearance, session = null) =>
    prefs.request(
      new Request('http://localhost/settings', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-dsh-visual': 'preferences' },
        body: JSON.stringify({ session, appearance }),
      }),
    )
  assert.equal((await set('url(red)')).status, 400)
  assert.equal((await set('infographic', 's')).status, 400)
  assert.equal(prefs.get().appearance, 'default')
  const store = createStore(root),
    tool = createTool(store, prefs)
  assert((await set('academic')).ok)
  const old = await tool.execute(plot, { agent: { session: { id: 's' } } })
  assert((await set('textbook')).ok)
  assert.equal((await store.get(old.id)).spec.appearance, 'academic')
  assert.equal(parseInline(JSON.stringify({ ...plot, appearance: 'academic' })).appearance, 'academic')
  assert.throws(() => parseInline(JSON.stringify({ ...plot, appearance: 'custom' })))
  for (const dark of [true, false])
    assert.equal(
      new Set(['default', 'academic', 'infographic', 'textbook'].map((s) => colorsFor(dark, s)[0])).size,
      4,
    )
  assert.notDeepEqual(seriesMark('line', 0, 2).lineStyle, seriesMark('line', 1, 2).lineStyle)
  assert(seriesMark('bar', 1, 2).decal)
  assert.deepEqual(seriesMark('bar', 0, 1), {})
  assert.notEqual(seriesMark('scatter', 0, 2).symbol, seriesMark('scatter', 1, 2).symbol)
  assert.equal(seriesMark('line', 1, 2, true).lineStyle, undefined)
})

test('temporary progress is bounded, reset-safe, and retried on the next mount', (t) => {
  const name = 'localStorage',
    prior = Object.getOwnPropertyDescriptor(globalThis, name)
  t.after(() => (prior ? Object.defineProperty(globalThis, name, prior) : delete globalThis[name]))
  Object.defineProperty(globalThis, name, {
    configurable: true,
    get() {
      throw Error('denied')
    },
  })
  const prefix = 'dsh-visual-response:1:tmp-'
  for (let i = 0; i < 45; i++) assert.equal(saveProgress(prefix + i, { state: { i } }), false)
  assert.equal(readProgress(prefix + 1), undefined)
  assert.deepEqual(readProgress(prefix + 44), { state: { i: 44 } })
  assert.equal(saveProgress(prefix + 43), false)
  assert.equal(readProgress(prefix + 43), undefined)
  const data = new Map()
  Object.defineProperty(globalThis, name, {
    configurable: true,
    value: {
      length: 0,
      getItem: (k) => data.get(k),
      setItem: (k, v) => data.set(k, v),
      removeItem: (k) => data.delete(k),
    },
  })
  assert.equal(readProgress(prefix + 44).state.i, 44)
  assert.equal(JSON.parse(data.get(prefix + 44)).state.i, 44)
  assert.equal(readProgress(prefix + 43), undefined)
})
