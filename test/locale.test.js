import { sorts } from '../lessons.js'
import { turnLanguage } from '../guidance.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { connectLocale, t } from '../ui/locale.js'
import { en, zh } from '../ui/messages.js'
import { languageId, setLanguage } from '../locale/language.js'
import { progress, predictionTarget, frameFor } from '../timeline.js'
import { sortRun, sortStage, sortTotal } from '../engine/steps.js'
import { paging, systemSummary, stageNames } from '../engine/systems.js'
import { lessonControls, detailNote } from '../math.js'
import { figureText } from '../ui/copy-text.js'
import { sceneFor, sceneText, ordinary } from '../scenes.js'

test('native DSH locale subscription, dictionary parity, fallback and cleanup', () => {
  assert.deepEqual(Object.keys(zh).sort(), Object.keys(en).sort())
  assert(!Object.hasOwn(en, 'reasoning'))
  let active = 'zh',
    notify,
    dictionaries
  const stop = connectLocale({
    getSnapshot: () => ({ active }),
    register(id, entries) {
      assert.equal(id, 'dsh-visual-response')
      dictionaries = entries
      return () => {
        dictionaries = undefined
      }
    },
    bind: () => (key) => (dictionaries[active] ?? dictionaries.en)[key],
    subscribe(listener) {
      notify = listener
      return () => {
        notify = undefined
      }
    },
  })
  assert.equal(t('full'), '全屏')
  for (active of ['en', 'fr', 'zh']) {
    notify()
    assert.equal(languageId(), active === 'zh' ? 'zh' : 'en')
    assert.equal(t('full'), active === 'zh' ? '全屏' : 'Full screen')
  }
  stop()
  assert.equal(notify, undefined)
  assert.equal(dictionaries, undefined)
})

test('localized engine preserves pass and event semantics, values, math warnings and user text', (t) => {
  t.after(() => setLanguage('zh'))
  setLanguage('en-US')
  const run = sortRun('insertion', [7, 3, 5, 2])
  assert.equal(sortStage('insertion', run.frames, 0), 'Initial state')
  assert.equal(sortStage('insertion', run.frames, 1), 'Pass 1')
  assert.equal(sortTotal(run), '3 passes total')
  assert.equal(sortTotal(sortRun('insertion', [7, 3])), '1 pass total')
  assert.deepEqual(run.frames.at(-1).values, [2, 3, 5, 7])
  assert.equal(progress('paging', 0, 5), 'Visit 0 / 4')
  assert.equal(progress('trace', 0, 5), 'Snapshot 1 / 5')
  assert.equal(predictionTarget('queue', 0), 'Operation 1')
  assert.equal(stageNames.EX, 'Execute')
  const result = paging([1, 2, 1, 3], 2, 'fifo').at(-1)
  assert.match(
    systemSummary({ kind: 'paging' }, { policy: 'fifo', slots: 2 }, result),
    /Faults 3, hits 1, replacements 1/,
  )
  assert.match(lessonControls({ kind: 'derivative' })[0].label, /tangency/)
  assert.match(detailNote({ mode: 'sketch' }), /cannot serve as a formal graph/)
  const text = figureText({
    type: 'lesson',
    title: '保留标题',
    content: '{"kind":"insertion"}',
    numbers: [7, 3, 5, 2],
    static: true,
  })
  assert(text.includes('保留标题'))
  assert.doesNotMatch(text.replaceAll('保留标题', ''), /\p{Script=Han}/u)
  setLanguage('zh-CN')
  assert.equal(stageNames.EX, '执行')
  assert.equal(progress('paging', 0, 5), '访问 0 / 4')
})

test('English links use domain numbering independent of the UI language', () => {
  assert.equal(frameFor('Step 2 · Save key', 'insertion'), 1)
  assert.equal(frameFor('Visit 2 · Hit', 'paging'), 2)
  assert.equal(frameFor('Cycle 3 · ID', 'pipeline'), 3)
  assert.equal(frameFor('Snapshot 3 · x changed', 'trace'), 2)
  assert.equal(frameFor('Time 0 · No jobs yet', 'schedule'), 0)
  assert.equal(frameFor('Operation 1 · Push', 'stack'), 1)
  assert.equal(frameFor('Visit 2 · Incompatible', 'pipeline'), null)
  assert.equal(frameFor('Visit 0 · Start', 'paging'), null)
})

