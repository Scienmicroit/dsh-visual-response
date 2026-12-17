import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { build } from 'esbuild'
import { chromium } from 'playwright'
import { inlineSpec } from '../ui/inline.js'

const stock = [
  { note: '开仓时的库存', values: [10, 20, 30] },
  { note: '二号仓收到货物', values: [10, 27, 30], focus: 1, code: 'stock[1] += 7' },
  { note: '三号仓清空，移出统计', values: [10, 27] },
]
const trace = (steps, options) =>
  inlineSpec({
    title: '库存变化',
    type: 'lesson',
    static: true,
    content: { kind: 'trace', steps },
    ...options,
  })
const full = Array.from({ length: 12 }, (_, i) => ({
  note: '批次 ' + (i + 1),
  values: Array.from({ length: 12 }, (_, j) => (i === j ? '转运途中' : 100)),
  focus: i,
}))
assert.throws(() => trace([...full, stock[0]]), /12/)
assert.throws(() => trace([{ ...stock[0], values: Array(13).fill(1) }]), /12/)
assert.throws(() => trace(stock, { cues: [{ step: 1, text: '开仓' }] }), /playable/)
trace(Array(200).fill({ ...stock[0], values: Array(50).fill(1) }), { static: false })

const runtime = (
  await build({
    entryPoints: ['engine/frame.js'],
    bundle: true,
    write: false,
    platform: 'browser',
    alias: { renderer: resolve('engine/lesson.js') },
    loader: { '.css': 'text' },
  })
).outputFiles[0].text
const template = await readFile('engine/frame.html', 'utf8')
const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const page = await browser.newPage({ offline: true })
  page.setDefaultTimeout(5000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  async function open(spec, width, dark = false) {
    await page.setViewportSize({ width, height: 900 })
    const payload = { token: 'testing', spec, dark, initial: { frame: 0, total: 3 } }
    const doc = template.replace(/__TOKEN__|__DATA__|__RUNTIME__/g, (k) =>
      k === '__TOKEN__'
        ? 'testing'
        : k === '__RUNTIME__'
          ? runtime.replace(/<\/script/gi, '<\\/script')
          : JSON.stringify(payload).replaceAll('<', '\\u003c'),
    )
    await page.goto('about:blank')
    await page.setContent(doc)
    await page.waitForSelector('#root > *')
    assert.equal(await page.locator('#error').innerText(), '')
  }
  const gate = {
    title: '门禁',
    type: 'lesson',
    content: { kind: 'ns', blocks: [{ if: '有人经过', then: ['亮灯'], else: [] }, '继续检测'] },
  }
  await open(inlineSpec(gate), 390)
  assert.deepEqual(await page.locator('.halves .stmt').allTextContents(), ['亮灯', '跳过'])
  await open(trace(stock), 820)
  assert.deepEqual(await page.locator('.trace-number').allTextContents(), ['01', '02', '03'])
  assert.equal(await page.locator('.trace-caption code').innerText(), 'stock[1] += 7')
  assert.equal(await page.locator('.trace-value.focused b').innerText(), '27')
  const columns = await page
    .locator('.trace-value:nth-child(2)')
    .evaluateAll((nodes) => nodes.map((n) => n.getBoundingClientRect().left))
  assert.equal(new Set(columns).size, 1)
  assert(await page.locator('#timeline').isHidden())
  assert.equal(await page.locator('.predict, [data-frames]').count(), 0)
  await open(trace(full), 300, true)
  assert.equal(await page.locator('.trace-value').count(), 144)
  assert(
    await page
      .locator('#root')
      .evaluate(
        (root) =>
          root.scrollWidth === root.clientWidth &&
          [...root.querySelectorAll('.trace-value')].every((c) => c.scrollWidth <= c.clientWidth),
      ),
  )
  await page.evaluate(() => {
    window.addEventListener('message', (e) => {
      if (e.data.event === 'png' && e.data.data) window.bitmap = e.data.data
    })
    window.postMessage({ token: 'testing', event: 'png' }, '*')
  })
  await page.waitForFunction(() => !!window.bitmap)
  assert(
    await page.evaluate(async () => {
      const image = new Image()
      image.src = window.bitmap
      await image.decode()
      const root = document.querySelector('#root')
      return (
        window.bitmap.startsWith('data:image/png') &&
        Math.abs(image.height - (image.width * root.scrollHeight) / root.scrollWidth) < 20
      )
    }),
  )
  await open(trace(stock, { static: false }), 820)
  assert(await page.locator('#timeline').isVisible())
  await page.locator('#next').click()
  assert.equal(await page.locator('.cell.active b').innerText(), '27')
  assert.deepEqual(errors, [])
  console.log('Static trace boundaries, layout, PNG and interactive playback passed')
} finally {
  await browser.close()
}
