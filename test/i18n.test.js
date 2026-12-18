import { test } from 'node:test'
import assert from 'node:assert/strict'
import { hints as zhHints } from '../locale/components.zh.js'
import { hints as enHints } from '../locale/components.en.js'
import { turnLanguages } from '../locale/turn.js'
import { turnLanguage, instructions } from '../guidance.js'
import { sceneFor, sceneText, illustration } from '../scenes.js'
import { createAdaptive } from '../adaptive.js'
import { installPresetNames, localizePresetState } from '../ui/preset-names.js'
import { zh, en } from '../ui/messages.js'
import { calendarLabel, numberLabel, compareLabels } from '../locale/format.js'
import { resolveLanguage, setLanguage, narrative, local } from '../locale/language.js'
import { validate } from '../spec.js'
import { sortRun } from '../engine/steps.js'
import { progress } from '../timeline.js'

test('localized component guides have matching keys and load only relevant instructions', () => {
  assert.deepEqual(Object.keys(enHints).sort(), Object.keys(zhHints).sort())
  for (const [key, hint] of Object.entries(enHints)) {
    assert(hint.trim() && zhHints[key].trim(), key)
    assert.doesNotMatch(hint, /\p{Script=Han}/u, key)
  }
  const q = 'Explain insertion sort step by step on [4,2,3].'
  const scene = sceneFor(q)
  const guide = [
    instructions(scene, 'visual-learning', true, '', 'rich', 'normal'),
    sceneText(scene, true, true, 'rich'),
    illustration(scene, 'rich', true),
  ].join('\n')
  assert.match(guide, /Visual Learning/)
  assert.match(guide, /insertion/)
  assert.doesNotMatch(guide, /\p{Script=Han}|Visual Chat|gantt/iu)
  const learning = createAdaptive({
    learningEnabled: () => true,
    get: () => ({ mode: 'auto', detail: 'normal' }),
  })
  learning.prepare('a', q)
  assert.match(learning.hint('a'), /Adaptive explanation/)
  assert.doesNotMatch(learning.hint('a'), /\p{Script=Han}/u)
  learning.prepare('a', '请分步解释插入排序')
  assert.match(learning.hint('a'), /\p{Script=Han}/u)
})
test('reply language and requested visual language are independent for each question', () => {
  for (const [q, english, chart] of [
    ['请用英文解释导数', true, 'en'],
    ['Please explain insertion sort in Chinese.', false, 'zh'],
    ['用中文讲解 FIFO，图表用英文', false, 'en'],
    ['Explain FIFO with Chinese labels', true, 'zh'],
    ['这几个 FIFO page fault 是怎么发生的？', false, 'zh'],
    ['解释这段话 “reply in English”\n> chart in English', false, 'zh'],
    ['Explain this.\nCurrent view for reference only\n请用中文，图表用中文', true, 'en'],
  ]) {
    const result = turnLanguages(q)
    assert.equal(result.english, english, q)
    assert.equal(result.chartLanguage, chart, q)
  }
  assert.match(
    turnLanguage(sceneFor('Explain insertion sort with Chinese labels'), 'auto'),
    /"language":"zh"/,
  )
  assert.match(turnLanguage(sceneFor('解释插入排序，图表用英文'), 'auto'), /"language":"en"/)
  assert.throws(
    () => validate({ title: 'bad', type: 'lesson', content: '{}', language: 'en" onclick="bad' }),
    /Invalid chart language/,
  )
})
test('localized preset rows leave the DSH store, user names and unrelated modes untouched', () => {
  const chat = Object.freeze({ id: 'visual-chat', name: zh.chatName, description: zh.chatDescription })
  const lesson = { id: 'visual-learning', name: zh.learningName, description: 'custom' }
  const other = { ...chat, id: 'other' }
  const renamed = { ...chat, name: 'mine' }
  const original = { options: [chat, lesson, other, renamed], error: { preset: chat } }
  const localized = localizePresetState(original, en)
  assert.deepEqual(
    localized.options.map((r) => r.name),
    ['Visual Chat', 'Visual Learning', zh.chatName, 'mine'],
  )
  assert.equal(localized.options[0].description, en.chatDescription)
  assert.equal(localized.options[1].description, 'custom')
  assert.equal(localized.options[2], other)
  assert.equal(localized.options[3], renamed)
  assert.equal(localized.error.preset.name, 'Visual Chat')
  assert.equal(localizePresetState({ rows: [lesson] }, en).rows[0].name, 'Visual Learning')
  assert.equal(localizePresetState(original, zh), original)
  assert.equal(original.options[0].name, zh.chatName)
})
test('UI follows locale, tagged explanations follow content and untagged cards fall back', (t) => {
  t.after(() => setLanguage('zh'))
  assert.equal(resolveLanguage('zh_Hant'), 'zh')
  assert.equal(resolveLanguage('fr-FR'), 'en')
  setLanguage('en-GB', 'zh')
  assert.equal(local('播放', 'Play'), 'Play')
  assert.equal(progress('paging', 0, 3), 'Visit 0 / 2')
  assert.match(sortRun('insertion', [2, 1]).frames[0].note, /\p{Script=Han}/u)
  setLanguage('zh-CN', 'en')
  assert.doesNotMatch(sortRun('insertion', [2, 1]).frames[0].note, /\p{Script=Han}/u)
  setLanguage('zh')
  assert.equal(narrative('原图', 'Original'), '原图')
})
test('dates stay on the same calendar day and numeric sorting follows region', (t) => {
  t.after(() => setLanguage('zh'))
  setLanguage('en')
  assert.equal(calendarLabel('2026-12-31'), 'Dec 31, 2026')
  assert.equal(calendarLabel('2026-12-31', 'weekday'), 'Thu')
  assert.equal(numberLabel(12345.567, true), '12,345.57')
  assert.equal(numberLabel(0.00000025), '0.00000025')
  assert(compareLabels('row 2', 'row 10') < 0)
  setLanguage('zh')
  assert.match(calendarLabel('2026-12-31'), /12月31日/)
  assert(compareLabels('第2项', '第10项') < 0)
})

