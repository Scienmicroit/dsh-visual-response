import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, writeFile, readFile, readdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { preferences, registerVisual } from '../preferences.js'
import { createTool } from '../index.js'

const temp = () => mkdtemp(join(tmpdir(), 'vr-detail-'))

test('visual style and response depth inherit independently, including legacy preferences', async () => {
  const root = await temp()
  const dir = join(root, 'preferences')
  await mkdir(dir)
  await writeFile(join(dir, 'default'), 'simple')
  const disabled = []
  const p = preferences(root, (id) => disabled.push(id))
  const other = preferences(root)
  const values = (id) => {
    const { mode, detail, override, overrideDetail } = other.get(id)
    return [mode, detail, override, overrideDetail]
  }
  assert.deepEqual(values('a'), ['simple', 'auto', null, null])
  await p.setDetail(null, 'detailed')
  assert.equal(await readFile(join(dir, 'default'), 'utf8'), 'simple')
  assert.deepEqual(values('a'), ['simple', 'detailed', null, null])
  await Promise.all([p.set('a', 'rich'), other.setDetail('a', 'brief')])
  await p.setDetail(null, 'normal')
  assert.deepEqual(values('a'), ['rich', 'brief', 'rich', 'brief'])
  assert.deepEqual(values('b'), ['simple', 'normal', null, null])
  await p.set('a', 'inherit')
  assert.deepEqual(values('a'), ['simple', 'brief', null, 'brief'])
  assert.deepEqual(disabled, [])
  await p.set('a', 'off')
  await p.setDetail('a', 'auto')
  assert.deepEqual(values('a'), ['off', 'auto', 'off', 'auto'])
  await p.setDetail('a', 'inherit')
  assert.deepEqual(values('a'), ['off', 'normal', 'off', null])
  assert.deepEqual(disabled, ['a'])
})

test('the preferences API accepts one validated setting per write and keeps malformed data out', async () => {
  const root = await temp()
  const p = preferences(root)
  const url = 'http://test/preferences'
  const send = (data) =>
    p.request(
      new Request(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-dsh-visual': 'preferences' },
        body: JSON.stringify(data),
      }),
    )
  assert.equal((await send({ session: null, detail: 'brief' })).status, 200)
  assert.equal((await send({ session: 'a', detail: 'detailed' })).status, 200)
  assert.equal((await send({ session: 'a', mode: 'off' })).status, 200)
  for (const bad of [
    { session: null, detail: 'inherit' },
    { session: '', detail: 'brief' },
    { session: 'a', detail: 'simple' },
    { session: 'a', detail: 'detailed', mode: 'simple' },
    { session: 'a', detail: ['auto'] },
    { session: 'a', detail: 'normal', extra: 'text' },
    { session: 'a', arbitrary: true },
    { detail: 'detailed' },
  ])
    assert.equal((await send(bad)).status, 400)
  const res = await p.request(new Request(url + '?session=a'))
  const { globalDetail, overrideDetail, detail, mode } = await res.json()
  assert.equal(res.headers.get('cache-control'), 'no-store')
  assert.deepEqual(
    [globalDetail, overrideDetail, detail, mode],
    ['brief', 'detailed', 'detailed', 'off'],
  )
  const dir = join(root, 'preferences')
  const entry = (await readdir(dir)).find((s) => /^[a-f0-9]{64}\.detail$/.test(s))
  await writeFile(join(dir, entry), 'unknown')
  assert.equal(p.get('a').detail, 'brief')
})

test('detailed responses remain available with minimal illustrations and with visuals disabled', async () => {
  const p = preferences(await temp())
  let section, registry
  const ctx = {
    tools: { include: (r) => (registry = r), get: (...args) => registry.get(...args) },
    systemPrompt: { section: (s) => (section = s), getSectionOrder: () => 1 },
  }
  registerVisual(ctx, createTool({}), p)
  const scope = { session: { id: 'a' } }
  const text = () => section.text({ scope })
  await p.setDetail('a', 'detailed')
  await p.set('a', 'simple')
  assert.match(text(), /回答详尽度「详尽」/)
  assert.doesNotMatch(text(), /优先简短文字|回答详尽度「简短」/)
  await p.set('a', 'off')
  assert.match(text(), /回答详尽度「详尽」/)
  assert.deepEqual(registry.getAll(scope), [])
  await p.set('a', 'rich')
  await p.setDetail('a', 'brief')
  assert.match(text(), /回答详尽度「简短」/)
  assert.match(text(), /当前会话选择「图文并茂」/)
})
