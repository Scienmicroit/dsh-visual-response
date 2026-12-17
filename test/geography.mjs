import assert from 'node:assert/strict'
export async function geographyTest({ page, frame, stream, naturalHeight, card }) {
  const points = [
    { name: '伦敦', lon: -0.12, lat: 51.5 },
    { name: '巴黎', lon: 2.35, lat: 48.86 },
    { name: '罗马', lon: 12.5, lat: 41.9 },
  ]
  const show = async (points, fixed = false) => {
    const title = fixed ? '地点分布' : '欧洲三城 · 行程示意'
    await stream(
      JSON.stringify({
        type: 'board',
        title,
        static: fixed,
        content: { items: [{ kind: 'map', points, route: true }] },
      }),
      false,
    )
    await card.getByText(title, { exact: true }).waitFor()
    await page.locator('.vr-loading').waitFor({ state: 'hidden' })
    await frame.locator('.land-map .badge').first().waitFor()
    await naturalHeight()
  }
  await show(points)
  assert.equal(await frame.locator('.route').count(), 2)
  await frame.locator('.place').nth(1).click()
  assert.equal(await frame.locator('.place').nth(1).getAttribute('aria-pressed'), 'true')
  await card.screenshot({ path: '.local/shots/map.png' })
  await card.getByRole('button', { name: '继续分析' }).click()
  assert.match(await card.getByLabel('追问内容').inputValue(), /"selected":2/)
  await show([points[0], { name: 'bad', lon: 181, lat: 34 }, points[2]], true)
  assert.equal(await frame.locator('.route').count(), 0)
  assert.equal(await frame.locator('.place').count(), 2)
  assert.equal(await frame.locator('button.place').count(), 0)
  assert.match(await frame.locator('.item-error').textContent(), /第 2 个地点/)
  console.log('PASS offline map selection, route continuity, invalid point, static map')
}