test('DSH settings uses one section, restores its view and tolerates read-only slots', () => {
  const entry = {
    options: { id: 'agent-presets' },
    locale: 'settings.agentPreset',
    component: () => null,
    inject: () => ({}),
  }
  const original = entry.component
  const mount = (view) => {
    let unmount
    installPresetNames({
      slots: {
        entries: () => [view],
        inject: (name, fn) => {
          if (name === 'settings.section') unmount = fn()
        },
        subscribe: () => () => {},
        register: () => assert.fail('must not duplicate the settings tab'),
      },
    })
    return unmount
  }
  const unmount = mount(entry)
  assert.notEqual(entry.component, original)
  unmount()
  assert.equal(entry.component, original)
  mount(Object.freeze({ ...entry }))()
  const release = mount(entry)
  const replacement = () => null
  entry.component = replacement
  release()
  assert.equal(entry.component, replacement)
})

test('equivalent expense questions load the same guides and keep the denominator explicit', () => {
  const zhBudget = sceneFor(
    '每月收入 12000 元，房租 4500 元，吃饭 1800 元，交通 600 元。这几项支出各占多少，还剩多少？',
  )
  const enBudget = sceneFor(
    'My monthly income is 12,000 yuan. I spend 4,500 on rent, 1,800 on food and 600 on transit. What share goes to each and how much is left?',
  )
  assert.deepEqual(zhBudget.keys, ['budget', 'chart'])
  assert.deepEqual(enBudget.keys, zhBudget.keys)
  assert.match(sceneText(enBudget, true, false, 'rich'), /shares of (?:total spending|income)/)
  assert.match(sceneText(zhBudget, true, false, 'rich'), /总支出/)
  for (const q of ['I spent $750 on supplies.', 'I spend 1400 on rent.', 'Compare my weekly expenses.'])
    assert(sceneFor(q).keys.includes('budget'), q)
  for (const q of [
    'How should I spend 2 hours at the airport?',
    'Can you share a book?',
    'Calculate the monthly average temperature.',
  ])
    assert(!sceneFor(q).keys.includes('budget'), q)
})
