import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { preferences, registerVisual } from '../preferences.js'
import { createStore, createTool } from '../index.js'
import { validate, storedFigures } from '../spec.js'
test('global, session and inherited settings persist and control the tool and prompt together', async () => {
  const root = await mkdtemp(join(tmpdir(), 'vr-modes-'))
  const p = preferences(root),
    other = preferences(root)
  let reg, section
  const ctx = {
    tools: { include: (r) => (reg = r), get: (...args) => reg.get(...args) },
    systemPrompt: { section: (s) => (section = s), getSectionOrder: () => 1 },
  }
  const t = createTool({})
  registerVisual(ctx, t, p)
  const scope = { session: { id: 'A' } }
  assert.equal(section.text({ scope }), t.guidance.text)
  assert.doesNotMatch(t.guidance.text, /作为教师|本轮自适应讲解|不把答案留到下轮|必须.*配图/)
  await p.set(null, 'rich')
  assert.match(section.text({ scope }), /当前会话选择「图文并茂」/)
  assert.doesNotMatch(section.text({ scope }), /安排教学|用户.{0,5}学习|提出测验|自适应讲解/)
  await p.set('A', 'simple')
  assert.equal(other.get('B').mode, 'rich')
  assert.match(section.text({ scope }), /当前会话选择「简洁」/)
  await p.set('A', 'off')
  assert.equal(reg.get('visualize', scope), undefined)
  assert.deepEqual(reg.getAll(scope), [])
  assert.match(section.text({ scope }), /已关闭/)
  assert.equal(reg.get('visualize', { session: { id: 'B' } }), t)
  await p.set('A', 'inherit')
  assert.equal(other.get('A').mode, 'rich')
  await assert.rejects(p.set(null, 'inherit'))
  await assert.rejects(p.set('A', 'invalid'))
  assert.equal(
    (await p.request(new Request('http://test/preferences', { method: 'POST', body: '{}' }))).status,
    403,
  )
})
test('tool accepts single figures only and existing grouped records stay readable', async () => {
  const root = await mkdtemp(join(tmpdir(), 'vr-archive-'))
  const store = createStore(root)
  const tool = createTool(store)
  assert(!tool.parameters.properties.type.enum.includes('page'))
  assert.doesNotMatch(
    JSON.stringify([tool.parameters, tool.description, tool.guidance]),
    /独立页面|standalone page|模板/,
  )
  const block = { type: 'lesson', title: 'test', content: { kind: 'matrix', rows: [[0]] } }
  const group = (blocks) => ({ type: 'page', title: 'group', content: JSON.stringify(blocks) })
  const spec = group([block])
  assert.throws(() => validate(spec))
  await assert.rejects(store.save(spec, 'A'))
  const id = 'a'.repeat(32)
  await writeFile(join(root, id + '.json'), JSON.stringify({ id, version: 1, session: 'A', spec }))
  const record = await store.get(id)
  assert.equal(storedFigures(record.spec)[0].content, JSON.stringify(block.content))
  await assert.rejects(store.save({ previous: id, patch: JSON.stringify({ title: 'rename' }) }, 'A'))
  for (const items of [
    [],
    [spec],
    [{ ...block, previous: id }],
    [{ ...block, type: '../x' }],
    Array(9).fill(block),
  ])
    assert.throws(() => storedFigures(group(items)))
})