test('English topic routing and follow-ups stay in the corresponding scene', () => {
  for (const [q, key] of [
    ['Explain insertion sort.', 'sort'],
    ['A scatter plot of travel times', 'chart'],
    ['Compare pie charts and histograms', 'chart'],
    ['Draw a sequence diagram', 'diagram'],
    ['How many page faults occur under FIFO?', 'system'],
    ['Explain semaphore operations', 'system'],
    ['Explain a binary tree traversal', 'structures'],
    ['Describe binary search', 'trace'],
    ['What is a use case diagram?', 'software'],
    ['Explain Nassi–Shneiderman diagrams', 'ns'],
    ['How does an inclined plane work?', 'incline'],
    ['Compare chord length and arc length', 'chord'],
    ['What are derivatives?', 'calculus'],
    ['Explain sine and cosine', 'curve'],
    ['Show a decision matrix', 'decision'],
  ]) {
    const scene = sceneFor(q)
    assert(scene.keys.includes(key), q)
    assert(ordinary(scene, true), q)
  }
  assert(!sceneFor('a haystack').keys.includes('structures'))
  assert(sceneFor('Change the previous chart').keys.includes('revision'))
  assert.deepEqual(sceneFor('Why?', sceneFor('What is a binary tree?')).keys, ['structures'])
  assert.equal(sceneFor('Walk me through the attached image', null, true).material, true)
  assert.equal(sceneFor('Compare these in detail').complex, true)
  assert.equal(sceneFor('Give me three practice questions').multiQuiz, true)
})
test('English opt-outs do not spill across charts, quizzes, detail, interaction and tool access', () => {
  for (const q of [
    'No diagrams, please. Explain insertion sort.',
    'Text-only explanation of stacks',
    'Don’t draw a chart of these data.',
  ]) {
    const s = sceneFor(q)
    assert(s.plain, q)
    assert.equal(sceneText(s, true, true), '')
  }
  const q = sceneFor('No quiz, please. Explain binary search.')
  assert(q.noQuiz && !q.keys.includes('quiz') && !q.plain)
  assert(sceneFor('Explain the derivative without a sketch').noMathDetail)
  const fixed = sceneFor('Explain FIFO page replacement. No interactive charts.')
  assert(fixed.fixed && !fixed.plain && !fixed.explore)
  const mix = sceneFor('Don’t limit interactive charts. Both static and interactive visuals are fine.')
  assert(!mix.fixed && !mix.plain && !mix.explore)
  assert.equal(sceneFor("Look up the latest news. Don't browse the web.").web, false)
  assert.equal(
    sceneFor('Use this link https://example.com/ ' + 'x'.repeat(2500) + ' without web access').noWeb,
    true,
  )
  assert.equal(
    sceneFor('Explain this step\nCurrent view for reference only.\nGive me a quiz').keys.length,
    0,
  )
})

test('turn language follows current prose without exposing user data or overriding explicit constraints', () => {
  const question = sceneFor('With two empty frames, how many page faults occur under FIFO? secret-text')
  const hint = turnLanguage(question, 'rich')
  assert.match(hint, /Answer in English unless the user requests otherwise/)
  assert.match(hint, /inline dsh-visual/)
  assert.doesNotMatch(hint, /secret-text/)
  assert.equal(turnLanguage(sceneFor('看这次 FIFO 分析', question), 'rich'), '')
  assert.equal(turnLanguage(sceneFor('只讲原理\n> Explain the code'), 'auto'), '')
  assert.equal(turnLanguage(question, 'off'), '')
  assert.doesNotMatch(
    turnLanguage(sceneFor('Explain stack operations. No diagrams.'), 'rich'),
    /dsh-visual/,
  )
  assert.doesNotMatch(
    turnLanguage(sceneFor('Explain FIFO page faults. Static chart only.'), 'rich'),
    /playback/,
  )
})
test('English run explanations compose complete sentences across policies and sort types', () => {
  setLanguage('en')
  try {
    for (const policy of ['fifo', 'lru', 'opt', 'clock']) {
      const note = paging([1, 2, 1, 3], 2, policy).at(-1).note
      assert(note.startsWith('Evict page ' + (policy === 'lru' ? 2 : 1) + ', which '))
      assert.match(note, /which \w.*\. Load page 3\./)
      assert.doesNotMatch(note, /\.\.|  /)
    }
    for (const kind of sorts)
      for (const step of sortRun(kind, [7, 3, 5, 2]).frames)
        assert.doesNotMatch(step.note, /\p{Script=Han}|[。，]|\.[A-Z]|\b1 (?:elements|pairs|places)\b/u)
  } finally {
    setLanguage('zh')
  }
})
