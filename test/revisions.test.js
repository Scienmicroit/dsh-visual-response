import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createStore, createTool } from '../index.js'
import { patchSpec, inlineParent } from '../revisions.js'
import { tangent } from './examples.js'

test('patch ranges without rewriting controls, isolate sessions and retain immutable branches', async () => {
  const db = createStore(await mkdtemp(join(tmpdir(), 'vr-patch-')))
  const { id } = await db.save(tangent, 'a')
  const patch = JSON.stringify({ sliders: { [tangent.controls[0].key]: { max: 9 } } })
  await assert.rejects(db.save({ previous: id, patch }, 'b'))
  const r = await db.save({ previous: id, patch }, 'a')
  const other = await db.save({ previous: id, patch: '{"title":"other"}' }, 'a')
  assert.equal(other.version, 2)
  assert.equal((await db.get(r.id)).spec.previous, id)
  assert.equal((await db.get(r.id)).spec.controls[0].max, 9)
  assert.deepEqual((await db.get(id)).spec, tangent)
  for (const bad of [
    '{}',
    'null',
    '{"previous":null}',
    '{"type":"svg"}',
    '{"__proto__":{"a":1}}',
    '{"controls":[{}]}',
    '{"sliders":{"unknown":{"min":10}}}',
    '{"title":null}',
  ])
    assert.throws(() => patchSpec(tangent, bad))
  await assert.rejects(db.save({ previous: id, patch, title: 'x' }, 'a'))
})
test('inline revisions use visible assistant definitions and retain v1', async () => {
  const db = createStore(await mkdtemp(join(tmpdir(), 'vr-inline-')))
  const spec = { title: 'series', type: 'lesson', numbers: [1, 3], content: { kind: 'insertion' } }
  const entry = (s) => ({
    type: 'assistant/message',
    data: {
      message: { content: [{ type: 'text', text: '```dsh-visual\n' + JSON.stringify(s) + '\n```' }] },
    },
  })
  const events = [entry(spec), entry({ ...spec, numbers: [3, 2] })]
  const session = { id: 'host', surface: { nodes: [0] }, eventAt: (i) => events[i] }
  const r = await createTool(db).execute(
    { previousTitle: spec.title, patch: '{"numbers":[4,2]}' },
    { agent: { session } },
  )
  const { spec: current } = await db.get(r.id)
  assert.equal(r.version, 2)
  assert.deepEqual(current.numbers, [4, 2])
  assert.deepEqual((await db.get(current.previous)).spec.numbers, [1, 3])
  session.surface.nodes.push(1)
  assert.throws(() => inlineParent(session, spec.title), /Ambiguous/)
  events[1].type = 'user/message'
  assert.deepEqual(inlineParent(session, spec.title).numbers, [1, 3])
  events[0].data.message.content[0].text = events[0].data.message.content[0].text.replace(
    'dsh-visual',
    'dsh-vis',
  )
  assert.deepEqual(inlineParent(session, spec.title).numbers, [1, 3])
  assert.throws(() => inlineParent(session, 'other'))
})
