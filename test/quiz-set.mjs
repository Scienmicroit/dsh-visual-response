import assert from 'node:assert/strict'

export async function quizSet({ page, frame, stream, naturalHeight, card }) {
  const questions = [
    {
      question: '执行结束时，x 的值是多少？',
      diagram: { kind: 'ns', blocks: ['x = 3', { if: 'x > 3', then: ['x = 6'] }] },
      options: ['3', '6'],
      hint: '注意不等号的方向和边界。',
      answer: 0,
      why: '3 不大于 3，跳过赋值。',
    },
    {
      question: '先判断再执行的循环，最少执行几次？',
      options: ['一次', '零次', '两次'],
      answer: 1,
      feedback: ['这是先执行再判断的情况。', '', ''],
      why: '第一次判断就可能为假。',
    },
    {
      question: '两条上下排列的赋值语句采用哪种结构？',
      options: ['顺序结构', '选择结构'],
      answer: 0,
      why: '按从上到下的次序执行。',
    },
  ]
  const raw = JSON.stringify({
    title: '控制结构自测',
    type: 'lesson',
    content: { kind: 'quizSet', questions },
  })
  const click = (name) => frame.getByRole('button', { name, exact: true }).click()
  const radio = (i) => frame.getByRole('radio').nth(i)
  const grades = () => page.evaluate(() => window.setGrades)
  const remount = async () => {
    await page.evaluate((code) => window.stream(code, false, 'fresh'), raw)
    await frame.getByText('已答 0 / 3').waitFor()
    await stream(raw, false)
  }
  await page.evaluate(() => {
    window.setGrades = []
    window.captureGrade = ({ data }) => {
      if (data?.event === 'grade') window.setGrades.push([data.data.frame, data.data.correct])
    }
    window.addEventListener('message', window.captureGrade)
  })
  await stream(raw, false)
  await frame.locator('.qset .ns').waitFor()
  await click('查看提示')
  await frame.getByText(questions[0].hint).waitFor()
  await radio(1).click()
  await radio(0).click()
  await naturalHeight()
  await remount()
  await frame.getByText('已答 1 / 3').waitFor()
  assert(await radio(0).isChecked())
  await click('第 3 题，未答')
  await radio(0).click()
  await click('统一交卷')
  await frame.locator('.qset-warning').filter({ hasText: '第 2 题' }).waitFor()
  assert(await radio(0).evaluate((node) => node === document.activeElement))
  await radio(0).click()
  assert.doesNotMatch(await frame.locator('#root').innerText(), /解析|正确答案|第一次判断|答错/)
  assert.deepEqual(await grades(), [])

  await click('统一交卷')
  await frame.getByText('得分 2 / 3').waitFor()
  await frame.getByText('正确率 66.7%').waitFor()
  await frame.getByText(questions[1].feedback[0]).waitFor()
  assert.match(await frame.locator('.qset-details').innerText(), /第一次判断就可能为假/)
  assert(await frame.locator('.qset-option.qset-error svg[data-glyph="cross"]').isVisible())
  assert.match(await frame.locator('.qset-option.qset-error').innerText(), /一次.*你的选择/s)
  assert.match(await frame.locator('.qset-option.qset-done').innerText(), /零次.*正确答案/s)
  await naturalHeight()
  await card.screenshot({ path: '.local/shots/quiz-set.png' })
  await card.getByRole('button', { name: '追问', exact: true }).click()
  const text = await card.getByLabel('追问内容').inputValue()
  assert.match(text, /第 2 题/)
  assert.doesNotMatch(text, /第一次判断|正确答案|零次|我的选择/)
  await card.getByRole('button', { name: '关闭', exact: true }).click()
  await remount()
  await frame.getByText('得分 2 / 3').waitFor()
  await click('第 1 题，答对')
  await frame.getByText(/跳过赋值/).waitFor()
  assert.deepEqual(await grades(), [
    [0, true],
    [1, false],
    [2, true],
  ])
  await click('错题重练')
  await frame.getByText('已答 0 / 1').waitFor()
  assert.equal(await frame.locator('.qset-numbers button').count(), 1)
  assert.equal(await frame.locator('input:checked').count(), 0)
  await radio(1).click()
  await frame.getByText('已答 1 / 1').waitFor()
  await naturalHeight()
  await remount()
  await frame.getByText('已答 1 / 1').waitFor()
  assert(await radio(1).isChecked())
  await page.locator('.vr-loading').waitFor({ state: 'hidden' })
  await naturalHeight()
  await click('统一交卷')
  await frame.getByText('正确率 100%').waitFor()
  await page.waitForFunction(() => window.setGrades.length >= 4)
  assert.deepEqual(await grades(), [
    [0, true],
    [1, false],
    [2, true],
    [1, true],
  ])
  assert.equal(await frame.getByRole('button', { name: '错题重练' }).count(), 0)

  const size = page.viewportSize()
  await page.setViewportSize({ width: 390, height: 760 })
  await frame.locator('html').evaluate((node) => node.classList.add('dark'))
  await naturalHeight()
  await click('重新答题')
  await frame.getByText('已答 0 / 3').waitFor()
  await naturalHeight()
  await radio(0).click()
  await frame.getByText('已答 1 / 3').waitFor()
  await card.locator('[data-vr-menu=more]').click()
  await card.getByRole('button', { name: '重置', exact: true }).click()
  await frame.getByText('已答 0 / 3').waitFor()
  assert.equal(await frame.locator('input:checked').count(), 0)
  assert.equal((await grades()).length, 4)
  await page.evaluate(() => {
    window.removeEventListener('message', window.captureGrade)
    delete window.captureGrade
    delete window.setGrades
  })
  await page.setViewportSize(size)
  console.log('PASS quizSet grading, missing answers, review, retry, restore, reset and private summary')
}
