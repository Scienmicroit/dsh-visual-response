import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { sketchWarning } from '../math.js'

export async function mathDetail({ page, frame, card, stream, button, naturalHeight }) {
  const size = page.viewportSize()
  const panel = frame.locator('.math-details')
  const warning = panel.locator('.detail-warning')
  // Measure the primary SVG separately. In local.6 a visible, working
  // inset hid the fact that the upper curve was only 0.36 px tall.
  async function checkPrimary(f) {
    const svg = f.locator('.math > svg')
    await svg.waitFor()
    const state = await svg.evaluate((el) => {
      const path = el.querySelector('path')
      const markers = [...el.querySelectorAll('circle')].map((node) => +node.getAttribute('cx'))
      return {
        d: path.getAttribute('d'),
        ticks: [...el.querySelectorAll('text[y="308"]')].map((label) => label.textContent),
        height: path.getBBox().height,
        markers,
      }
    })
    assert.deepEqual(state.ticks, ['-0.002', '-0.001', '0', '0.001', '0.002'])
    assert(state.height > 200, 'the upper curve should reach both extrema')
    assert.deepEqual(state.markers.slice(-2), [195, 465])
    assert(
      state.markers.every((x) => Math.abs(x - 330) > 6),
      'no false solid point at x=0',
    )
    return state.d
  }
  const show = async (spec) => {
    await stream(JSON.stringify(spec), false)
    await page.getByText(spec.title, { exact: true }).first().waitFor()
    await panel.waitFor()
    await page.locator('.vr-loading').waitFor({ state: 'hidden' })
    await naturalHeight()
  }
  const download = async (label, name) => {
    const pending = page.waitForEvent('download')
    await button(label).click()
    const path = '.local/shots/detail-' + name + '.' + label.toLowerCase()
    await (await pending).saveAs(path)
    return path
  }
  const checkExports = async (name) => {
    assert.equal(await warning.innerText(), sketchWarning)
    const image = await download('PNG', name)
    // Check both the primary curve and the warning ink in the lower part
    // of the exported bitmap. A canvas-only export would lose the latter.
    const stats = await page.evaluate(
      async (data) => {
        const img = new Image()
        img.src = 'data:image/png;base64,' + data
        await img.decode()
        const canvas = document.createElement('canvas')
        canvas.width = img.width
        canvas.height = img.height
        const c = canvas.getContext('2d')
        c.drawImage(img, 0, 0)
        const pixels = c.getImageData(0, 0, img.width, img.height).data
        let primary = 0,
          warning = 0
        for (let i = 0; i < pixels.length; i += 4) {
          const y = i / (4 * img.width * img.height)
          if (y < 0.45 && pixels[i + 1] - pixels[i] > 45) primary++
          if (y > 0.85 && pixels[i] - pixels[i + 2] > 80 && pixels[i + 1] < 180) warning++
        }
        return { primary, warning }
      },
      (await readFile(image)).toString('base64'),
    )
    assert(stats.primary > 40 && stats.warning > 40, JSON.stringify(stats))
    const file = await download('HTML', name)
    const offline = await page.context().browser().newPage({ offline: true })
    try {
      offline.setDefaultTimeout(6500)
      await offline.route(/^https?:/, (r) => r.abort())
      await offline.goto(pathToFileURL(file).href)
      const f = offline.frameLocator('iframe')
      await f.locator('.detail-sketch svg').waitFor()
      assert.equal(await f.locator('.detail-warning').innerText(), sketchWarning)
      if (name === 'wave') await checkPrimary(f)
      if (name.startsWith('solo')) assert.equal(await f.locator('.math > svg, canvas').count(), 0)
    } finally {
      await offline.close()
    }
  }
  const limit = {
    type: 'lesson',
    title: '正弦比值的局部变化',
    content: { kind: 'limit', expr: 'sin(x)/x', at: 0, k: 4, detail: { mode: 'zoom' } },
  }
  await show(limit)
  assert.match(await panel.innerText(), /纵轴显示 y − 1/)
  assert.equal(await warning.count(), 0)
  const before = await panel.innerText()
  await frame.getByRole('slider').last().press('ArrowRight')
  assert.notEqual(await panel.innerText(), before)
  await card.screenshot({ path: '.local/shots/detail-zoom.png' })
  const wave = {
    type: 'lesson',
    title: '原点附近的余弦振荡',
    content: {
      kind: 'limit',
      expr: 'cos(2*pi*1e-4/x)',
      at: 0,
      k: 3,
      detail: { mode: 'both', focus: 'oscillation', bounds: [-1, 1] },
    },
  }
  const plain = {
    ...wave,
    title: '余弦振荡主图',
    content: { ...wave.content, detail: undefined },
  }
  await stream(JSON.stringify(plain), false)
  await page.getByText(plain.title, { exact: true }).first().waitFor()
  await frame
    .locator('.math .note')
    .filter({ hasText: /加密取样/ })
    .waitFor()
  const primary = await checkPrimary(frame)
  for (const mode of ['zoom', 'sketch', 'both']) {
    const detail = mode === 'zoom' ? { mode } : { ...wave.content.detail, mode }
    await show({
      ...wave,
      title: mode === 'both' ? wave.title : wave.title + mode,
      content: { ...wave.content, detail },
    })
    assert.equal(await checkPrimary(frame), primary)
  }
  assert.equal(await panel.locator('svg').count(), 2)
  assert.match(await panel.innerText(), /代表取样/)
  assert.match(await panel.innerText(), /\[-0\.00025, 0\.00025\]/)
  await card.screenshot({ path: '.local/shots/detail-wave-card.png' })
  await frame.locator('.math > svg').screenshot({ path: '.local/shots/detail-wave-main.png' })
  await checkExports('wave')
  await button('全屏').click()
  await button('退出全屏').waitFor()
  assert(await warning.isVisible())
  assert.equal(await checkPrimary(frame), primary)
  await button('退出全屏').click()
  await page.waitForFunction(() => !document.querySelector('.vr-card:modal'))
  await button('追问').click()
  assert((await page.getByLabel('追问内容').inputValue()).includes(sketchWarning))
  await button('关闭').click()
  const k = frame.getByRole('slider').last()
  await k.press('ArrowRight')
  await panel
    .getByText(/\[-0\.000025, 0\.000025\]/)
    .first()
    .waitFor()
  assert.notEqual(await frame.locator('.math > svg path').first().getAttribute('d'), primary)
  await k.press('Home')
  await frame
    .locator('.math .note')
    .filter({ hasText: /取样点在图外/ })
    .waitFor()
  assert.match(await frame.locator('.math .results').innerText(), /f\(-1\)/)
  await show({
    ...wave,
    title: '靠近原点时的代表性起伏',
    static: true,
    content: { ...wave.content, detail: { only: true, mode: 'sketch', focus: 'oscillation' } },
  })
  assert.equal(await frame.locator('.math > svg, .results, .detail-zoom, #controls input').count(), 0)
  assert.equal(await frame.getByRole('slider').count(), 0)
  assert.equal(await panel.locator('svg').count(), 1)
  await card.screenshot({ path: '.local/shots/detail-solo-wave-card.png' })
  await checkExports('solo-wave')
  const compare = {
    type: 'function',
    title: '直线与正弦曲线的局部差别',
    static: true,
    content: {
      x: [-3, 3],
      curves: [
        { name: 'x', expr: 'x' },
        { name: 'sin(x)', expr: 'sin(x)' },
      ],
      detail: { mode: 'both', x: [-0.1, 0.1] },
    },
  }
  await show(compare)
  await panel.locator('.detail-sketch svg').waitFor()
  assert.equal(await frame.locator('canvas').count(), 1)
  assert.equal(await panel.locator('.detail-sketch path').count(), 2)
  await card.screenshot({ path: '.local/shots/detail-compare-card.png' })
  await checkExports('compare')
  await page.setViewportSize({ width: 375, height: 790 })
  // Stacking the insets sends a new size from the iframe to the host.
  // Wait for the host to apply it before checking every child for clipping.
  await panel.evaluate(async (group) => {
    const root = document.getElementById('root')
    for (let i = 0; i < 30; i++) {
      await new Promise(requestAnimationFrame)
      if (
        group.offsetWidth < 375 &&
        innerHeight === root.scrollHeight + document.querySelector('footer').offsetHeight
      )
        break
    }
  })
  await naturalHeight()
  await card.screenshot({ path: '.local/shots/detail-mobile.png' })
  await page.setViewportSize(size)
  await show({
    ...compare,
    title: '单卡放大两条曲线',
    content: { ...compare.content, detail: { ...compare.content.detail, only: true, mode: 'zoom' } },
  })
  assert.equal(await frame.locator('canvas, .detail-sketch').count(), 0)
  assert.deepEqual(await panel.locator('.detail-key strong').allTextContents(), ['x', 'sin(x)'])
  const checkPane = async () => {
    const [group, pane] = await panel.evaluate((el) => [
      el.clientWidth,
      el.querySelector('.detail-pane').offsetWidth,
    ])
    assert.equal(pane, group, 'a single plot must fill the row under its key')
    return panel.evaluate((el) => el.getBoundingClientRect().width)
  }
  await checkPane()
  await show({
    ...compare,
    title: '放大两条曲线的差距',
    content: { ...compare.content, detail: { ...compare.content.detail, only: true, mode: 'sketch' } },
  })
  await checkPane()
  await button('全屏').click()
  await page.waitForFunction(() => document.querySelector('.vr-card:modal iframe')?.clientWidth > 700)
  assert((await checkPane()) > 660)
  await button('退出全屏').click()
  await page.waitForFunction(() => !document.querySelector('.vr-card:modal'))
  await checkExports('solo-compare')
  await page.setViewportSize({ width: 375, height: 790 })
  await show({
    ...wave,
    title: '缺少振荡依据',
    content: { ...wave.content, expr: 'x', detail: { mode: 'sketch', focus: 'oscillation' } },
  })
  assert.equal(await panel.locator('svg').count(), 0)
  assert.match(await panel.innerText(), /未绘制振荡草图/)
  const focus = { mode: 'sketch', focus: 'oscillation', bounds: [0, 0.1], x: [-0.2, 0.2] }
  await show({
    type: 'function',
    title: '带参数的振荡函数',
    controls: [{ key: 'A', label: '振幅', min: 0, max: 1, value: 1, step: 1 }],
    content: { x: [-1, 1], curves: [{ name: '波形', expr: 'A*Math.sin(1/x)' }], detail: focus },
  })
  assert.match(await panel.innerText(), /舍弃该范围/)
  await frame.getByRole('slider').press('Home')
  await panel.getByText(/未绘制振荡草图/).waitFor()
  await page.setViewportSize(size)
  console.log(
    'PASS math detail resampling, two sketch styles, slider, narrow, fullscreen, caution, PNG and offline HTML',
  )
}
