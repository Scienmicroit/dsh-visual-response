import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { sketchWarning } from '../math.js'

export async function inspectMath({ page, frame, card, stream, button, naturalHeight }) {
  const view = page.viewportSize()
  const at = (s) => frame.locator(s)
  const click = async (name) => frame.getByRole('button', { name, exact: true }).click()
  const show = async (spec) => {
    await stream(JSON.stringify(spec), false)
    await page.getByText(spec.title, { exact: true }).first().waitFor()
    await page.locator('.vr-loading').waitFor({ state: 'hidden' })
    await at('#root > *').first().waitFor()
  }
  const drag = async () => {
    await click('框选放大')
    const overlay = at('.inspect-drag')
    await overlay.scrollIntoViewIfNeeded()
    const { x, y, width, height } = await overlay.boundingBox()
    await page.mouse.move(x + 0.7 * width, y + 0.8 * height)
    await page.mouse.down()
    await page.mouse.move(x + 0.22 * width, y + 0.15 * height, { steps: 6 })
    await page.mouse.up()
    await at('.detail-zoom').filter({ hasText: '纵轴按框选' }).waitFor()
    const marker = await at('.inspect-mark').boundingBox()
    assert(Math.abs(marker.width - 0.48 * width) < 3 && Math.abs(marker.height - 0.65 * height) < 3)
    await naturalHeight()
  }
  const slide = async (index, value) =>
    at('#controls input')
      .nth(index)
      .evaluate((e, value) => {
        e.value = String(value)
        e.dispatchEvent(new Event('input', { bubbles: true }))
      }, value)
  await show({
    title: '尺度与振荡中心',
    type: 'function',
    controls: [{ key: 'a', label: '尺度', min: 0.0001, max: 0.003, value: 0.0001, step: 0.0001 }],
    content: {
      x: [-0.005, 0.005],
      y: [-1.2, 1.2],
      curves: [{ name: 'f', expr: 'Math.cos(2*Math.PI*a/x)' }],
    },
  })
  await click('对照')
  await at('.detail-sketch').filter({ hasText: '从两侧靠近 x = 0' }).waitFor()
  const first = await at('.detail-zoom .detail-heading span').innerText()
  await slide(0, 0.003)
  await at('.detail-zoom .detail-heading span').filter({ hasText: first }).waitFor({ state: 'detached' })
  assert.match(await at('.detail-sketch').innerText(), /从两侧靠近 x = 0/)
  await show({
    title: 'sin x 与 x 的差值曲线',
    type: 'function',
    static: true,
    content: {
      x: [-2 * Math.PI, 2 * Math.PI],
      curves: [
        { name: 'sin x', expr: 'Math.sin(x)' },
        { name: 'x（基准）', expr: 'x' },
      ],
      difference: [0, 1],
      detail: { mode: 'zoom', x: [-1, 1] },
    },
  })
  await at('.detail-difference svg').waitFor()
  assert.match(await at('.detail-difference').innerText(), /sin x.*x（基准）/)
  assert.match(await at('.detail-difference .detail-heading').innerText(), /\[-1, 1\]/)
  await naturalHeight()
  const name = '近似直线的细小偏差'
  const curves = [
    { name: 'f', expr: 'x' },
    { name: 'g', expr: 'x+a*x*x' },
  ]
  const controls = [{ key: 'a', label: '增量', min: 0, max: 0.01, step: 0.001, value: 0.001 }]
  await show({ title: name, type: 'function', content: { curves, x: [-1, 1] }, controls })
  await at('.inspect-hint').filter({ hasText: '间距很小' }).waitFor()
  await drag()
  await click('对照')
  await at('.detail-sketch').waitFor()
  await click('差值')
  const diff = at('.detail-difference svg path').last()
  const before = await diff.getAttribute('d')
  await slide(0, 0.006)
  await slide(0, 0.008)
  await slide(0, 0)
  await at('.detail-difference').filter({ hasText: '取样读数相同' }).waitFor()
  assert.notEqual(await diff.getAttribute('d'), before)
  assert.equal(await at('.detail-warning').innerText(), sketchWarning)
  await naturalHeight()
  const exportFile = page.waitForEvent('download')
  await button('HTML').click()
  const file = '.local/shots/detail-selected.html'
  await (await exportFile).saveAs(file)
  const offline = await page.context().browser().newPage({ offline: true })
  try {
    await offline.goto(pathToFileURL(file).href)
    const f = offline.frameLocator('iframe')
    await f.locator('.detail-difference').filter({ hasText: '取样读数相同' }).waitFor({ timeout: 8000 })
    assert.equal(await f.locator('.detail-warning').innerText(), sketchWarning)
    assert.match(await f.locator('.detail-zoom').first().innerText(), /框选/)
  } finally {
    await offline.close()
  }
  await click('恢复范围')
  await at('.inspect-toolbar button').filter({ hasText: '恢复范围' }).waitFor({ state: 'hidden' })
  await click('原图')
  await at('.math-details').waitFor({ state: 'hidden' })
  assert.equal(await at('.inspect-mark').count(), 0)
  await show({
    title: '极限取样同步',
    type: 'lesson',
    content: { kind: 'limit', expr: 'sin(x)/x', at: 0, k: 4 },
  })
  await drag()
  await click('恢复范围')
  await at('.detail-zoom').filter({ hasText: '-0.0002' }).waitFor()
  await slide(1, 2)
  await at('.detail-zoom').filter({ hasText: '-0.02' }).waitFor()
  await click('简化草图')
  assert.equal(await at('.detail-zoom').count(), 0)
  assert.equal(await at('.detail-warning').innerText(), sketchWarning)
  await show({
    title: '连续峰谷',
    type: 'function',
    static: true,
    content: {
      x: [0, 12],
      curves: [{ name: '波', expr: 'sin(5*x)' }],
      detail: { mode: 'zoom', x: [0, 8], envelope: true, samples: true },
    },
  })
  await at('.detail-envelope').waitFor()
  assert.match(await at('.detail-samples').innerText(), /样本/)
  assert.equal(await at('.inspect-toolbar button').count(), 0)
  await page.setViewportSize({ width: 375, height: 760 })
  // The overlay must be inside the new plot even before resampling finishes.
  const resized = await at('#root').evaluate(async (root) => {
    for (let i = 0; i < 30; i++) {
      await new Promise(requestAnimationFrame)
      if (innerWidth >= 375) continue
      // Resampling can replace both the plot and its overlay between frames.
      const host = root.querySelector('.function-primary')
      const mark = host?.querySelector('.inspect-mark')
      if (mark) return [mark.getBoundingClientRect().right, host.getBoundingClientRect().right]
    }
    throw new Error('Missing plot overlay at the narrow viewport')
  })
  assert(resized[0] <= resized[1])
  await naturalHeight()
  await page.setViewportSize(view)
  for (const [kind, end, label, pattern] of [
    ['chord', 180, '放大弓高', /成为直径/],
    ['incline', 90, '放大小分量', /斜面竖直/],
  ]) {
    await show({
      title: kind === 'chord' ? '圆心角与弦长' : '重力在斜面上的分解',
      type: 'lesson',
      content: { kind, angle: kind === 'chord' ? 80 : 30 },
    })
    assert.equal(await at('.inspect-toolbar,.detail-sketch').count(), 0)
    await slide(0, 5)
    await click(label)
    assert.equal(await at('.detail-warning').innerText(), sketchWarning)
    const description = await at('.detail-caption').innerText()
    await slide(0, 4)
    assert.notEqual(await at('.detail-caption').innerText(), description)
    await naturalHeight()
    await card.screenshot({ path: '.local/shots/detail-small-' + kind + '.png' })
    await slide(0, end)
    assert.equal(await at('.inspect-toolbar,.detail-sketch,.detail-warning').count(), 0)
    assert.match(await at('.math .note').innerText(), pattern)
    await naturalHeight()
    await card.screenshot({ path: '.local/shots/detail-' + kind + '.png' })
    await show({
      title: kind + ' 端点静态',
      type: 'lesson',
      static: true,
      content: { kind, angle: end, detail: { mode: 'sketch', only: true } },
    })
    assert.equal(await at('.math > svg').count(), 1)
    assert.equal(await at('.math-details').count(), 0)
    assert.match(await at('.math .note').innerText(), pattern)
  }
  for (const [kind, key, v] of [
    ['vector', 1, 5],
    ['transform', 0, 0],
  ]) {
    await show({ title: '示意对照 ' + kind, type: 'lesson', content: { kind } })
    await click('辅助草图')
    const diagram = at('.detail-sketch svg.spatial')
    const prev = await diagram.innerHTML()
    await slide(key, v)
    assert.notEqual(await diagram.innerHTML(), prev)
    assert.equal(await at('.detail-warning').innerText(), sketchWarning)
    assert(!/NaN|Infinity/.test(await diagram.innerHTML()))
    await naturalHeight()
    await card.screenshot({ path: '.local/shots/detail-' + kind + '.png' })
    await click('原图')
    assert.equal(await at('.detail-sketch').count(), 0)
  }
  await show({
    type: 'lesson',
    title: '零向量',
    static: true,
    content: { kind: 'vector', u: [0, 0], v: [0, 0], detail: { mode: 'sketch', only: true } },
  })
  assert.match(await at('.detail-caption').innerText(), /夹角未定义/)
  assert.equal(await at('.math > svg,.inspect-toolbar button').count(), 0)
  console.log('PASS spatial sketches and zero vectors')
  console.log(
    'PASS selection on both renderers, view switching, signed difference, rapid sliders, HTML restoration, envelopes and static samples',
  )
}
