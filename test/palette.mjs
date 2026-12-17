import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'

export async function paletteTests({ page, card, frame, stream, naturalHeight, button }) {
  const teal = 'rgb(8, 126, 119)'
  const blue = 'rgb(69, 109, 204)'
  const custom = 'rgb(179, 35, 80)'
  const palette = ['甲', '乙']
  const content = `<svg viewBox="0 0 240 80">
    <rect data-key="乙" x="8" y="8" width="64" height="64"/>
    <rect data-key="甲" x="88" y="8" width="64" height="64"/>
    <rect data-key="乙" x="168" y="8" width="64" height="64" fill="#b32350"/>
  </svg>`
  const show = async (spec) => {
    await stream(JSON.stringify(spec), false)
    await card.getByText(spec.title, { exact: true }).waitFor()
    await page.locator('.vr-loading').waitFor({ state: 'hidden' })
    await naturalHeight()
  }
  const fills = async (target) => {
    const rects = target.locator('main > svg rect')
    await rects.first().waitFor()
    return rects.evaluateAll((nodes) => nodes.map((node) => getComputedStyle(node).fill))
  }
  await show({ type: 'svg', title: '甲乙配色', palette, content })
  assert.deepEqual(await fills(frame), [blue, teal, custom])
  await show({ type: 'svg', title: '乙甲配色', palette: ['乙', '甲'], content })
  assert.deepEqual(await fills(frame), [teal, blue, custom])

  const path = '.local/shots/palette.html'
  await button('HTML').focus()
  const download = page.waitForEvent('download')
  await button('HTML').click()
  await (await download).saveAs(path)
  const offline = await page.context().browser().newPage({ offline: true })
  try {
    await offline.goto(pathToFileURL(path).href)
    assert.deepEqual(await fills(offline.frameLocator('iframe')), [teal, blue, custom])
  } finally {
    await offline.close()
  }

  await show({
    type: 'lesson',
    title: '甲乙变量变化',
    palette,
    content: {
      kind: 'trace',
      names: ['乙', '甲'],
      steps: [
        { note: '初始值', values: [1, 2] },
        { note: '乙加一', values: [2, 2] },
      ],
    },
  })
  const names = frame.locator('.variables .variable code')
  await names.first().waitFor()
  assert.deepEqual(
    await names.evaluateAll((nodes) => nodes.map((node) => getComputedStyle(node).color)),
    [blue, teal],
  )
  console.log('PASS named palette in SVG, offline HTML and trace, explicit fill preserved')
}
