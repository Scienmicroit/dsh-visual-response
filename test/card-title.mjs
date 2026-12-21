import assert from 'node:assert/strict'

export async function cardTitle(page, spec) {
  const card = page.locator('.vr-card')
  const label = card.locator('.vr-heading')
  const tip = card.locator('.vr-title-tip:popover-open')
  const title = '流图的区域：有界区域、外部无界区域和环形复杂度的关系及计算步骤'.repeat(2)
  const size = page.viewportSize()
  const button = (name) => card.getByRole('button', { name, exact: true })
  const show = async (title) => {
    await page.evaluate((figure) => window.stream(JSON.stringify(figure), false), { ...spec, title })
    await label.getByText(title, { exact: true }).waitFor()
    await card.locator('[data-vr-menu="download"]:enabled').waitFor()
  }
  try {
    await show('短标题')
    await label.hover()
    assert.equal(await label.evaluate((el) => getComputedStyle(el).maskImage), 'none')
    assert.equal(await label.evaluate((el) => el.getAnimations({ subtree: true }).length), 0)
    assert.equal(await tip.count(), 0)
    await page.mouse.move(0, 0)
    await show(title)
    await card.locator('.vr-heading[tabindex]').waitFor()
    const faded = await label.evaluate((el) => getComputedStyle(el).maskImage)
    assert.match(faded, /linear-gradient/)
    await label.hover({ position: { x: 8, y: 9 } })
    await tip.waitFor()
    assert.equal(await tip.textContent(), title)
    const start = await tip.boundingBox()
    await label.hover({ position: { x: 52, y: 9 } })
    assert((await tip.boundingBox()).x > start.x + 40)
    const checkLoop = async () => {
      // Seek the real animations to either side of both 500 ms turnarounds.
      const { duration, positions, turns } = await label.evaluate((el) => {
        const text = el.firstElementChild
        const animations = el.getAnimations({ subtree: true })
        const duration = text.getAnimations()[0].effect.getTiming().duration
        for (const animation of animations) animation.pause()
        const sample = (time) => {
          for (const animation of animations) animation.currentTime = time
          const box = el.getBoundingClientRect()
          const ink = text.getBoundingClientRect()
          return [ink.left - box.left, ink.right - box.right, getComputedStyle(el).maskPosition]
        }
        const positions = Array.from({ length: 9 }, (_, i) => sample((i * duration) / 2))
        const turns = [duration, 2 * duration].map((time) =>
          [-251, -249, 249, 251].map((delta) => sample(time + delta)),
        )
        return { duration, positions, turns }
      })
      assert.equal(positions[0][0], 0)
      assert(positions[1][0] < 0 && positions[1][1] > 0)
      assert(Math.abs(positions[2][1]) < 1)
      assert(positions[3][0] > positions[2][0] && positions[3][0] < 0)
      assert.notEqual(positions[0][2], positions[2][2])
      assert.deepEqual(positions.slice(4), positions.slice(0, 5))
      for (const [before, arrived, waiting, after] of turns) {
        assert.deepEqual(arrived, waiting)
        assert.notEqual(before[0], arrived[0])
        assert.notEqual(after[0], waiting[0])
      }
      return duration
    }
    const longDuration = await checkLoop()
    await page.mouse.move(0, 0)
    await tip.waitFor({ state: 'hidden' })
    assert.equal(await label.evaluate((el) => el.getAnimations({ subtree: true }).length), 0)
    assert.equal(await label.locator('span').evaluate((el) => getComputedStyle(el).transform), 'none')
    await label.hover()
    await tip.waitFor()
    assert.equal(await label.evaluate((el) => el.getAnimations({ subtree: true }).length), 2)
    await page.mouse.move(0, 0)
    await show(title.slice(0, title.length / 2))
    await label.hover()
    await tip.waitFor()
    assert((await checkLoop()) < longDuration)
    await page.mouse.move(0, 0)
    await show(title)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await button('全屏').click()
    await button('完整显示').waitFor()
    await label.hover()
    await tip.waitFor()
    assert.equal(await label.evaluate((el) => el.getAnimations({ subtree: true }).length), 0)
    await page.keyboard.press('Escape')
    await tip.waitFor({ state: 'hidden' })
    assert(await card.evaluate((d) => d.matches(':modal')))
    await page.setViewportSize({ width: 1600, height: 800 })
    await card.locator('.vr-heading[tabindex]').waitFor({ state: 'detached' })
    await page.setViewportSize({ width: 360, height: 600 })
    await card.locator('.vr-heading[tabindex]').waitFor()
    await label.hover()
    await tip.waitFor()
    const rect = await tip.boundingBox()
    assert(rect.x >= 0 && rect.x + rect.width <= 360 && rect.y + rect.height <= 600)
    for (const b of await card.locator('.vr-actions button:visible').all()) {
      const r = await b.boundingBox()
      assert(r.x >= 16 && r.x + r.width <= 344)
    }
    await button('退出全屏').click()
    await card.locator('.vr-zoom').waitFor({ state: 'detached' })
  } finally {
    await page.mouse.move(0, 0)
    await page.setViewportSize(size)
    await page.emulateMedia({ reducedMotion: 'no-preference' })
  }
  console.log(
    'PASS looping title and fade, 500 ms at both ends, leave and re-enter, tooltip, resize, narrow and reduced motion',
  )
}
