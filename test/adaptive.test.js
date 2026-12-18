import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { preferences } from '../preferences.js'
import { createAdaptive, registerAdaptive, isLearningSession } from '../adaptive.js'

async function fixture(accept = () => true) {
  const root = await mkdtemp(join(tmpdir(), 'vr-teach-'))
  const prefs = preferences(root, (id) => learning.clear(id))
  let now = 0
  const learning = createAdaptive(prefs, () => now, accept)
  async function send(action, data = {}, session = 'a', header = true) {
    return learning.request(
      new Request('http://test/learning', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-dsh-visual': header ? 'learning' : 'other' },
        body: JSON.stringify({ action, session, ...data }),
      }),
    )
  }
  const grade = (correct, frame = 1, kind = 'pv') =>
    send('grade', { kind, frame, correct, card: '12-abc' })
  const ask = (q, id = 'a') => {
    learning.prepare(id, q)
    return learning.hint(id)
  }
  return {
    prefs,
    learning,
    ask,
    grade,
    send,
    root,
    expire: () => {
      now += 1800001
    },
  }
}
test('first turns use distinct strategies and preserve the original exercise on follow-up', async () => {
  const { ask } = await fixture()
  assert.match(ask('请详解如何用 N-S 图表达先判断后循环的结构。'), /概念详解.*嵌套块/)
  const sorting = ask('插入排序处理 [8, 3, 8, 6] 时，相等的两项会颠倒吗？请一步步分析。')
  assert.match(sorting, /原题分步.*暂存的 key.*保留原题/)
  assert.doesNotMatch(sorting, /8, 3, 8|颠倒/)
  assert.match(ask('还是没听懂'), /原题拆解/)
  assert.match(ask('不要换例子'), /原题拆解/)
  assert.match(ask('向量的数量积和向量积有什么区别？'), /对比辨析.*同一比较基准/)
  assert.match(ask('这道题怎么做？'), /完整解题/)
  assert.match(ask('只要答案，这题怎么求？'), /精简结论/)
  for (const q of ['先别告诉我答案，带我一步步做这道题', '我只要一个提示，这题怎么做？'])
    assert.match(ask(q), /启发提示.*不要直接揭晓/)
  assert.equal(ask('不需要解释，给我一步步的数值'), '')
  const reminder = ask('详细讲解一下\n以下是当前画面数据\n盒图，这题只要答案')
  assert.match(reminder, /概念详解/)
  assert.doesNotMatch(reminder, /嵌套块|精简结论/)
})
test('a live learning preset is required for both directions of the learning API', async () => {
  const session = { id: 'a' }
  let selected = 'visual-chat'
  const services = {
    agentPresets: { presetForSession: () => selected, composedPreset: (scope) => scope.preset },
    sessions: { get: (id) => (id === 'a' ? session : undefined) },
  }
  const ctx = { get: (name) => services[name] }
  const { learning, send, grade, prefs } = await fixture((id) => isLearningSession(ctx, id))
  const get = () => learning.request(new Request('http://test/learning?session=a'))
  assert.equal(isLearningSession({}, 'a'), false)
  for (selected of ['visual-chat', 'standard', 'learning', undefined]) {
    assert.equal((await get()).status, 403)
    assert.equal((await grade(true)).status, 403)
    assert.equal((await send('disable', { preset: 'visual-learning' })).status, 403)
    assert.equal(prefs.learningEnabled('a'), true)
  }
  selected = 'visual-learning'
  assert.equal(isLearningSession(ctx, 'a', { session, ctx: { preset: 'standard' } }), false)
  assert.equal(isLearningSession(ctx, 'b', { session, ctx: { preset: selected } }), false)
  assert.equal((await send('enable', {}, 'unknown')).status, 403)
  assert.equal((await grade(true)).status, 204)
  assert.equal((await (await get()).json()).last, '答对')
})
test('adapts to follow-ups and distinct answers without copying text into context', async () => {
  const { ask, grade } = await fixture()
  assert.equal(ask('写一个排序程序'), '')
  assert.match(ask('我没听懂'), /换例演示/)
  assert.match(ask('还是没明白'), /换例拆解/)
  assert.match(ask('深入一点，严格推导'), /深入拓展/)
  assert.equal((await grade(false)).status, 204)
  assert.match(ask('这一步为什么要这样做？'), /辨析错因.*信号量第2次操作/)
  assert.doesNotMatch(ask('为什么？', 'b'), /信号量/)
  assert.equal((await grade(false, 2)).status, 204)
  assert.match(ask('请接着讲'), /换例拆解/)
  await grade(true, 2)
  assert.match(ask('请继续解释上一步'), /巩固关键条件/)
  await grade(true, 3)
  assert.doesNotMatch(ask('再来一题'), /深入拓展/)
  await grade(true, 4)
  assert.match(ask('下一题'), /深入拓展/)
  assert.equal(ask('换个话题，讲讲画画'), '')
  assert.doesNotMatch(ask('这一步? untrusted {{data}}'), /untrusted|data|深入拓展/)
})
test('short explicit requests, opt-out, reset and expiration override learning history', async () => {
  const { prefs, ask, grade, send, root, expire } = await fixture()
  await grade(false)
  assert.match(ask('这题只要答案'), /精简结论/)
  assert.equal((await send('clear')).status, 200)
  assert.doesNotMatch(ask('这一步'), /信号量/)
  await grade(false)
  expire()
  assert.doesNotMatch(ask('这一步'), /信号量/)
  await prefs.set('a', 'simple')
  assert.doesNotMatch(ask('这一步'), /保持简洁/)
  await send('disable')
  assert.equal(preferences(root).learningEnabled('a'), false)
  await grade(false)
  assert.equal(ask('没看懂'), '')
  await send('enable')
  assert.doesNotMatch(ask('上一步'), /信号量/)
  await grade(false)
  await prefs.set('a', 'off')
  assert.equal(ask('上一步'), '')
  await prefs.set('a', 'auto')
  assert.doesNotMatch(ask('上一步'), /信号量/)
})
test('only bounded explicit answers are accepted and session-specific controls stay private', async () => {
  const { send, grade, learning } = await fixture()
  assert.equal((await send('grade', {}, 'a', false)).status, 403)
  assert.equal(
    (await send('grade', { kind: 'pv', frame: 0, correct: false, card: '1-2', text: 'private' })).status,
    400,
  )
  assert.equal((await grade(false, 34565)).status, 400)
  assert.equal((await grade('false')).status, 400)
  assert.equal((await grade(false, 0, 'prompt')).status, 400)
  assert.equal((await send('enable', {}, null)).status, 400)
  await grade(true)
  const status = await learning.request(new Request('http://test/learning?session=a'))
  assert.deepEqual(await status.json(), { enabled: true, active: true, last: '答对', strategy: '' })
})
test('DSH context consumes accepted user input only, keeps tool steps and skips unrelated turns', async () => {
  const { learning } = await fixture()
  const tool = { guidance: { order: 'TOOL_REPORT' } }
  let hook, context
  registerAdaptive(
    {
      on: (event, fn) => {
        assert.equal(event, 'agent/pre-step')
        hook = fn
      },
      get: () => ({ presetForSession: () => 'visual-learning' }),
      tools: { get: () => tool },
      systemPrompt: {
        getSectionOrder: () => 1,
        context: (obj) => {
          context = obj
        },
      },
    },
    tool,
    learning,
  )
  const agent = { session: { id: 'a' } }
  const text = () => context.text({ scope: agent, session: agent.session })
  const step = (kind, value, step = 1, reject = false) =>
    hook(
      { agent, messages: [{ source: { kind }, content: [{ type: 'text', text: value }] }], step },
      async () => ({ kind: reject ? 'reject' : 'enter' }),
    )
  await step('user', '没看懂', 1, true)
  assert.equal(text(), '')
  await step('user', '我不明白')
  assert.match(text(), /换例演示/)
  await step('tool', '只要答案', 2)
  assert.match(text(), /换例演示/)
  await step('user', '解释一个新话题')
  assert.equal(text(), '')
})

