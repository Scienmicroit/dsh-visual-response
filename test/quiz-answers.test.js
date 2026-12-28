import assert from 'node:assert/strict'
import test from 'node:test'
import { quizState } from '../engine/quiz-state.js'
import { submitChoices } from '../ui/quiz-submit.js'
import { question } from '../ui/question.js'
import { parseInline } from '../ui/inline.js'
import { instructions } from '../guidance.js'
import { sceneFor, sceneText } from '../scenes.js'
import { omitQuizAnswers, quizPolicy, quizSource } from '../ui/quiz-answers.js'

test('practice instructions reserve solutions for the card, even with detailed explanations', () => {
  const guide = (q, mode = 'auto') =>
    instructions(sceneFor(q), 'visual-learning', true, '', mode, 'detailed')
  assert.match(guide('讲讲队列'), /题前、题后和文末均勿公布答案/)
  assert.match(guide('请出一道题', 'off'), /纯文字练习也先等用户作答/)
  assert.match(sceneText(sceneFor('来个小测')), /答案只放 answer.*解析只放 why.*只放 feedback/)
  assert.match(guide('Quiz me on stacks.'), /Never give away the answer/)
  assert.match(sceneText(sceneFor('Give me a quiz.')), /Let the card reveal these/)
  assert.match(sceneText(sceneFor('出三道选择题')), /优先用 layout:"paged".*"vertical".*"horizontal"/)
  assert.match(
    sceneText(sceneFor('Give me three multiple-choice questions.')),
    /Prefer layout:"paged".*"vertical".*"horizontal"/,
  )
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
  const pick = async (choice, quiz = chat, id = 'home') => {
    const result = await submitChoices(sessions, binding, id, [{ key: 'test:choice', quiz, choice }])
    return result?.[0] ?? null
  }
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
  const archived = answerParts(fence(quiz) + '\n### Answer key\n#### 1. B\nsecret\n## Extension\nMore')
  const safe = await answerText(archived, 'example', ['reply'], undefined, undefined, true)
  assert.match(safe, /练习.*Extension.*More/s)
  assert.doesNotMatch(safe, /secret|1\. B|标准解析/)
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

test('a batch queues one ordered grading message with no local answer keys', async () => {
  const calls = []
  const binding = {
    session: {
      prompt: async ([{ text }]) => {
        calls.push(text)
        return { ok: true }
      },
    },
  }
  const sessions = { binding: () => binding }
  const items = [1, 0].map((choice, i) => ({
    key: 'test:' + i,
    choice,
    quiz: { kind: 'quiz', grading: 'chat', question: 'Q\n' + i, options: ['One', 'Two'], why: 'secret' },
  }))
  const send = () => submitChoices(sessions, binding, 'home', items)
  items[1].choice = -1
  assert.equal(await send(), null)
  items[1].choice = 0
  assert.deepEqual(await Promise.all([send(), send()]), [
    [1, 0],
    [1, 0],
  ])
  assert.equal(calls.length, 1)
  assert.ok(sceneFor(calls[0]).gradingReply)
  assert.doesNotMatch(calls[0], /secret/)
  assert.deepEqual(
    JSON.parse(calls[0].slice(calls[0].indexOf('['))).map((q) => q.choice),
    ['B', 'A'],
  )
})

test('quiz follow-up and source disclose solutions only after complete submission', () => {
  const q = { question: 'Q', options: ['Alpha', 'Beta'], answer: 0, why: 'secret' }
  const set = { kind: 'quizSet', questions: Array.from({ length: 12 }, () => q) }
  const spec = { title: 'Review', type: 'lesson', content: JSON.stringify(set) }
  const follow = (state) => question({ spec, version: 1 }, { state }, 'secret')
  const answers = Array(12).fill(0)
  answers[11] = 1
  for (const state of [{ answers }, { submitted: true, answers: [0, null] }, { answers, retry: [11] }]) {
    assert.doesNotMatch(follow(state), /secret|Alpha|Beta|我的选择|错题题号/)
    assert.doesNotMatch(quizSource(set, state), /secret|"answer"/)
  }
  const state = { submitted: true, answers }
  assert.match(follow(state), /得分 11 \/ 12.*错题题号 12.*第 12 题.*B\. Beta.*A\. Alpha/s)
  assert.match(quizSource(set, state), /secret/)
})

test('plain practice hides answer sections across subheadings and cards only on the question turn', async () => {
  const { practiceTurn, practiceParts } = await import('../ui/quiz-answers.js')
  const practice = (text) =>
    practiceTurn(
      {
        locations: { getTurn: () => [1] },
        nodes: new Map([[1, { kind: 'user', data: { content: [{ type: 'text', text }] } }]]),
      },
      1,
    )
  for (const request of [
    'Give me two challenging multiple-choice problems on elasticity.',
    '我想做三道关于气候的单选题。',
    'Create a three-question multiple-choice quiz.',
  ]) {
    assert(practice(request))
    const scene = sceneFor(request)
    assert(scene.keys.includes('quiz') && scene.multiQuiz)
  }
  for (const text of [
    '这道选择题怎么做？',
    'Please solve this quiz',
    '1A 2B',
    '请逐题判定我的选择并分别解析。\n> Quiz data only {}',
    '出三道题，附答案',
  ])
    assert(!practice(text))
  for (const header of ['## Answers and reasoning', '**答案及解析**', '### Solutions']) {
    const q = 'Which is larger?\nA. 5\nB. 3'
    assert.equal(
      practiceParts([
        q + '\n' + header + '\n### First: A\nBecause...\n~~~\n5\n~~~',
        { raw: 'answer graph' },
        'more',
      ]).join(''),
      q,
    )
  }
})
test('legacy quiz keys stop at a new section without exposing answer subheadings', async () => {
  const { practiceParts } = await import('../ui/quiz-answers.js')
  const legacy = { policy: 'key', text: 'Question' }
  const tail = '### Answer key\n#### 1. A\nsecret\n## More exercises\nTry subtraction.'
  const parts = practiceParts([legacy, '答案是 B。\n## Next', legacy, tail])
  assert.deepEqual(parts, [legacy, '## Next', legacy, '## More exercises\nTry subtraction.'])
  for (const other of [{ policy: 'end' }, { text: 'Chart' }]) {
    assert.deepEqual(practiceParts([other, tail]), [other, ''])
  }
  assert.deepEqual(practiceParts(['## Answers', legacy, tail]), ['', '', ''])
  assert.deepEqual(practiceParts([legacy, '**答案及解析**\n### 1. B\nsecret']), [legacy, ''])
})

test('answer format examples are not revealed and do not swallow the next question', async () => {
  const { practiceParts } = await import('../ui/quiz-answers.js')
  for (const invitation of [
    'Respond with your choices (for example, “1C 2B 3B”).',
    '请按格式回复：1.A、2.B、3.C',
    '例如 A, B, C',
    '答案可以一次写成「1.A 2.B 3.C」。',
    '1C 2B',
  ]) {
    assert.equal(
      practiceParts([invitation + '\n1. Select a planet.\nA. Mars\nB. Pluto'])[0],
      '1. Select a planet.\nA. Mars\nB. Pluto',
    )
  }
  assert.deepEqual(practiceParts(['按题号作答。', 'Answer by number.']), [
    '按题号作答。',
    'Answer by number.',
  ])
})

test('nested quiz recovery accepts unambiguous wrappers only and preserves grading rules', async () => {
  const { validate } = await import('../spec.js')
  const q = { kind: 'quiz', question: 'Which?', options: ['x', 'y'], answer: 0, why: 'SECRET' }
  const spec = (content) => ({ title: 'Test', type: 'lesson', content })
  const parse = (content) => JSON.parse(parseInline(JSON.stringify(spec(content))).content)
  assert.deepEqual(parse({ steps: [q], title: 'SECRET' }), q)
  const chat = parse({ steps: [{ ...q, grading: 'chat' }] })
  assert.equal(chat.grading, 'chat')
  assert(!('answer' in chat || 'why' in chat))
  for (const layout of ['horizontal', 'vertical', 'paged']) {
    const input = { kind: 'quiz', items: [q, q], layout }
    const expected = { kind: 'quizSet', questions: [q, q], layout }
    assert.deepEqual(parse(input), expected)
    assert.deepEqual(JSON.parse(validate(spec(JSON.stringify(input))).content), expected)
  }
  for (const p of [
    { steps: [q], extra: 5 },
    { steps: [q, { kind: 'trace' }] },
    { steps: [q], questions: [q] },
    { steps: [{ ...q, answer: 4 }] },
    { steps: [q, q], layout: 'unknown' },
    { kind: 'trace', steps: [q] },
  ])
    assert.throws(() => parse(p))
})
test('invalid quizzes never expose their payload in copy or repair summaries', async () => {
  const { failedQuiz } = await import('../ui/quiz-answers.js')
  const { unavailable } = await import('../ui/copy.js')
  for (const raw of [
    '{"type":"lesson","title":"SECRET","content":{"steps":[{"answer":2,"why":"SECRET"}]}}',
    '{"kind":"quizSet","questions":',
    '{"options":["SECRET"],',
    '{"type":"lesson","content":"{\\"answer\\":3}"}',
  ]) {
    assert(failedQuiz(raw))
    assert.doesNotMatch(unavailable(raw), /SECRET|answer":/)
  }
  assert.equal(unavailable('{"title":"Data","type":"chart"}'), 'Data')
})

test('copy keeps only the corrected quiz when the questions and options match', async () => {
  const { answerText } = await import('../ui/copy.js')
  const card = (title, name) => ({
    raw: JSON.stringify({
      type: 'lesson',
      title,
      content: {
        kind: 'quizSet',
        layout: 'vertical',
        questions: [name, 'Two?'].map((question) => ({
          question,
          options: ['yes', 'no'],
          answer: 0,
          why: 'Secret',
        })),
      },
    }),
  })
  const old = globalThis.document
  try {
    globalThis.document = { querySelectorAll: () => [] }
    for (const q of ['One?', 'Other?']) {
      const text = await answerText(
        [card('Old', 'One?'), 'Wait, a typo. Secret.', card('New', q)],
        'session',
        ['r'],
      )
      assert.match(text, /New/)
      assert.doesNotMatch(text, /Secret|typo/)
      assert.equal(text.includes('Old'), q === 'Other?')
    }
  } finally {
    if (old) globalThis.document = old
    else delete globalThis.document
  }
})
