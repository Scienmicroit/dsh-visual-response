import assert from 'node:assert/strict'
import test from 'node:test'
import { quizState } from '../engine/quiz-state.js'
import { submitChoice } from '../ui/quiz-submit.js'
import { parseInline } from '../ui/inline.js'
import { instructions } from '../guidance.js'
import { sceneFor, sceneText } from '../scenes.js'
import { omitQuizAnswers, quizPolicy } from '../ui/quiz-answers.js'

test('practice instructions reserve solutions for the card, even with detailed explanations', () => {
  const guide = (q, mode = 'auto') =>
    instructions(sceneFor(q), 'visual-learning', true, '', mode, 'detailed')
  assert.match(guide('讲讲队列'), /题前、题后和文末均勿公布答案/)
  assert.match(guide('请出一道题', 'off'), /纯文字练习也先等用户作答/)
  assert.match(sceneText(sceneFor('来个小测')), /答案只放 answer.*解析只放 why.*只放 feedback/)
  assert.match(guide('Quiz me on stacks.'), /Never give away the answer/)
  assert.match(sceneText(sceneFor('Give me a quiz.')), /Let the card reveal these/)
  assert.doesNotMatch(guide('这道选择题怎么做'), /自行出题/)
  assert.doesNotMatch(sceneText(sceneFor('讲讲队列，不要小测'), true, true), /"quiz"/)
})

test('hide a repeated answer, distractor notes and a separate key, retaining unrelated text', () => {
  const keep = '请先试一试。'
  const end = '## 延伸阅读\n队列和栈都能用数组实现。'
  for (const leak of [
    '正确答案是 **2**。如果选 4，就把队尾当成了队头。',
    '正确选项为 B。\n如果选 A，就弄错了方向。',
    '### 参考答案\n1. B\n2. D\n理由如下。',
    '> **答案**：B\n\n**解析**：先移走队头。',
    '想好再看。正确答案是 2。',
    'B 是正确的。',
    '✅正确答案应该是 2。',
    '如果你的答案是 2，就答对了。',
    'The correct answer is **B**.\nBecause it was first.',
    '### Answer key\n1. C\n2. A',
    '1. Answer: A\n2. Answer: B',
  ]) {
    const text = omitQuizAnswers([keep, leak, end].join('\n'))
    assert.equal(text.replace(/\n+/g, '\n'), keep + '\n' + end, leak)
  }
  const ordinary =
    '答案将在交卷后显示。\n队头是哪个元素？\n\n~~~text\nAnswer: B\n~~~\n\n按自己的节奏作答。\nYour answer is saved locally.'
  assert.equal(omitQuizAnswers(ordinary), ordinary)
})

test('chat questions omit the local key and never disclose from a restored choice', () => {
  const q = {
    question: 'Q',
    options: ['A', 'B'],
    answer: 1,
    hint: 'H',
    why: 'R',
    feedback: ['no', 'ok'],
  }
  const spec = (content) => parseInline(JSON.stringify({ title: 'Q', type: 'lesson', content }))
  const chat = { kind: 'quiz', ...q, grading: 'chat' }
  const saved = spec(chat)
  assert.equal(quizPolicy(saved), 'end')
  assert.deepEqual(JSON.parse(saved.content), {
    kind: 'quiz',
    question: 'Q',
    options: ['A', 'B'],
    hint: 'H',
    grading: 'chat',
  })
  assert.equal(quizState(chat, { choice: 1, reveal: true }).reveal, false)
  for (const choice of [0, 1])
    assert.equal(quizState({ ...chat, grading: 'local' }, { choice }).reveal, true)
  assert.throws(() => spec({ ...chat, grading: 'other' }))
  assert.throws(() => spec({ ...chat, grading: 'local', answer: undefined }))
  assert.throws(() => spec({ kind: 'quizSet', questions: [q, chat] }))
  assert.equal(quizPolicy(spec({ kind: 'quiz', ...q })), 'key')
  assert.equal(quizPolicy(spec({ kind: 'matrix', rows: [[1]] })), undefined)
  assert.match(sceneText(sceneFor('再来一道难一点的。')), /"grading":"chat"/)
  const follow = sceneFor('我选择B选项，请你判定我的答案')
  assert(follow.noQuiz)
  assert.match(instructions(follow, 'visual-learning', true, '', 'auto', 'auto'), /正确选项、推导/)
})

