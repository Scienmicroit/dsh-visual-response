import assert from 'node:assert/strict'
import { maxInlineHeight } from '../engine/budget.js'

export async function budgetCards({ page, frame, records, show }) {
  const add = (spec) => show(records.push({ type: 'interactive', ...spec }) - 1)
  await add({
    title: '长图滚动',
    content: Array.from({ length: 90 }, (_, i) => '<div style="height:100px">Item ' + i + '</div>').join(
      '',
    ),
  })
  await page.waitForFunction(
    (h) => document.querySelector('iframe')?.clientHeight === h,
    maxInlineHeight,
  )
  const stage = frame.locator('.stage.scrollable')
  assert(await stage.evaluate((n) => n.scrollHeight > 8900))
  assert(
    await stage.evaluate((n) => {
      n.scrollTop = n.scrollHeight
      return (
        n.querySelector('#root').lastElementChild.getBoundingClientRect().bottom <=
        n.getBoundingClientRect().bottom
      )
    }),
  )
  await add({
    type: 'svg',
    appearance: 'academic',
    title: '长图预览测试',
    content:
      '<svg viewBox="0 0 120 1400"><rect width="120" height="1400" fill="#eee"/><text y="1390">End</text></svg>',
  })
  const open = page.locator('.vr-thumbnail')
  await open.waitFor()
  assert.equal(await page.locator('.vr-body').evaluate((e) => e.clientHeight), 400)
  assert.equal(await frame.locator('html').getAttribute('data-appearance'), 'academic')
  await page.locator('.vr-excerpt').filter({ hasText: 'End' }).waitFor()
  await open.click()
  await page.locator('.vr-card[data-modal=open]').waitFor()
  assert(await open.isHidden())
  assert(await frame.getByText('End').isVisible())
  await page.getByRole('button', { name: '退出全屏' }).click()
  await open.waitFor()
  console.log('PASS tall figure thumbnail, theme and fullscreen round trip')
  await add({
    title: '分组条形图',
    type: 'chart',
    static: true,
    appearance: 'textbook',
    content: JSON.stringify({
      kind: 'bar',
      labels: ['A', 'B'],
      series: [
        { name: '一', data: [21, 18] },
        { name: '二', data: [14, 20] },
      ],
    }),
  })
  await frame.locator('#root svg').first().waitFor()
  assert.equal(await frame.locator('html').getAttribute('data-appearance'), 'textbook')
  await add({
    title: '有限尺寸',
    content:
      '<div style="height:99999px;font-size:600px;display:grid;grid-template-columns:repeat(256, 1fr)">Text</div>',
  })
  const styles = await frame
    .locator('#root div')
    .evaluate((el) => [el.style.height, el.style.fontSize, el.style.gridTemplateColumns])
  assert.deepEqual(styles, ['', '', ''])
  assert.equal(await frame.locator('.scrollable').count(), 0)
  await add({
    title: '保留图形和标注',
    content:
      '<label for="item" accesskey="s">Series</label><svg viewBox="0 0 60 40"><circle cx="10" cy="10" r="5"/><animateMotion/><animateColor/></svg>',
  })
  assert.equal(
    await frame
      .locator('#root label[for],#root [accesskey],#root animateMotion,#root animateColor')
      .count(),
    0,
  )
  assert.equal(await frame.locator('#root circle').count(), 1)
  await add({
    title: '复杂度预检',
    content: "return '<div>'.repeat(129) + 'text' + '</div>'.repeat(129)",
  })
  await page
    .locator('.vr-alert')
    .filter({ hasText: /结构过于复杂|too much nesting/i })
    .waitFor()
  console.log('PASS natural card sizing, scroll-to-end and CSS limits')
}
