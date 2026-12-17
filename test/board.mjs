import assert from 'node:assert/strict'
export async function board({ page, frame, card, stream, naturalHeight }) {
  const items = [
    { kind: 'metric', label: '本周订单', value: 258, unit: '单', detail: '上周 240 单' },
    { kind: 'metric', label: '按时送达', value: '96.5%', detail: '较上周提高 1.2 个百分点' },
    {
      kind: 'compare',
      title: '配送方式',
      options: [
        { name: '集中配送', points: ['按区域合并订单', '适合预约时段'] },
        { name: '即时配送', points: ['接单即发', '适合紧急订单'] },
      ],
    },
    {
      kind: 'table',
      title: '区域明细',
      columns: ['片区', '订单', '按时送达'],
      rows: [
        ['北区', 120, 116],
        ['南区', 138, 133],
      ],
    },
  ]
  const show = async (title, items) => {
    await stream(JSON.stringify({ title, type: 'board', content: { items } }), false)
    await card.getByText(title, { exact: true }).waitFor()
    await frame.locator('.metric').first().waitFor()
    await page.locator('.vr-loading').waitFor({ state: 'hidden' })
    await naturalHeight()
  }
  await show('配送周报 · 示例数据', items)
  await card.screenshot({ path: '.local/shots/board.png' })
  await card.getByRole('button', { name: '比较方案' }).click()
  const draft = card.getByRole('textbox', { name: '追问内容' })
  assert.match(await draft.inputValue(), /"action":"compare"/)
  assert.match(await draft.inputValue(), /即时配送/)
  await show('部分组件无效', [items[0], { kind: 'unknown' }, items[2]])
  assert.equal(await frame.locator('.alternative').count(), 2)
  assert.match(await frame.locator('.item-error').textContent(), /第 2 项/)
  const size = page.viewportSize()
  await page.setViewportSize({ width: 390, height: 730 })
  await frame.locator('#root').evaluate(async (root) => {
    for (let i = 0; i < 30; i++) {
      await new Promise(requestAnimationFrame)
      if (root.scrollHeight === innerHeight) break
    }
  })
  await naturalHeight()
  await page.setViewportSize(size)
  console.log('PASS board composition, typed follow-up draft, isolated fallback')
}
