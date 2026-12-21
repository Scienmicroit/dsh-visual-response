import assert from 'node:assert/strict'

export async function checklist({ frame, records, show }) {
  const html =
    '<style>body{display:none}</style><form><section><h3>准备</h3><label><input type="checkbox"><span>看书</span><span>第一章</span></label></section><h3>复习</h3><input id="p" type="checkbox" checked><label for="p">做题</label><button type="reset">Reset</button></form>'
  const id =
    records.push({
      type: 'interactive',
      title: '自定义打卡清单',
      content: 'return ' + JSON.stringify(html),
    }) - 1
  await show(id)
  const items = frame.locator('button.ev-task')
  await items.first().waitFor()
  assert.equal(await items.count(), 2)
  assert.equal(await frame.locator('#root input,#root form,#root label,#root style').count(), 0)
  assert.equal(await items.last().getAttribute('aria-pressed'), 'true')
  assert.match(await frame.locator('.ev-live').innerText(), /50%/)
  const mark = items.first().locator('svg[data-glyph="check"]')
  assert(await mark.isHidden())
  await items.first().click()
  assert(await mark.isVisible())
  assert.match(await frame.locator('.ev-live').innerText(), /100%/)
  for (const [i, content] of [
    '<label><input type=checkbox disabled>no</label>',
    '<input type=checkbox><label>ambiguous</label>',
    '<label><input type=checkbox>A</label><input type=text>',
    '<label><input type=checkbox>A</label>'.repeat(61),
  ].entries()) {
    await show(records.push({ type: 'interactive', title: '任务列表' + i, content }) - 1)
    assert.equal(await frame.locator('#root input,#root button').count(), 0)
  }
  await show(id)
  assert.match(await frame.locator('.ev-live').innerText(), /100%/)
  console.log('PASS detached checklist extraction, native progress, restore and ambiguous forms')
}
