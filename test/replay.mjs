import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

// Use a separate page. Only speed up the host's 15 s first-paint watchdog.
// Keep Chromium's visibility observers and sandbox rendering real.
export async function replay({ browser, base, bootstrap }) {
  const page = await browser.newPage({ viewport: { width: 800, height: 640 } })
  page.setDefaultTimeout(4000)
  let assets = 0,
    records = 0
  const svg = {
    type: 'svg',
    title: '离屏示意图',
    content:
      '<svg viewBox="0 0 300 120"><circle cx="50" cy="60" r="25"/><text x="90" y="60">示意图</text></svg>',
  }
  await page.route(base + '/**', async (route) => {
    const url = new URL(route.request().url())
    if (url.pathname === '/')
      return route.fulfill({
        contentType: 'text/html',
        body: '<!doctype html><body style="height:4500px"><main data-chat-node-key="replay"></main></body>',
      })
    const kind = url.pathname.split('/').pop()
    if (kind === 'record') {
      records++
      return route.fulfill({ json: { id: url.searchParams.get('id'), version: 1, spec: svg } })
    }
    assets++
    const body = await readFile('dist/' + kind + '.js', 'utf8')
    return route.fulfill({ contentType: 'text/plain', body })
  })
  const stream = (spec) => page.evaluate((raw) => window.stream(raw, false), JSON.stringify(spec))
  const position = async (y) => {
    await page.evaluate((y) => {
      window.scrollTo(0, y)
    }, y)
    await page.waitForTimeout(90)
  }
  const frame = page.frameLocator('iframe')
  const timeout = page.locator('.vr-alert').filter({ hasText: '超时' })
  const ready = page.locator('[data-vr-menu="download"]:enabled')
  try {
    await page.goto(base)
    await page.addScriptTag({ content: bootstrap })
    await page.addScriptTag({ path: 'client.js' })
    await page.evaluate(() => {
      const run = window.setTimeout
      window.setTimeout = (fn, ms, ...args) => run(fn, ms === 15000 ? 650 : ms, ...args)
    })
    // The first node in a restored conversation may be many screens away.
    await position(3100)
    await stream(svg)
    await page.locator('.vr-pending').waitFor({ state: 'attached' })
    await page.waitForTimeout(810)
    assert.equal(assets, 0)
    assert.equal(await page.locator('iframe').count(), 0)
    // Within prefetch distance but still outside the actual viewport.
    await position(600)
    await page.locator('iframe').waitFor({ state: 'attached' })
    assert(await page.locator('iframe').evaluate((node) => node.getBoundingClientRect().bottom < 0))
    await page.waitForTimeout(810)
    assert.equal(await timeout.count(), 0)
    await position(0)
    await ready.waitFor()
    await frame.locator('#root circle').waitFor()
    assert.equal(assets, 1)
    await position(3100)
    await page.waitForTimeout(810)
    await position(0)
    assert.equal(await timeout.count(), 0)
    assert(await ready.isVisible())
    assert.equal(assets, 1)
    await position(3100)
    await page.evaluate(() => window.show('f'.repeat(32)))
    await page.locator('.vr-pending').waitFor({ state: 'attached' })
    await page.waitForTimeout(120)
    assert.equal(records, 0)
    // Simulate a host that restores a conversation in a hidden window.
    // Scrolling it into range must wait for visibility, then resume by itself.
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, value: true })
      document.dispatchEvent(new Event('visibilitychange'))
    })
    await position(0)
    assert.equal(records, 0)
    await page.evaluate(() => {
      delete document.hidden
      document.dispatchEvent(new Event('visibilitychange'))
    })
    await ready.waitFor()
    assert.equal(records, 1)
    assert.equal(assets, 1, 'stored and inline cards in one reply reuse the SVG renderer')
    await page.evaluate((raw) => window.repeatQuiz(raw, 'siblings', 3), JSON.stringify(svg))
    await ready.nth(2).waitFor({ state: 'attached' })
    assert.equal(assets, 2, 'three simultaneous cards in another reply fetch one new renderer')
    assert.equal(await page.locator('iframe[sandbox="allow-scripts"]').count(), 3)
    console.log('PASS reply-scoped renderer reuse across concurrent, inline and stored cards')
    console.log('PASS saved figure loads once when the host window becomes visible')
    console.log('PASS distant inline and saved figures defer network and iframe creation')

    // A real first-paint timeout may retry once on return, never in a loop.
    await page.route('**/dsh-visual-response/lesson', (route) =>
      route.fulfill({ body: '/* silent frame */' }),
    )
    await stream({ type: 'lesson', title: '启动超时', content: { kind: 'ns', blocks: ['等待'] } })
    await timeout.waitFor()
    assert.match(await timeout.innerText(), /加载超时.*15 秒/)
    const first = await page.locator('iframe').elementHandle()
    await position(3100)
    await position(0)
    await page.waitForFunction((node) => !node.isConnected, first)
    await timeout.waitFor()
    const second = await page.locator('iframe').elementHandle()
    await position(3100)
    await position(0)
    assert(await second.evaluate((node) => node.isConnected))
    await page.unroute('**/dsh-visual-response/lesson')

    // Fill only this isolated browser context. Viewing a live card must not
    // evict another card or refresh an existing record's savedAt timestamp.
    const prefix = 'dsh-visual-response:1:'
    await page.evaluate((prefix) => {
      for (let i = 0; i < 256; i++)
        localStorage.setItem(prefix + 'old-' + i, JSON.stringify({ state: { choice: 1 }, savedAt: i }))
    }, prefix)
    const rows = () => page.evaluate(() => Object.entries(localStorage).sort())
    const before = await rows()
    const slider = {
      type: 'function',
      title: '接受概率',
      controls: [{ key: 'T', label: '温度', min: 0.2, max: 5, step: 0.1, value: 1 }],
      content: { x: [0, 6], curves: [{ name: 'p', expr: 'exp(-x/T)' }] },
    }
    await stream(slider)
    await ready.waitFor()
    const control = frame.getByRole('slider')
    await position(3000)
    await position(0)
    assert.deepEqual(await rows(), before)
    await control.press('ArrowRight')
    await page.waitForFunction((prefix) => !localStorage.getItem(prefix + 'old-0'), prefix)
    const edited = await rows()
    assert.equal(edited.length, 256)
    assert.equal(edited.filter(([key]) => key.startsWith(prefix + 'old-')).length, 255)
    await stream({
      type: 'chart',
      title: '城市',
      content: { kind: 'bar', labels: ['甲', '乙'], series: [['数量', [12, 35]]] },
    })
    await frame.locator('#root svg').first().waitFor()
    await ready.waitFor()
    await stream(slider)
    await ready.waitFor()
    await position(3000)
    await position(0)
    assert.equal(await control.inputValue(), '1.1')
    assert.deepEqual(await rows(), edited)
    console.log(
      'PASS full progress storage survives idle renders, scrolling and restoring an edited card',
    )
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    const readings = await control.evaluate((input) => {
      const label = input.closest('label')
      const digits = label.querySelector('.digits[aria-hidden=true]')
      const out = label.querySelector('output')
      try {
        return ['1.2', '1.2', '1.3'].map((value, i) => {
          performance.now = () => i * 50
          input.value = value
          input.dispatchEvent(new Event('input'))
          const runs = digits.getAnimations({ subtree: true })
          return [out.value, ...new Set(runs.map((a) => a.playbackRate))]
        })
      } finally {
        delete performance.now
      }
    })
    assert.deepEqual(readings, [
      ['1.2', 1],
      ['1.2', 1],
      ['1.3', 2],
    ])
    console.log('PASS offscreen recovery, bounded retry and temperature slider')
    const curve = (expr) => ({
      type: 'function',
      title: '函数测试',
      content: { curves: [{ name: 'f', expr }] },
    })
    await stream(curve('unknown(x)'))
    await page.locator('.vr-invalid summary').filter({ hasText: '表达式错误' }).waitFor()
    assert.equal(await page.locator('iframe').count(), 0)
    await stream(curve('sin(x'))
    await page.locator('.vr-alert').filter({ hasText: '表达式错误' }).waitFor()
    await stream(curve('sqrt(-1)'))
    await page.locator('.vr-alert').filter({ hasText: '绘制失败' }).waitFor()
    await page.route('**/dsh-visual-response/svg', (route) => route.fulfill({ status: 503 }), {
      times: 1,
    })
    await page.evaluate((raw) => window.repeatQuiz(raw, 'retry', 1), JSON.stringify(svg))
    await page.locator('.vr-status').filter({ hasText: '加载失败' }).waitFor()
    await page.getByRole('button', { name: '重试', exact: true }).click()
    await ready.waitFor()
    console.log('PASS expression, drawing and loading errors have separate messages')
  } finally {
    await page.close()
  }
}
