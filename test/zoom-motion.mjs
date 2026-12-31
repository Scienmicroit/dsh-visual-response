import assert from 'node:assert/strict'

// Exercise the real fullscreen range and the sandbox together. The native
// input always holds the destination, even during a visual transition.
export async function zoomMotion(page, slider, stage, button, settled) {
  const rail = page.locator('.vr-track > span')
  const meter = page.locator('.vr-percentage')
  const track = await slider.boundingBox()
  const move = (fraction) =>
    page.mouse.move(track.x + 6 + (track.width - 12) * fraction, track.y + track.height / 2)
  const timing = () =>
    rail.evaluate((bar) => {
      const run = bar.getAnimations()[0]
      const style = getComputedStyle(bar, '::after')
      return {
        position: bar.getBoundingClientRect().width / bar.parentElement.getBoundingClientRect().width,
        press: [style.transitionDuration, style.transitionTimingFunction],
        duration: run?.effect.getTiming().duration,
        easing: run?.effect.getTiming().easing,
      }
    })
  const direct = async () => {
    const { duration, position } = await timing()
    assert.equal(duration, undefined)
    assert(Math.abs(position - Number(await slider.inputValue()) / 100) < 0.001)
    assert.equal(await stage.evaluate((s) => s.querySelector('.sheet').getAnimations().length), 0)
  }
  const normal = await page.evaluate(() => !matchMedia('(prefers-reduced-motion: reduce)').matches)
  const viewport = page.viewportSize()
  try {
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await move(0.84)
    await page.mouse.down()
    const press = await timing()
    await page.mouse.up()
    assert.deepEqual(press.press, ['0.1s', 'ease-out'])
    assert.equal(press.duration, 300)
    assert.equal(press.easing, 'cubic-bezier(0.2, 0.75, 0.25, 1)')
    assert(press.position < Number(await slider.inputValue()) / 100)
    assert.deepEqual((await timing()).press, ['0.22s', 'cubic-bezier(0.2, 1.6, 0.4, 1)'])
    assert.equal(await meter.getAttribute('aria-hidden'), 'true')
    assert(await meter.isVisible())
    // A drag, even following an unfinished track click, takes over at once.
    await move(0.2)
    await page.mouse.down()
    await move(0.5)
    await direct()
    await move(0.6)
    await page.mouse.up()
    await direct()
    await slider.press('End')
    assert.equal((await timing()).duration, 300)
    const before = (await timing()).position
    await slider.press('Home')
    const reverse = await timing()
    assert.equal(reverse.duration, 300)
    assert(reverse.position > 0 && (before > 0.99 || reverse.position < 0.99))
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await settled()
    await direct()
    assert.equal(await meter.evaluate((m) => m.getAnimations({ subtree: true }).length), 0)
    assert.equal((await timing()).press[0], '0s')
    const step = async (name, percent) => {
      await button(name).click()
      await page.waitForFunction(
        (value) => document.querySelector('.vr-rail input').getAttribute('aria-valuetext') === value,
        percent.toFixed(1) + '%',
      )
    }
    await step('放大', 30)
    await direct()
    await step('缩小', 25)
    await direct()
    assert(await button('缩小').isDisabled())
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    // Drive several different targets in a single turn, including a width
    // change and a reversal. Every input must have its own new digit motion.
    const results = await slider.evaluate((s) => {
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
      const box = document.querySelector('.vr-percentage > span')
      const point = [...box.children].find((e) => e.textContent === '.')
      const seen = new Set()
      const change = (n, time) => {
        performance.now = () => time
        set.call(s, (100 * Math.log(n / 25)) / Math.log(48))
        s.dispatchEvent(new Event('input', { bubbles: true }))
        const runs = box.getAnimations({ subtree: true })
        const fresh = runs.filter((a) => !seen.has(a))
        for (const a of fresh) seen.add(a)
        const entering = fresh.filter((a) => !a.effect.target.hasAttribute('data-out'))
        return {
          value: s.getAttribute('aria-valuetext'),
          rates: [...new Set(fresh.map((a) => a.playbackRate))],
          slowest: Math.min(...runs.map((a) => a.playbackRate)),
          durations: [...new Set(fresh.map((a) => a.effect.getTiming().duration))],
          delays: entering.map((a) => Math.round(a.effect.getTiming().delay)).sort((a, b) => a - b),
          pointFixed: point.isConnected && !point.getAnimations().length,
        }
      }
      try {
        return [
          change(36.1, 0),
          change(37.2, 100),
          change(36.1, 150),
          change(136.4, 190),
          change(130.4, 206),
          change(100.1, 206),
          change(99.9, 406),
        ]
      } finally {
        delete performance.now
      }
    })
    assert.deepEqual(
      results.map((r) => r.value),
      ['36.1%', '37.2%', '36.1%', '136.4%', '130.4%', '100.1%', '99.9%'],
    )
    for (const result of results) {
      assert(result.pointFixed)
      assert.deepEqual(result.durations, [600])
      assert(result.delays.length)
    }
    assert.deepEqual(results[0].delays, [0, 83, 167])
    assert.deepEqual(results[1].delays, [0, 0])
    assert.equal(results[3].delays.length, 2) // 36.1 → 136.4 retains both 3 and 6.
    assert.deepEqual(
      results.map((r) => r.rates),
      [[1], [2], [4], [5], [5], [5], [1]],
    )
    assert.equal(results[1].slowest, 2)
    assert.equal(results[2].slowest, 4)
    assert.equal(results[3].slowest, 5)
    await settled()
    await direct()
    assert.equal(await slider.getAttribute('aria-valuetext'), '99.9%')
    const actual = await stage.evaluate(
      (s) => new DOMMatrixReadOnly(getComputedStyle(s.querySelector('#root')).transform).a,
    )
    assert(Math.abs(actual - 0.999) < 0.001)
    // Reverse from a fractional slider value, then step during animation.
    await step('缩小', 90)
    await step('放大', 100)
    await step('放大', 110)
    await step('放大', 120)
    await step('缩小', 110)
    await settled()
    await direct()
    await page.setViewportSize({ width: 380, height: 680 })
    await slider.hover()
    const tip = await meter.boundingBox()
    const actions = await page.locator('.vr-card[data-modal="open"] .vr-actions').boundingBox()
    assert(tip.y >= actions.y + actions.height, 'Percentage must clear wrapped toolbar buttons')
    await page.setViewportSize(viewport)
    await button('完整显示').click()
    await settled()
    console.log(
      'PASS Anchorback MOT-005 press, release, track, drag, reversal, reduced motion and MOT-003 dense percentage changes',
    )
  } finally {
    await page.setViewportSize(viewport)
    await page.emulateMedia({ reducedMotion: normal ? 'no-preference' : 'reduce' })
  }
}