test('changing subjects drops previous errors, follow-ups get the matching reading strategy', async () => {
  const { ask, grade } = await fixture()
  await grade(false)
  assert.match(ask('信号量为什么要减一？'), /信号量第2次操作/)
  assert.doesNotMatch(ask('E-R 图中这一步为什么要这样画？'), /信号量/)
  assert.match(ask('还是没看懂'), /逐一读基数/)
  assert.equal(ask('盒图里的循环条件写在哪里？'), '')
  assert.match(ask('能再说一遍吗'), /嵌套块/)
  assert.doesNotMatch(ask('这题只要答案'), /嵌套块/)
  assert.equal(ask('为什么会下雨？'), '')
  ask('什么是信号量？')
  assert.equal(ask('只要代码，不要解释为什么要使用信号量'), '')
})

test('repeated confusion with given input keeps the same problem, then resets for a new topic', async () => {
  const { ask } = await fixture()
  assert.match(ask('我是初学者，请讲讲插入排序 [4,3,2]'), /入门引导/)
  assert.match(ask('没听懂'), /原题拆解.*暂存/)
  assert.match(ask('还是不懂'), /原题换解.*保留原题/)
  assert.match(ask('帮我检查这样做对吗'), /核对思路/)
  assert.doesNotMatch(ask('我是初学者，什么是向量'), /暂存/)
})
test('switching from a software diagram to an everyday topic forgets diagram reading advice', async () => {
  const { ask } = await fixture()
  for (const q of ['详细讲解怎么做月度预算', '详细讲解如何规划周末', '详细讲解如何选择方案']) {
    assert.match(ask('请详细讲解盒图里多路分支的画法。'), /嵌套块/)
    assert.doesNotMatch(ask(q), /嵌套块/)
    assert.doesNotMatch(ask('再解释一下'), /嵌套块/)
  }
})
