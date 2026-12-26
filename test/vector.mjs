import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { flow } from './drawing.mjs'

export async function vectorExports({ page, frame, show, records, button }) {
  const add = (title, type, content, controls) =>
    show(
      records.push({
        title,
        type,
        controls,
        content: typeof content === 'string' ? content : JSON.stringify(content),
      }) - 1,
    )
  async function download(format) {
    const pending = page.waitForEvent('download')
    await button(format).click()
    const file = await pending
    assert(file.suggestedFilename().endsWith('.' + format.toLowerCase()))
    const bytes = await readFile(await file.path())
    const mime = format === 'SVG' ? 'image/svg+xml' : 'image/png'
    const visible = await page.evaluate(
      async (src) => {
        const image = new Image()
        image.src = src
        await image.decode()
        const pen = document.createElement('canvas').getContext('2d')
        pen.drawImage(image, 0, 0, 300, 150)
        return new Set(new Uint32Array(pen.getImageData(0, 0, 300, 150).data.buffer)).size
      },
      'data:' + mime + ';base64,' + bytes.toString('base64'),
    )
    assert(visible > 3, 'blank ' + format)
    return bytes
  }
  async function vector() {
    await frame.locator('#root svg').first().waitFor()
    const svg = (await download('SVG')).toString()
    assert.match(svg, /^<svg .*viewBox=/)
    assert.doesNotMatch(svg, /<(image|style|foreignObject|script|canvas)\b|\shref=|\son\w+=|var\(--/i)
    return svg
  }
  async function bitmap() {
    const png = await download('PNG')
    assert.equal(png.toString('hex', 0, 8), '89504e470d0a1a0a')
    assert(png.length > 2000)
    assert.equal(
      png.readUInt32BE(16),
      2 * (await frame.locator('#root').evaluate((el) => el.clientWidth)),
    )
  }
  const metrics = page.locator('.vr-diagnostics')
  async function diagnose(mode) {
    await button('图卡诊断').click()
    const support = mode === 'SVG'
    await metrics
      .getByText('渲染方式 ' + mode + ' · ' + (support ? '' : '不') + '支持 SVG 矢量导出', {
        exact: true,
      })
      .waitFor()
    assert.equal(await button('SVG').count(), Number(support))
    await button('图卡诊断').click()
  }
  const labels = ['春 & 夏', '秋', '冬']
  for (const kind of ['bar', 'line', 'pie', 'radar']) {
    await add('小图 ' + kind, 'chart', { kind, labels, series: [{ name: '温度', data: [4, 8, 6] }] })
    assert.match(await vector(), /春 &amp; 夏/)
    await bitmap()
  }
  const series = (n, name) => ({ name, data: Array.from({ length: n }, (_, i) => [i, (i * 31) % 37]) })
  await add('稀疏散点', 'chart', { kind: 'scatter', series: [series(30, '值')] })
  await vector()
  await diagnose('SVG')
  await add('跨系列密集散点', 'chart', {
    kind: 'scatter',
    series: [series(501, '甲'), series(500, '乙')],
  })
  await frame.locator('#root canvas').first().waitFor()
  await diagnose('Canvas')
  const canvas = await frame.locator('#root canvas').first().elementHandle()
  const owner = await canvas.ownerFrame()
  const initial = await canvas.evaluate((c) => [c.width, c.height, c.clientWidth, c.clientHeight])
  await button('全屏').click()
  const slider = page.locator('.vr-card[data-modal="open"] .vr-zoom input:enabled')
  await slider.press('End')
  await owner.waitForFunction((c) => c.width > c.clientWidth * 3, canvas)
  const [width, height, cssWidth, cssHeight] = await canvas.evaluate((c) => [
    c.width,
    c.height,
    c.clientWidth,
    c.clientHeight,
  ])
  assert.deepEqual([cssWidth, cssHeight], initial.slice(2))
  assert(width <= 4096 && height <= 4096 && width * height <= 4194304)
  assert(Math.abs(width / cssWidth - height / cssHeight) < 0.01)
  await bitmap()
  await button('退出全屏').click()
  await owner.waitForFunction(([c, w, h]) => c.width === w && c.height === h, [canvas, ...initial])
  assert(await canvas.evaluate((c) => c.isConnected))
  await bitmap()
  await add('流程', 'drawing', flow)
  assert.match(await vector(), /读取缓存/)
  await add('判断', 'diagram', 'flowchart TD\nA{a > b} -->|Yes| B[通过]')
  const diagram = await vector()
  assert.match(diagram, /通过/)
  assert.match(diagram, /marker-end="url\(/)
  const picture =
    '<svg viewBox="-10 0 120 60"><defs><linearGradient id="g"><stop stop-color="red"/><stop offset="1" stop-color="blue"/></linearGradient></defs><rect width="100" height="60" fill="url(#g)"/></svg>'
  await add('渐变', 'svg', picture)
  const output = await vector()
  assert.match(output, /viewBox="-10 0 120 60"/)
  assert.match(output, /url\(.*#g/)
  await add('独立交互图', 'interactive', picture)
  await vector()
  // Simulate a malformed frame response before the host validates the download.
  await frame.locator('#root').evaluate(() => {
    XMLSerializer.prototype.serializeToString = () =>
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><path onclick="bad()"/></svg>'
  })
  await button('SVG').click()
  await page.getByText(/图片导出失败/).waitFor()
  assert(await button('PNG').isEnabled())
  await add('混合图文', 'interactive', picture + '<p>补充数据</p>')
  await frame.getByText('补充数据').waitFor()
  await diagnose('HTML + SVG')
  await add('三维曲面', 'surface', 'Math.sin(x)*Math.cos(y)')
  await diagnose('WebGL')
  await add('公式', 'formula', 'x^2')
  await diagnose('KaTeX')
  await add('切换图形', 'interactive', "return s.a ? '<p>说明</p>' : " + JSON.stringify(picture), [
    { key: 'a', label: '切换', min: 0, max: 1, step: 1, value: 0 },
  ])
  await button('图卡诊断').click()
  await metrics.getByText('渲染方式 SVG · 支持 SVG 矢量导出').waitFor()
  await frame.getByRole('slider').press('ArrowRight')
  await metrics.getByText('渲染方式 HTML · 不支持 SVG 矢量导出').waitFor()
  assert.equal(await button('SVG').count(), 0)
  await page.evaluate(() => window.switchLocale('en'))
  await metrics.getByText('Renderer HTML · SVG export not supported').waitFor()
  await frame.getByRole('slider').press('ArrowLeft')
  await metrics.getByText('Renderer SVG · SVG export supported').waitFor()
  assert.equal(await button('SVG').count(), 1)
  await page.evaluate(() => window.switchLocale('zh'))
  await metrics.getByText('渲染方式 SVG · 支持 SVG 矢量导出').waitFor()
  console.log(
    'PASS renderer diagnostics, Canvas redraw, standalone SVG, gradients, diagram arrows, mixed cards and PNG',
  )
}
