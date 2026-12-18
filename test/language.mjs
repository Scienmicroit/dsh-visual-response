import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'

// This runs against the packaged renderers and a live DSH locale subscription.
export async function englishCards({ page, frame, card, stream, lesson, naturalHeight, button }) {
  const setLocale = (active) => page.evaluate((lang) => window.switchLocale(lang), active)
  await setLocale('en')
  const verify = async () => {
    const text = await frame.locator('body').innerText()
    assert.doesNotMatch(text, /\p{Script=Han}|[。，]|\.[A-Z]|\.\./u)
    assert.equal(await card.locator('.vr-alert').count(), 0)
    await naturalHeight()
  }
  await stream(lesson({ kind: 'derivative', expr: 'x^2', at: 2, h: 1 }), false)
  await frame.getByLabel('Increment h').waitFor()
  await frame.getByText('Tangent slope', { exact: true }).waitFor()
  await verify()
  const dl = page.waitForEvent('download')
  await button('HTML').click()
  const file = '.local/shots/english-derivative.html'
  await (await dl).saveAs(file)
  const offline = await page.context().browser().newPage({ offline: true })
  try {
    offline.setDefaultTimeout(6500)
    await offline.goto(pathToFileURL(file).href)
    await offline.frameLocator('iframe').getByLabel('Increment h').waitFor()
    assert.equal(await offline.locator('html').getAttribute('lang'), 'en')
  } finally {
    await offline.close()
  }
  await stream(lesson({ kind: 'paging', slots: 2, refs: [1, 2, 1, 3], policy: 'fifo' }), false)
  await frame.getByText('Visit 0 / 4', { exact: true }).waitFor()
  for (let i = 0; i < 4; i++) await frame.getByRole('button', { name: 'Next step', exact: true }).click()
  await frame.getByText(/Evict page 1/).waitFor()
  await verify()
  await setLocale('zh')
  await frame.getByText('访问 4 / 4', { exact: true }).waitFor()
  await setLocale('en')
  await frame.getByText('Visit 4 / 4', { exact: true }).waitFor()
  await stream(
    lesson({
      kind: 'quiz',
      question: 'What is 3 × 3?',
      options: ['6', '9'],
      hint: 'Use multiplication.',
      answer: 1,
      why: 'Three groups of three.',
    }),
    false,
  )
  await frame.getByRole('button', { name: 'Hint', exact: true }).click()
  await frame.getByText('Use multiplication.').waitFor()
  await frame.getByRole('button', { name: '9', exact: true }).click()
  await frame.getByText(/Three groups of three/).waitFor()
  await verify()
  await setLocale('zh')
  await frame.getByText('再做一次', { exact: true }).waitFor()

  // The language of the player can change without translating the lesson.
  await stream(
    lesson({ kind: 'derivative', expr: 'x^2', at: 2, h: 1 }, { language: 'en', title: 'Curve' }),
    false,
  )
  await frame.getByLabel('增量 h').waitFor()
  await frame.getByText('Tangent slope', { exact: true }).waitFor()
  await setLocale('en')
  const raw = lesson(
    { kind: 'insertion' },
    { language: 'zh', numbers: [7, 2, 5], title: '插入排序 · 双语' },
  )
  await stream(raw, false)
  await frame.getByLabel('Initial array').fill('9, 3, 1')
  await frame.getByText('Apply', { exact: true }).click()
  await frame.getByLabel('Speed').selectOption('2')
  await frame.getByLabel('Next step', { exact: true }).click()
  const verifyReplay = async (replay) => {
    await replay.getByText('key = 3').waitFor()
    assert.equal(await replay.getByLabel('Initial array').inputValue(), '9, 3, 1')
    assert.equal(await replay.getByLabel('Playback progress').inputValue(), '1')
    assert.equal(await replay.getByLabel('Speed').inputValue(), '2')
    assert.match(await replay.locator('#root').innerText(), /\p{Script=Han}/u)
  }
  await verifyReplay(frame)
  const download = page.waitForEvent('download')
  await button('HTML').click()
  const saved = '.local/shots/bilingual-state.html'
  await (await download).saveAs(saved)
  const filePage = await page.context().browser().newPage({ offline: true })
  try {
    filePage.setDefaultTimeout(6500)
    await filePage.goto(pathToFileURL(saved).href)
    const replay = filePage.frameLocator('iframe')
    await verifyReplay(replay)
    await replay.getByLabel('Next step', { exact: true }).click()
    assert.equal(await replay.getByLabel('Playback progress').inputValue(), '2')
  } finally {
    await filePage.close()
  }
  await page.evaluate((raw) => window.stream(raw, false, 'other-session'), raw)
  await frame.getByLabel('Initial array').waitFor()
  assert.equal(await frame.getByLabel('Initial array').inputValue(), '7, 2, 5')
  await stream(raw, false)
  await verifyReplay(frame)
  await setLocale('zh')
  await frame.getByLabel('初始数组').waitFor()
  assert.equal(await frame.getByLabel('播放进度').inputValue(), '1')

  await stream(
    JSON.stringify({
      title: 'Agenda',
      type: 'board',
      content: {
        items: [
          { kind: 'calendar', events: [{ date: '2026-12-31', name: 'Design review' }] },
          {
            kind: 'table',
            columns: ['Team', 'Count'],
            rows: [
              ['Alpha', 12345],
              ['Beta', 2],
            ],
          },
        ],
      },
    }),
    false,
  )
  const date = frame.getByRole('checkbox', { name: /2026年12月31日.*Design review/ })
  await date.check()
  await frame.getByLabel('筛选所有列').fill('Alpha')
  await frame.locator('tbody tr').getByText('Beta').waitFor({ state: 'detached' })
  await setLocale('en')
  const enDate = frame.getByRole('checkbox', { name: /Dec 31, 2026.*Design review/ })
  await enDate.waitFor()
  assert(await enDate.isChecked())
  assert.equal(await frame.getByLabel('Filter all columns').inputValue(), 'Alpha')
  assert.equal(await frame.locator('tbody tr').count(), 1)
  await frame.getByText('12,345', { exact: true }).waitFor()
  await verify()
  await setLocale('zh')
  await date.waitFor()
  assert(await date.isChecked())
  console.log('PASS date labels, calendar checks, numbers and table filters across languages')
  console.log('PASS mixed-language cards, history, offline replay and session isolation')
  console.log('PASS English math, offline HTML, paging, quiz and bilingual state changes')
}
