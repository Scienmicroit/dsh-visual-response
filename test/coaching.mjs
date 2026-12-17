import assert from 'node:assert/strict'
export async function coaching({ page, frame, stream, card, naturalHeight, button }) {
  const lesson = {
    title: '判断输出',
    type: 'lesson',
    content: {
      kind: 'quiz',
      diagram: { kind: 'ns', blocks: ['w = 3', { if: 'w > 3', then: ['w = 9'] }] },
      question: '最后 w 等于多少？',
      hint: '注意比较符号中有没有等号。',
      options: ['3', '9'],
      feedback: ['', '条件要求严格大于。'],
      answer: 0,
      why: '3 不大于 3，赋值被跳过。',
    },
  }
  const raw = JSON.stringify(lesson)
  await stream(raw, false)
  const click = (name) => frame.getByRole('button', { name, exact: true }).click()
  await frame.locator('.quiz-sheet .ns').waitFor()
  await click('给我提示')
  await frame.getByText(lesson.content.hint).waitFor()
  await click('9')
  await frame.getByText(/条件要求严格大于/).waitFor()
  assert(!(await frame.locator('#root').innerText()).includes(lesson.content.why))
  await naturalHeight()
  await card.screenshot({ path: '.local/shots/quiz-hint.png' })
  await button('追问').click()
  const text = await page.getByLabel('追问内容').inputValue()
  assert(text.includes('我的选择为 9') && !text.includes(lesson.content.why))
  await button('关闭').click()
  await click('查看解析')
  await frame.getByText(/3 不大于 3/).waitFor()
  await click('重新作答')
  assert.equal(await frame.locator('.grade').count(), 0)
  await click('3')
  await frame.locator('.grade.right').waitFor()
  await frame.getByText('已作答 2 次').waitFor()
  await click('再做一次')
  assert.equal(await frame.locator('.grade,.hint,[aria-pressed=true]').count(), 0)
  console.log('PASS opt-in hint, targeted feedback, spoiler-free follow-up, retry and solution')
}
