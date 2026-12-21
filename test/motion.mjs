import assert from 'node:assert/strict'

// Anchorback Motion v1.0.4, MOT-001/002 & PAT-001/002. Test a real dialog
// and its sandboxed iframe. A screenshot of either end misses a snap on exit.
export async function fullscreenMotion(page, spec) {
  const card = page.locator('dialog.vr-card')
  await page.evaluate((figure) => {
    document.querySelector('main').style.maxWidth = '540px'
    window.stream(JSON.stringify(figure), false)
  }, spec)
  await card.locator('[data-vr-menu="download"]:enabled').waitFor()
  const toggle = card.locator('button[aria-label$="全屏"]')
  const original = await card.boundingBox()
  const frame = await card.locator('iframe').elementHandle()
  const trace = () =>
    card.evaluate(
      (d) =>
        new Promise((resolve) => {
          const samples = []
          const size = d.querySelector('iframe')
          const key = d.querySelector('[aria-label$="全屏"]')
          const wasOpen = d.matches(':modal')
          const start = performance.now()
          let timing, backdrop
          const measure = () => {
            const r = d.getBoundingClientRect()
            const modal = d.matches(':modal')
            const a = d.getAnimations().find((a) => a.effect.target === d && !a.effect.pseudoElement)
            if (a) {
              const { duration, easing } = a.effect.getTiming()
              timing = { duration, easing }
            }
            // A busy renderer may skip the short interval between the two
            // finishes. Read the actual transition as well as sampling opacity.
            if (!backdrop) {
              const fade = document
                .getAnimations()
                .find(
                  (run) =>
                    run.effect.target === d &&
                    run.effect.pseudoElement === '::backdrop' &&
                    run.transitionProperty === 'opacity',
                )
              if (fade) {
                const { duration, delay, easing } = fade.effect.getTiming()
                backdrop = { duration, delay, easing }
              }
            }
            samples.push({
              modal,
              width: r.width,
              height: r.height,
              dim: modal ? Number(getComputedStyle(d, '::backdrop').opacity) : 0,
              frame: size.offsetWidth + 'x' + size.offsetHeight,
              buttonWidth: key.getBoundingClientRect().width,
            })
            if (performance.now() - start > 1500 || (timing && !a && modal !== wasOpen))
              resolve({ samples, timing, backdrop })
            else requestAnimationFrame(measure)
          }
          key.click()
          measure()
        }),
    )
  const open = await trace()
  assert.equal(open.timing.duration, 400)
  assert.equal(open.timing.easing.replaceAll(' ', ''), 'cubic-bezier(0.34,1.2,0.64,1)')
  assert.equal(open.samples[0].dim, 0)
  assert.equal(open.samples.at(-1).dim, 1)
  assert.deepEqual(open.backdrop, { duration: 300, delay: 0, easing: 'ease-out' })
  await page.mouse.click(4, 4)
  assert(await card.evaluate((d) => d.matches(':modal') && d.contains(document.activeElement)))
  const close = await trace()
  assert.deepEqual(close.timing, { duration: 300, easing: 'ease-out' })
  assert.deepEqual(close.backdrop, { duration: 240, delay: 0, easing: 'ease-out' })
  assert.equal(close.samples[0].dim, 1)
  assert.equal(close.samples.at(-1).dim, 0)
  assert.equal(close.samples.at(-1).modal, false)
  for (const { samples } of [open, close]) {
    const direction = samples.at(-1).dim ? 1 : -1
    assert(samples.some((s) => s.dim > 0.1 && s.dim < 0.9))
    assert(new Set(samples.map((s) => s.frame)).size <= 2, 'iframe reflowed continuously')
    for (const [i, s] of samples.entries()) {
      if (i) assert((s.dim - samples[i - 1].dim) * direction >= -0.001, 'backdrop changed direction')
      if (direction === -1 && i) {
        assert(
          s.width <= samples[i - 1].width + 0.5 && s.height <= samples[i - 1].height + 0.5,
          'return jumped',
        )
      }
      assert(Math.abs(s.buttonWidth - samples[0].buttonWidth) < 1, 'toolbar changed size')
    }
  }
  assert.deepEqual(await card.boundingBox(), original)
  assert(await toggle.evaluate((b) => b === document.activeElement))
  assert(await frame.evaluate((f) => f.isConnected))
  console.log(
    'PASS Anchorback shell, continuous backdrop, blocked background, toolbar and iframe continuity',
  )

  // Reverse twice while aperture and mask are moving. Force the fallback for
  // hosts without element-scoped snapshots and exercise the same timings.
  const reversed = await card.evaluate(async (d) => {
    const body = d.querySelector('.vr-body')
    body.startViewTransition = undefined
    const key = d.querySelector('[aria-label$="全屏"]')
    const sample = () => [
      d.getBoundingClientRect().width,
      d.getBoundingClientRect().height,
      Number(getComputedStyle(d, '::backdrop').opacity),
    ]
    const step = async () => {
      await new Promise((resolve) => setTimeout(resolve, 85))
      const before = sample()
      key.click()
      return [before, sample()]
    }
    key.click()
    const a = await step()
    const b = await step()
    delete body.startViewTransition
    return [a, b]
  })
  for (const [before, after] of reversed)
    for (let i = 0; i < before.length; i++)
      assert(Math.abs(before[i] - after[i]) < 0.1, 'direction change snapped')
  await page.waitForTimeout(480)
  assert(await card.evaluate((d) => d.matches(':modal') && d.dataset.modal === 'open'))
  const returned = await card.evaluate(async (d) => {
    const main = d.closest('main')
    const key = d.querySelector('[aria-label$="全屏"]')
    const a = d.parentElement
    // A frame callback may be a whole refresh interval before the end.
    // Measure the completed transform before the host removes the modal
    // styles. Re-targeting cancels earlier animations during the flight.
    let landing
    d.animate = function (...args) {
      const run = Element.prototype.animate.apply(this, args)
      run.finished.then(
        () => {
          if (d.matches(':modal')) landing = d.getBoundingClientRect().left
        },
        () => {},
      )
      return run
    }
    key.click()
    const t = performance.now()
    let moved = false,
      hidden = false,
      visible = false
    while (d.matches(':modal') && performance.now() - t < 1000) {
      const elapsed = performance.now() - t
      if (!moved && elapsed > 55) {
        main.style.marginLeft = '60px'
        moved = true
      }
      if (!hidden && elapsed > 110) {
        main.style.marginLeft = '120vw'
        hidden = true
      }
      if (!visible && elapsed > 175) {
        main.style.marginLeft = '42px'
        visible = true
      }
      await new Promise(requestAnimationFrame)
    }
    delete d.animate
    const target = a.getBoundingClientRect().left
    return {
      distance: Math.abs(landing - target),
      settled: Math.abs(d.getBoundingClientRect().left - target),
      ms: performance.now() - t,
      done: visible && landing !== undefined && !d.matches(':modal'),
    }
  })
  assert(returned.done && returned.ms < 440 && returned.distance < 4, JSON.stringify(returned))
  assert(returned.settled < 1, JSON.stringify(returned))
  assert(await frame.evaluate((f) => f.isConnected))
  await page.evaluate(() => {
    document.querySelector('main').style.cssText = ''
  })
  console.log(
    'PASS open/close interruption, moving anchor, lost anchor and re-entry on the original deadline',
  )
}
