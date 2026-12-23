import assert from 'node:assert/strict'
export async function performanceChecks({ page, frame, show, records, button, stream }) {
  const controls = ['a', 'b'].map((key) => ({ key, label: key, min: 0, max: 6, step: 1, value: 1 }))
  const plot = {
    type: 'function',
    title: '参数绑定',
    controls,
    content: { curves: [{ name: 'f', expr: 'a*x' }] },
  }
  const raw = JSON.stringify(plot)
  await stream(raw.slice(0, 20))
  await page.locator('.vr-progress').first().waitFor()
  await stream(raw, false)
  await page.locator('.vr-alert').filter({ hasText: '未引用参数 b' }).waitFor()
  assert.equal(await frame.getByRole('slider').count(), 1)
  await button('图卡诊断').click()
  const metrics = page.locator('.vr-diagnostics')
  assert.match(await metrics.innerText(), /生成 <?\d+ ms · 加载 <?\d+ ms · 首屏绘制 <?\d+ ms/)
  await show(
    records.push({
      type: 'interactive',
      title: '有条件生效',
      controls: controls.slice(0, 1),
      content: "return s.a>3?'<b>active</b>':'<b>idle</b>'",
    }) - 1,
  )
  await button('图卡诊断').click()
  assert.match(await metrics.innerText(), /生成 未观测/)
  const slider = frame.getByRole('slider')
  await slider.press('ArrowRight')
  await slider.press('ArrowRight')
  await page.locator('.vr-alert').filter({ hasText: '连续调整 a' }).waitFor()
  await slider.press('ArrowRight')
  await frame.getByText('active').waitFor()
  await page.locator('.vr-alert').waitFor({ state: 'hidden' })
  console.log('PASS unused controls, conditional bindings, observed generation and replay timing')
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
