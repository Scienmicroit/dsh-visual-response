import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

export async function table({ page, frame, stream, naturalHeight, card }) {
  const columns = ['地区', '数量', '状态', '备注']
  const rows = [
    ['上海', 10, '发货', 'A'],
    ['北京', 2, '待发', 'B'],
    ['杭州', -1, '退货', 'C'],
    ['天津', 4, '发货', '=1'],
  ]
  async function fit() {
    await frame.locator('#root').evaluate(async (root) => {
      // A filter or width change can emit two successive ResizeObserver
      // messages before the parent has applied the requested frame height.
      for (let i = 0; i < 30; i++) {
        await new Promise(requestAnimationFrame)
        if (root.scrollHeight + document.querySelector('footer').offsetHeight === innerHeight) break
      }
    })
    await naturalHeight()
  }
  async function show(title, fixed = false) {
    const item = { kind: 'table', columns, rows: fixed ? [...rows, ['缺列']] : rows }
    await stream(
      JSON.stringify({ title, type: 'board', static: fixed, content: { items: [item] } }),
      false,
    )
    await card.getByText(title, { exact: true }).waitFor()
    await page.locator('.vr-loading').waitFor({ state: 'hidden' })
    await frame.locator('.dt-table').waitFor()
    await fit()
  }
  await show('各地出货记录')
  const order = () => frame.locator('.dt-table tbody tr td:first-child').allTextContents()
  const sort = frame.getByRole('button', { name: '按数量排序' })
  const search = frame.getByRole('searchbox', { name: '筛选所有列' })
  const csv = frame.getByRole('button', { name: '导出 CSV' })
  await sort.click()
  assert.deepEqual(await order(), ['杭州', '北京', '天津', '上海'])
  await sort.press('Enter')
  assert.deepEqual(await order(), ['上海', '天津', '北京', '杭州'])
  await sort.click()
  assert.deepEqual(
    await order(),
    rows.map((r) => r[0]),
  )
  await search.evaluate((node) => {
    node.value = 'bei'
    node.dispatchEvent(new InputEvent('input', { isComposing: true }))
  })
  assert.equal((await order()).length, 4)
  await search.evaluate((node) => {
    node.value = '北京'
    node.dispatchEvent(new CompositionEvent('compositionend'))
  })
  assert.deepEqual(await order(), ['北京'])
  await search.fill('')
  await sort.click()
  await search.fill('发货')
  assert.deepEqual(await order(), ['天津', '上海'])
  await fit()
  const downloading = page.waitForEvent('download')
  await csv.click()
  const file = await downloading
  assert(file.suggestedFilename().endsWith('.csv'))
  assert.equal(
    await readFile(await file.path(), 'utf8'),
    '\ufeff"地区","数量","状态","备注"\r\n"天津","4","发货","\'=1"\r\n"上海","10","发货","A"\r\n',
  )
  await search.fill('无记录')
  assert(await csv.isDisabled())
  await frame.getByRole('button', { name: '清空', exact: true }).click()
  assert.equal((await order()).length, 4)
  const viewport = page.viewportSize()
  await page.setViewportSize({ ...viewport, width: 390 })
  await fit()
  assert.equal(
    await frame
      .locator('.dt-table td')
      .first()
      .evaluate((td) => getComputedStyle(td).display),
    'grid',
  )
  await page.setViewportSize(viewport)
  await show('只读记录', true)
  assert.equal(await frame.locator('.dt-view :is(button,input)').count(), 0)
  assert.match(await frame.locator('.dt-issues').innerText(), /第 5 行/)
  assert.deepEqual(
    await order(),
    rows.map((r) => r[0]),
  )
  console.log('PASS table numeric sort, search, filtered CSV export, narrow and read-only fallback')
}