test('only valid letters reach the bound session, once per choice, with retry on rejection', async () => {
  const chat = { kind: 'quiz', grading: 'chat', options: ['untrusted', 'text'] }
  const calls = []
  const binding = {
    session: {
      async prompt(...args) {
        calls.push(args)
        if (calls.length === 1) throw Error('offline')
        return { ok: calls.length > 2 }
      },
    },
  }
  const sessions = { binding: (id) => (id === 'home' ? binding : null) }
  const pick = (i, p = chat, id = 'home') => submitChoice(sessions, binding, id, 'test:choice', p, i)
  for (const invalid of [-1, 2, 1.1, '0', {}, null]) assert.equal(await pick(invalid), null)
  assert.equal(await pick(1, { ...chat, grading: 'local' }), null)
  assert.equal(await pick(1, chat, 'elsewhere'), null)
  assert.equal(calls.length, 0)
  assert.equal(await pick(0), null)
  assert.equal(await pick(0), null)
  assert.deepEqual(await Promise.all([pick(1), pick(0)]), [1, 1])
  assert.equal(calls.length, 3)
  assert.deepEqual(calls.at(-1), [[{ type: 'text', text: '我选择B选项，请你判定我的答案' }], 'queue'])
})

test('copy from an unmounted quiz respects saved progress and stops at the next card', async (t) => {
  const { answerParts, answerText } = await import('../ui/copy.js')
  const { parseInline } = await import('../ui/inline.js')
  const { progressKey, inlineScope } = await import('../ui/progress.js')
  const quiz = JSON.stringify({
    type: 'lesson',
    title: '练习',
    content: { kind: 'quiz', question: 'Q?', options: ['蓝', '红'], answer: 1, why: '标准解析' },
  })
  const matrix = JSON.stringify({
    type: 'lesson',
    title: '例题',
    content: {
      kind: 'matrix',
      rows: [
        [2, 0],
        [0, 2],
      ],
    },
  })
  const fence = (raw) => '```dsh-visual\n' + raw + '\n```'
  const tokens = answerParts(
    ['开场', fence(quiz), '正确答案是 B。', fence(matrix), '答案是单位矩阵的两倍。'].join('\n\n'),
  )
  const key = progressKey(inlineScope('example', 'reply', 0, quiz), null, parseInline(quiz))
  let state = {}
  function mock(name, value) {
    const prior = Object.getOwnPropertyDescriptor(globalThis, name)
    Object.defineProperty(globalThis, name, { value, configurable: true })
    t.after(() => {
      if (prior) Object.defineProperty(globalThis, name, prior)
      else delete globalThis[name]
    })
  }
  mock('document', { querySelectorAll: () => [] })
  mock('localStorage', { getItem: (id) => (id === key ? JSON.stringify({ state }) : null) })
  const copy = () =>
    answerText(tokens, 'example', ['reply'], () => assert.fail('unexpected record request'))
  const before = await copy()
  assert.match(before, /开场.*练习.*例题.*答案是单位矩阵的两倍/s)
  assert.doesNotMatch(before, /标准解析|正确答案是/)
  state = { choice: 1 }
  assert.match(await copy(), /标准解析/)
  const twice = answerParts(fence(quiz) + '\n' + fence(quiz))
  const text = await answerText(twice, 'example', ['reply'])
  assert.equal(text.match(/标准解析/g)?.length, 1)
  for (const nodes of [[], ['reply', 'new-reply']])
    assert.doesNotMatch(await answerText(twice, 'example', nodes), /标准解析/)
  assert.doesNotMatch(await copy(), /正确答案是 B/)
})

test('historical grading quotes only the validated question and options, in card language', async () => {
  const { gradeRequest } = await import('../ui/quiz-submit.js')
  const q = { question: 'Which value?\nNext line', options: ['7', '9'], answer: 1, why: 'secret' }
  const message = gradeRequest(q, 1, { quote: true, language: 'en' })
  assert.match(message, /I choose option B.*grade my answer/)
  assert.deepEqual(JSON.parse(message.slice(message.indexOf('{'))), {
    question: q.question,
    options: q.options,
  })
  assert.ok(sceneFor(message).gradingReply)
  assert.ok(sceneFor(gradeRequest(q, 0, { quote: true, language: 'zh' })).gradingReply)
  assert.doesNotMatch(gradeRequest(q, 0, { quote: false, language: 'en' }), /Which value/)
})
