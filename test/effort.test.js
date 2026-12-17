import test from 'node:test'
import assert from 'node:assert/strict'
import { changeEffort, effortSettings, modelDirectory } from '../ui/effort.js'
import { detailGuidance, guidanceForPreference } from '../guidance.js'
import { illustration, sceneFor, ordinary } from '../scenes.js'
test('the native model seat is the only source of effort and keeps the current route', async () => {
  const current = { provider: 'deepseek-account', model: 'example', reasoningEffort: 'high' }
  const reasoning = {
    defaultEffort: 'high',
    efforts: ['low', 'high', 'off'].map((id) => ({ id, name: id.toUpperCase() })),
  }
  const state = {
    current,
    groups: [{ id: current.provider, models: [{ id: 'example', reasoning }] }],
    routable: true,
  }
  let sent
  const directory = {
    store: { getSnapshot: () => state },
    select: async (selection) => {
      sent = selection
      return { ok: true }
    },
  }
  assert.equal(modelDirectory({ get: () => ({ directoryFor: () => directory }) }, 'id'), directory)
  assert.equal(
    modelDirectory({ sessions: { subagentAddress: () => ({ mode: 'readonly' }) } }, 'id'),
    undefined,
  )
  assert.equal(
    modelDirectory(
      {
        get() {
          throw Error()
        },
      },
      'id',
    ),
    undefined,
  )
  assert.deepEqual(effortSettings(state).options, { low: 'LOW', high: 'HIGH' })
  assert.equal(await changeEffort(directory, current, 'off'), false)
  assert.equal(await changeEffort(directory, current, 'high'), true)
  assert.equal(await changeEffort(directory, { ...current, model: 'new' }, 'low'), false)
  assert.equal(sent, undefined)
  const full = detailGuidance('detailed')
  assert(await changeEffort(directory, current, 'low'))
  assert.deepEqual(sent, { ...current, reasoningEffort: 'low' })
  assert.equal(full, detailGuidance('detailed'))
  assert.doesNotMatch(full, /推理等级|Low|High/)
  state.pending = sent
  assert(!(await changeEffort(directory, current, 'low')))
  assert(!effortSettings({ ...state, routable: false }))
})
test('rich mode covers contrasting diagram roles, including resource allocation', () => {
  const bank = sceneFor('资源请求通过数量检查，为什么还要根据安全序列决定能不能批准？')
  assert(ordinary(bank))
  assert.match(illustration(bank, 'rich', true), /4–6 幅.*试分配.*安全检查.*等待/)
  assert.doesNotMatch(illustration(bank, 'auto', true), /4–6/)
  assert.match(guidanceForPreference('', 'rich'), /3–5 幅/)
  for (const request of ['讲清楚优先级进程调度的抢占过程', '请解释归并排序的合并过程']) {
    const s = sceneFor(request)
    assert.match(illustration(s, 'rich', true), /独立静态图/)
    assert.equal(illustration(s, 'off', true), '')
    assert.doesNotMatch(illustration(s, 'simple', true), /多幅/)
  }
  assert.equal(illustration(sceneFor('仅用纯文字解释死锁避免'), 'rich', true), '')
  assert.doesNotMatch(illustration(sceneFor('死锁避免只画一幅图'), 'rich', true), /4–6/)
  assert.match(illustration(sceneFor('对比二次函数图像的平移与缩放'), 'rich', false), /总览/)
})
