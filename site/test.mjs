import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const root = process.argv[2] || new URL('../.local/pages/', import.meta.url)
const browser = await chromium.launch({ channel: 'chrome' })
try {
  for (const [file, width] of [
    ['index.html', 1280],
    ['en.html', 360],
  ]) {
    const page = await browser.newPage({ viewport: { width, height: 800 } })
    // Check the copied text without changing the developer's system clipboard.
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', {
        value: {
          writeText: async (text) => {
            window.copied = text
          },
        },
      })
    })
    const errors = []
    page.on('pageerror', (error) => errors.push(error.message))
    page.on('response', (res) => {
      if (!res.ok() && res.status() >= 400) errors.push(res.url())
    })
    page.setDefaultTimeout(12000)
    await page.goto(new URL(file, root).href)
    const frame = page.frameLocator('iframe')
    const select = async (id) => {
      const link = page.locator(`nav a[href="#${id}"]`)
      await link.click()
      await page.locator(`iframe.ready[src*="${id}-"]`).waitFor()
      assert.equal(await frame.locator('#error').innerText(), '')
      assert(await page.evaluate(() => document.body.scrollWidth <= innerWidth))
    }
    const angle = frame.getByRole('slider')
    await angle.press('End')
    await frame.getByText('θ = 360°', { exact: true }).waitFor()
    await frame.getByText('sin θ = 0.000', { exact: true }).waitFor()
    await page.locator('.prompt .copy').click()
    assert.equal(await page.evaluate(() => window.copied), await page.locator('#prompt').textContent())
    await page.locator('#reset').click()
    await frame.getByText('θ = 57°', { exact: true }).waitFor()
    await select('sort')
    await frame.locator('#seek').press('End')
    assert.deepEqual(await frame.locator('.cell b').allTextContents(), ['3', '4', '6', '8'])
    await select('tree')
    await frame.getByText(file === 'en.html' ? 'Inorder' : '中序', { exact: true }).click()
    await frame.locator('#seek').press('End')
    await frame.getByText('D → B → E → A → F → C → G', { exact: true }).waitFor()
    await select('quiz')
    assert.equal(await frame.locator('.grade').count(), 0)
    await frame.getByRole('button', { name: 'B', exact: true }).click()
    await frame.locator('.grade.right').waitFor()
    await page.locator('#language').click()
    await page.locator('iframe.ready[src*="quiz-"]').waitFor()
    assert.equal(await page.locator('html').getAttribute('lang'), file === 'en.html' ? 'zh' : 'en')
    assert.equal(await frame.locator('.grade').count(), 0)
    await page.locator('#install').click()
    await page.locator('dialog[open]').waitFor()
    assert.equal(await page.locator('dialog code').innerText(), 'dsh-visual-response')
    // Let the browser update iframe hit testing after the dialog covers the quiz.
    await page.evaluate(
      () =>
        new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
    )
    await page.locator('dialog .copy').click()
    assert.equal(await frame.locator('.grade').count(), 0)
    assert.equal(await page.evaluate(() => window.copied), 'dsh-visual-response')
    await page.keyboard.press('Escape')
    await page.locator('dialog').waitFor({ state: 'hidden' })
    await page.locator('#expand').click()
    await page.locator('#stage:fullscreen').waitFor()
    await page.locator('#expand').click()
    await page.locator('#stage:fullscreen').waitFor({ state: 'hidden' })
    assert.deepEqual(errors, [])
    console.log(
      'PASS',
      file,
      width,
      'slider, reset, fullscreen, sort, traversal, quiz, language, install, copy',
    )
    await page.close()
  }
} finally {
  await browser.close()
}
