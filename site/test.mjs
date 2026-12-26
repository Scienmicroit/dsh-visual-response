import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const pageOnly = process.argv[2] === '--page-only'
const root = pageOnly
  ? new URL('../.local/site-preview/', import.meta.url)
  : process.argv[2] || new URL('../.local/pages/', import.meta.url)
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
    const surface = page.locator('.landscape')
    const marker = surface.locator('.markers circle').last()
    const initial = await marker.getAttribute('transform')
    assert(initial)
    assert.equal(await page.locator('.modes [aria-current]').getAttribute('href'), '#trends')
    await surface.hover({ position: { x: 35, y: 60 } })
    await page.waitForFunction(
      (start) =>
        document.querySelector('.markers circle:last-child').getAttribute('transform') !== start,
      initial,
    )
    await page.mouse.move(0, 0)
    await page.waitForFunction(
      (start) =>
        document.querySelector('.markers circle:last-child').getAttribute('transform') === start,
      initial,
    )
    assert.equal(await page.locator('.sample').count(), 6)
    assert.equal(await page.locator('#faq details').count(), 7)
    const navigate = async (link) => {
      const id = await link.getAttribute('href')
      await link.click()
      await page.waitForFunction((id) => {
        const top = document.querySelector(id).getBoundingClientRect().top
        return (
          Math.abs(top) < 1 ||
          (top > 0 &&
            top < innerHeight &&
            scrollY + innerHeight >= document.documentElement.scrollHeight - 1)
        )
      }, id)
    }
    assert.equal(
      await page.locator('html').evaluate((el) => getComputedStyle(el).scrollBehavior),
      'smooth',
    )
    await navigate(page.locator('.primary'))
    const checkCopy = async (selector) => {
      const block = page.locator(selector)
      const expected = await block.locator('.source').textContent()
      assert(expected.trim())
      await block.locator('.copy').click()
      assert.equal(await page.evaluate(() => window.copied), expected)
    }
    if (pageOnly) {
      assert.equal(await page.locator('iframe, #reset, #expand, script[src*="viewer"]').count(), 0)
      await page.locator('.modes a').last().click()
      await page.locator('nav a[href="#quiz"]').click()
      await page.locator('#open-card[href$="#quiz"]').waitFor()
      await checkCopy('.prompt')
      await checkCopy('.follow')
      await page.locator('#install').click()
      await page.locator('#close').click()
      await page.locator('#setup').waitFor({ state: 'hidden' })
      await page.locator('#language').click()
      await page.locator('#open-card[href$="#quiz"]').waitFor()
      assert.deepEqual(errors, [])
      console.log('PASS', file, width, 'independent page, navigation, copy, install, language')
      await page.close()
      continue
    }
    const frame = page.frameLocator('iframe')
    const select = async (id) => {
      const link = page.locator(`nav a[href="#${id}"]`)
      if (await link.isHidden())
        await page
          .locator('.modes a')
          .nth(Number(await link.getAttribute('data-group')))
          .click()
      if (!(await link.getAttribute('aria-current'))) await link.click()
      await page.locator(`iframe.ready[src*="${id}-"]`).waitFor()
      await page.locator('iframe.ready').evaluate(async (el) => {
        await Promise.all(el.getAnimations().map((a) => a.finished))
      })
      assert.equal(await frame.locator('#error').innerText(), '')
      assert(await page.evaluate(() => document.body.scrollWidth <= innerWidth))
    }
    const en = file === 'en.html'
    assert.equal(await page.locator('nav [aria-current]').getAttribute('href'), '#trends')
    await select('trends')
    // Check a real legend interaction through the chart's normal view-state message.
    await page.evaluate(() => {
      window.addEventListener('message', (e) => {
        if (e.source === document.querySelector('iframe')?.contentWindow && e.data?.event === 'state')
          window.hiddenSeries = e.data.data.view.hidden
      })
    })
    const chart = frame.locator('#root svg').first()
    const widthPx = await chart.evaluate((el) => el.clientWidth)
    await chart.click({ position: { x: widthPx / 2 - 26, y: 18 } })
    await page.waitForFunction(() => window.hiddenSeries?.length === 1)
    assert.deepEqual(await page.evaluate(() => window.hiddenSeries), [en ? 'Dine-in' : '堂食'])

    await select('commute')
    const weights = frame.getByRole('slider')
    assert.equal(await weights.count(), 3)
    assert.match(await frame.locator('.ev-best').innerText(), /骑车|Bike/)
    await weights.nth(1).press('End')
    assert.match(await frame.locator('.ev-best').innerText(), /地铁|Metro/)
    await weights.nth(0).press('Home')
    assert.match(await frame.locator('.ev-best').innerText(), /打车|Taxi/)

    await select('launch')
    const task = frame.locator('.ev-task').first()
    await task.click()
    assert.equal(await task.getAttribute('aria-pressed'), 'true')
    assert.match(await frame.locator('.ev-live').innerText(), /17%/)
    await checkCopy('.follow')
    await navigate(page.locator('.links a[href="#library"]'))
    await checkCopy('.sample:nth-child(2)')
    await navigate(page.locator('.links a[href="#start"]'))
    await checkCopy('#start .package')
    await checkCopy('.command')
    await navigate(page.locator('.links a[href="#faq"]'))
    const faq = page.locator('#faq details').first()
    const folded = await faq.evaluate((el) => el.offsetHeight)
    for (const duration of [400, 300]) {
      await faq.locator('summary svg').click()
      const [timing, height] = await faq.evaluate(async (el) => {
        const timing = getComputedStyle(el, '::details-content').transitionDuration
        await Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished))
        return [timing, el.offsetHeight]
      })
      assert.equal(timing.split(',')[0], duration / 1000 + 's')
      assert(duration === 400 ? height > folded : height === folded)
    }
    await navigate(page.locator('.links a[href="#demos"]'))
    assert.equal(await task.getAttribute('aria-pressed'), 'true')
    await task.click()
    assert.match(await frame.locator('.ev-live').innerText(), /0%/)

    await select('budget')
    const rent = frame.getByRole('spinbutton').nth(1)
    const balance = frame.locator('.ev-positive b')
    const amount = async () => Number((await balance.innerText()).replaceAll(',', ''))
    assert.equal(await amount(), 2600)
    await rent.fill('3200')
    assert.equal(await amount(), 2200)
    await rent.fill('5500')
    assert.equal(await frame.locator('.ev-over b').innerText(), '100')

    await select('sine')
    assert.equal(await page.locator('.modes a').first().getAttribute('href'), '#budget')
    const angle = frame.getByRole('slider')
    assert.match(await page.locator('h1').evaluate((el) => getComputedStyle(el).fontFamily), /Georgia/)
    // Reversing several times in the same task must not coalesce digit animations.
    const motions = await angle.evaluate((el) => {
      const digits = document.querySelector('.digits')
      return [100, 10, 99, 100].map((value) => {
        el.value = value
        el.dispatchEvent(new Event('input', { bubbles: true }))
        return digits.getAnimations({ subtree: true }).some((a) => a.effect.getTiming().duration === 600)
      })
    })
    assert(motions.every(Boolean))
    await angle.press('End')
    await frame.getByText('θ = 360°', { exact: true }).waitFor()
    await frame.getByText('sin θ = 0.000', { exact: true }).waitFor()
    await checkCopy('.prompt')
    await page.locator('#reset').click()
    await frame.getByText('θ = 57°', { exact: true }).waitFor()
    await select('sort')
    await frame.locator('#seek').press('End')
    assert.deepEqual(await frame.locator('.cell b').allTextContents(), ['3', '4', '6', '8'])
    await select('tree')
    const seek = frame.locator('#seek')
    // Let Chromium finish routing input to the resized iframe before starting a drag.
    await seek.hover({ position: { x: 8, y: 15 } })
    await frame.locator('#seek:hover').waitFor()
    const track = frame.locator('.track')
    const r = await track.boundingBox()
    assert(r.height === 5 && r.width > 30)
    assert.equal(await track.locator('i').count(), 8)
    const move = (n) => page.mouse.move(r.x + (r.width * n) / 7, r.y + r.height / 2)
    await move(0)
    await page.mouse.down()
    await frame.locator('.range.pressed').waitFor()
    for (const [n, expected] of [
      [0.55, 0],
      [0.8, 1],
      [0.4, 1],
      [0.2, 0],
      [4.85, 5],
    ]) {
      await move(n)
      assert.equal(Number(await seek.inputValue()), expected, `${file}: drag to ${n} steps`)
    }
    await page.mouse.up()
    await seek.press('Home')
    await frame.getByText(file === 'en.html' ? 'Inorder' : '中序', { exact: true }).click()
    await frame
      .getByText(file === 'en.html' ? 'Inorder traversal' : '中序遍历', { exact: true })
      .waitFor()
    await seek.press('End')
    await frame.getByText('D → B → E → A → F → C → G', { exact: true }).waitFor()
    await select('quiz')
    assert.equal(await frame.locator('.grade').count(), 0)
    await frame.getByRole('button', { name: 'B', exact: true }).click()
    await frame.locator('.grade.right').waitFor()
    await page.locator('#language').click()
    await page.locator('iframe.ready[src*="quiz-"]').waitFor()
    assert.equal(await page.locator('html').getAttribute('lang'), file === 'en.html' ? 'zh' : 'en')
    assert.equal(await frame.locator('.grade').count(), 0)
    const times = await page.evaluate(() => {
      const setup = document.querySelector('#setup')
      const duration = () =>
        setup
          .getAnimations()
          .find((a) => !a.effect.pseudoElement)
          ?.effect.getTiming().duration
      const trigger = document.querySelector('#install')
      trigger.scrollIntoView({ behavior: 'instant' })
      trigger.click()
      const open = duration()
      document.querySelector('#close').click()
      const close = duration()
      trigger.click()
      return [open, close, duration()]
    })
    assert.deepEqual(times, [400, 300, 400])
    await page.locator('#setup:modal').waitFor()
    assert.equal(await page.locator('#setup code').innerText(), 'dsh-visual-response')
    assert(await page.locator('#install[data-away]').count())
    await page.waitForFunction(() => document.querySelector('#setup').getAnimations().length === 0)
    // Let the browser update iframe hit testing after the dialog covers the quiz.
    await page.evaluate(
      () =>
        new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
    )
    await page.locator('#setup .copy').click()
    assert.equal(await frame.locator('.grade').count(), 0)
    assert.equal(await page.evaluate(() => window.copied), 'dsh-visual-response')
    await page.keyboard.press('Escape')
    await page.locator('#setup').waitFor({ state: 'hidden' })
    assert(await page.locator('#install:focus').count())
    await frame.getByRole('button', { name: 'B', exact: true }).click()
    await frame.locator('.grade.right').waitFor()
    await page.locator('#expand').click()
    await page.locator('#stage[data-modal=open]').waitFor()
    await page.waitForFunction(() => document.querySelector('#stage').getAnimations().length === 0)
    await frame.locator('body').press('Escape')
    await page.locator('#stage:modal').waitFor({ state: 'hidden' })
    await frame.locator('.grade.right').waitFor()
    assert(await page.locator('#expand:focus').count())
    await page.emulateMedia({ reducedMotion: 'reduce' })
    assert.equal(
      await page.locator('html').evaluate((el) => getComputedStyle(el).scrollBehavior),
      'auto',
    )
    await surface.hover({ position: { x: 35, y: 60 } })
    assert.equal(await marker.getAttribute('transform'), initial)
    await page.locator('#install').scrollIntoViewIfNeeded()
    assert(
      await page.evaluate(() => {
        const setup = document.querySelector('#setup')
        document.querySelector('#install').click()
        if (!setup.matches(':modal') || setup.getAnimations().length) return false
        document.querySelector('#close').click()
        return !setup.open && document.activeElement.id === 'install'
      }),
    )
    await select('sine')
    await angle.press('End')
    assert.equal(
      await frame.locator('.digits').evaluate((el) => el.getAnimations({ subtree: true }).length),
      0,
    )
    assert.deepEqual(errors, [])
    console.log(
      'PASS',
      file,
      width,
      'trends, commute, launch, budget, modes, serif, slider, steps, digits, reset, fullscreen, sort, traversal, quiz, language, install, copy, reduced motion',
    )
    await page.close()
  }
} finally {
  await browser.close()
}
