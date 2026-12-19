import assert from 'node:assert/strict'
export async function performanceChecks({ page, frame, show, records, button, stream }) {
  const i =
    records.push({
      title: '播放持久化回归',
      type: 'interactive',
      frames: 8,
      fps: 15,
      content: "return '<div>step '+frame+'</div>'",
    }) - 1
  const key = 'dsh-visual-response:1:' + String(i).padStart(32, '0')
  await page.evaluate((key) => {
    window.writes = []
    window.originalSetItem = Storage.prototype.setItem
    Storage.prototype.setItem = function (k, v) {
      if (k === key) window.writes.push(JSON.parse(v).frame)
      return window.originalSetItem.call(this, k, v)
    }
  }, key)
  await show(i)
  await frame.getByText('step 0').waitFor()
  await frame.getByRole('button', { name: '播放', exact: true }).click()
  await frame.getByText('step 7').waitFor()
  await page.waitForFunction(() => window.writes.at(-1) === 7)
  const writes = await page.evaluate(() => {
    Storage.prototype.setItem = window.originalSetItem
    return window.writes
  })
  assert(writes.length < 8)
  // Reject a malformed image reply. Do not leave either export button stuck.
  await frame.locator('#root').evaluate(() => {
    window.addEventListener(
      'message',
      (e) => {
        if (e.data.event !== 'png') return
        e.stopImmediatePropagation()
        parent.postMessage(
          {
            token: e.data.token,
            request: e.data.data,
            event: 'png',
            data: 'data:image/png;base64,AA==',
          },
          '*',
        )
      },
      { capture: true },
    )
  })
  await button('PNG').click()
  await page.getByText(/图片导出失败/).waitFor()
  assert(await button('HTML').isEnabled())
  const spec = {
    title: '超出独立节点数',
    type: 'diagram',
    content: 'flowchart TD\n' + Array.from({ length: 181 }, (_, n) => 'ID' + n).join('\n'),
  }
  await show(records.push(spec) - 1)
  await page.locator('.vr-alert').filter({ hasText: '过于复杂' }).waitFor()
  for (const name of ['HTML', 'PNG']) assert(await button(name).isDisabled())
  await stream(JSON.stringify({ type: 'chart', title: '数据不完整', content: {} }), false)
  await button('仅修复此图').click()
  await page.getByText(/请只重绘指定图卡/).waitFor()
  console.log(
    'PASS eight frames writes ' +
      JSON.stringify(writes) +
      ', malformed PNG, node budget and targeted recovery',
  )
}
