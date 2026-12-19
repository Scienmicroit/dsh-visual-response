import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readdir, readFile, writeFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { preferences } from '../preferences.js'
import { createAdaptive } from '../adaptive.js'
import { accessSettings } from '../access.js'
async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), 'vr-prefs-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const dir = join(root, 'preferences')
  return { root, dir, prefs: preferences(root) }
}
test('distinguish absence, surrounding whitespace and corrupt overrides, repair by explicit save', async (t) => {
  const { root, dir, prefs } = await fixture(t)
  const other = preferences(root)
  assert.equal(other.get('a').mode, 'auto')
  await prefs.set(null, 'off')
  for (const value of ['off\r\n', '\ufeff off ', 'garbage', '', 'auto' + ' '.repeat(4096)]) {
    await writeFile(join(dir, 'default'), value)
    assert.equal(other.get('a').mode, 'off')
  }
  await prefs.set(null, 'rich')
  await prefs.set('a', 'off')
  const key = (await readdir(dir)).find((k) => k !== 'default')
  await writeFile(join(dir, key), 'broken')
  assert.equal(other.get('a').mode, 'off')
  assert.equal(other.get('b').mode, 'rich')
  await prefs.setDetail('a', 'detailed')
  assert.equal(other.get('a').mode, 'off')
  await prefs.set('a', 'inherit')
  assert.equal(other.get('a').mode, 'rich')
  assert.equal(other.get('a').detail, 'detailed')
})
test('disable replaces a corrupt opt-out file, confirms the effective status and supports explicit re-enable', async (t) => {
  const { dir, prefs } = await fixture(t)
  const svc = createAdaptive(prefs, Date.now, (id) => id === 'a')
  const post = async (action) => {
    const r = await svc.request(
      new Request('http://test/learning', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-dsh-visual': 'learning' },
        body: JSON.stringify({ session: 'a', action }),
      }),
    )
    assert.equal(r.status, 200)
    return r.json()
  }
  await post('disable')
  const file = join(
    dir,
    (await readdir(dir)).find((f) => f.endsWith('.learning')),
  )
  for (const entry of ['off\n', 'invalid', '']) {
    await writeFile(file, entry)
    assert.equal(prefs.learningEnabled('a'), false)
    const state = await post('disable')
    assert.equal(state.enabled, false)
    assert.equal(state.active, false)
    assert.equal(await readFile(file, 'utf8'), 'off')
  }
  assert.equal((await post('enable')).enabled, true)
  assert.deepEqual(await readdir(dir), [])
})
test('tool settings restrict access on unreadable or oversized data and recover on save', async (t) => {
  const { root, dir } = await fixture(t)
  const preset = 'visual-chat'
  const access = accessSettings(root, () => preset)
  const value = { web: 'on', files: true }
  const save = () =>
    access.request(
      new Request('http://test/tools', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-dsh-visual': 'tools' },
        body: JSON.stringify({ session: 's', value }),
      }),
    )
  assert.equal(access.settings('s', preset).web, 'auto')
  assert.equal((await save()).status, 200)
  const file = join(dir, (await readdir(dir))[0])
  for (const text of ['bad', JSON.stringify(value) + ' '.repeat(4096)]) {
    await writeFile(file, text)
    assert.deepEqual(access.settings('s', preset), { web: 'off', files: false })
  }
  assert.deepEqual(await (await save()).json(), value)
})
