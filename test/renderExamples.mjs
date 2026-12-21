import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
export async function renderExamples({
  page,
  browser,
  records,
  card,
  frame,
  issues,
  checkHeader,
  checkFit,
  naturalHeight,
  button,
  show,
  playback,
  variable,
  insertion,
  figure,
}) {
  for (const [i, spec] of records.entries()) {
    console.log('Testing', i, spec.title)
    await show(i)
    if (i === records.length - 1) {
      assert.match(await page.locator('.vr-alert').innerText(), /超时|运行失败/)
      assert.match(await page.locator('.vr-readable').innerText(), /超时/)
      assert.equal(await page.locator('.vr-body').isVisible(), false)
      continue
    }
    if (await page.locator('.vr-alert').count()) {
      issues.push(await page.locator('.vr-alert').innerText())
      console.log(issues.at(-1))
      continue
    }
    if (i === records.length - 2) {
      assert.match(await frame.locator('#root').innerText(), /undefined undefined undefined undefined/)
      assert.equal(await frame.locator('#root img,#root script').count(), 0)
      continue
    }
    await page.waitForTimeout(120)
    await checkFit()
    await card.screenshot({ path: '.local/shots/' + i + '.png' })
    if (spec === playback) {
      const sequence = [
        '5241',
        '5_41',
        '5_41',
        '_541',
        '2541',
        '25_1',
        '25_1',
        '2_51',
        '2_51',
        '2451',
        '245_',
        '245_',
        '24_5',
        '24_5',
        '2_45',
        '2_45',
        '_245',
        '1245',
      ]
      await page.setViewportSize({ width: 1280, height: 820 })
      await page.locator('main').evaluate((el) => {
        el.style.maxWidth = '824px'
      })
      const cells = frame
        .locator('svg text:is([y="200"],[y="202"],[y="215"],[y="210"],[y="213"])')
        .filter({ hasText: /^(空位|[1245]|—)$/ })
      for (const [step, state] of sequence.entries()) {
        if (step) await frame.getByRole('button', { name: '下一步' }).click()
        const key = !step ? '—' : step <= 4 ? '2' : step <= 9 ? '4' : '1'
        const expected = [key, ...state.split('').map((v) => (v === '_' ? '空位' : v))]
        await frame
          .locator('#counter')
          .getByText(step + 1 + ' / 18', { exact: true })
          .waitFor()
        await naturalHeight()
        assert.deepEqual(await cells.allTextContents(), expected)
        if ([0, 3, 17].includes(step))
          await card.screenshot({ path: '.local/shots/playback-' + step + '.png' })
      }
      await frame.getByRole('button', { name: '上一步' }).click()
      await frame.getByText('17 / 18', { exact: true }).waitFor()
      await frame.getByLabel('播放进度').press('Home')
      await frame.getByText('1 / 18', { exact: true }).waitFor()
      const download = page.waitForEvent('download')
      await button('HTML').click()
      await (await download).saveAs('.local/shots/playback.html')
      await page.setViewportSize({ width: 850, height: 770 })
      await page.locator('main').evaluate((el) => {
        el.style.maxWidth = ''
      })
      continue
    }
    if (spec === variable) {
      const compact = await naturalHeight()
      assert(compact < 200)
      const change = frame.getByRole('button', { name: '切换长度' })
      await change.click()
      const expanded = await naturalHeight()
      assert.equal(expanded - compact, 1160)
      assert(expanded > page.viewportSize().height)
      await change.click()
      assert.equal(await naturalHeight(), compact)
      await button('全屏').click()
      await button('退出全屏').waitFor()
      // A frame locator can report a stable button while its parent is
      // still translating. Click only after the shell is at the target.
      await card.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)))
      await change.click()
      assert.equal(await frame.getByRole('slider').inputValue(), '1')
      await button('退出全屏').click()
      await button('全屏').waitFor()
      assert.equal(await naturalHeight(), expanded)
      await change.click()
      assert.equal(await naturalHeight(), compact)
    }
    if (spec === insertion) {
      await checkHeader(true)
      await page.setViewportSize({ width: 1280, height: 820 })
      await page.locator('main').evaluate((el) => {
        el.style.maxWidth = '824px'
      })
      const slider = frame.getByRole('slider')
      for (let step = 0; step <= 11; step++) {
        if (step) await frame.getByRole('button', { name: /下一步/ }).click()
        await frame.getByText('步骤 ' + step + ' / 11', { exact: true }).waitFor()
        assert.equal(await slider.inputValue(), String(step))
        const actual = await naturalHeight()
        assert(actual > 500)
        if (step === 2) {
          console.log(
            'Insertion step 2 / iframe height',
            actual,
            'card height',
            (await card.boundingBox()).height,
          )
          await page.setViewportSize({ width: 1280, height: 420 })
          assert.equal(await naturalHeight(), actual)
          await page.setViewportSize({ width: 1280, height: 820 })
        }
        if (step === 0 || step === 2)
          await card.screenshot({ path: '.local/shots/insertion-' + step + '.png' })
      }
      const download = page.waitForEvent('download')
      await button('HTML').click()
      const path = process.cwd() + '/.local/shots/insertion.html'
      await (await download).saveAs(path)
      const offline = await browser.newPage({ offline: true, viewport: { width: 1024, height: 440 } })
      await offline.goto('file://' + path)
      const replay = offline.frameLocator('iframe')
      await replay.getByText('步骤 11 / 11').waitFor()
      await replay.getByRole('button', { name: /上一步/ }).click()
      await replay.getByText('步骤 10 / 11').waitFor()
      await checkFit(replay)
      await offline.close()
      await slider.press('ArrowLeft')
      await frame.getByText('步骤 10 / 11').waitFor()
      await button('全屏').click()
      await page.waitForTimeout(460)
      await checkFit()
      await button('退出全屏').click()
      await page.waitForTimeout(380)
      await naturalHeight()
      assert.equal(await slider.inputValue(), '10')
      for (const [width, height] of [
        [720, 600],
        [390, 740],
        [1280, 1024],
      ]) {
        await page.setViewportSize({ width, height })
        await page.waitForTimeout(100)
        await naturalHeight()
        await checkHeader(true)
        await card.screenshot({ path: '.local/shots/insertion-' + width + '.png' })
      }
      await page.setViewportSize({ width: 850, height: 770 })
      await page.locator('main').evaluate((el) => {
        el.style.maxWidth = ''
      })
    }
    if (i === 0) {
      const slider = frame.getByRole('slider')
      await slider.press('ArrowRight')
      await frame.getByText('斜率 = 2.2').waitFor()
      await button('全屏').click()
      await page.waitForTimeout(460)
      assert(await card.evaluate((e) => e.matches(':modal')))
      await frame.getByText('斜率 = 2.2').waitFor()
      await frame.locator('body').press('Escape')
      await page.waitForTimeout(380)
      assert(!(await card.evaluate((e) => e.matches(':modal'))))
      await button('查看源码').click()
      assert((await page.locator('.vr-source').innerText()).includes('viewBox'))
      await button('重置').click()
      await frame.getByText('斜率 = 2.0').waitFor()
      const pending = page.waitForEvent('download')
      await button('HTML').click()
      const path = process.cwd() + '/.local/shots/visual.html'
      await (await pending).saveAs(path)
      const offline = await browser.newPage({ offline: true })
      offline.on('pageerror', (e) => console.log('offline', e.message.slice(0, 200)))
      await offline.goto('file://' + path)
      await offline.frameLocator('iframe').locator('circle').waitFor({ timeout: 5000 })
      await offline.close()
    }
    if (spec === figure) {
      // DSH updates the root inset when its native window enters or exits fullscreen.
      const initial = page.viewportSize()
      await page.setViewportSize({ width: 1280, height: 820 })
      const setInset = (value) =>
        page.evaluate(
          (v) => document.documentElement.style.setProperty('--dsh-frame-overlay-top', v),
          value,
        )
      await setInset('calc(48px + 20px)')
      await button('全屏').click()
      await button('退出全屏').waitFor()
      await card.evaluate((el) => Promise.all(el.getAnimations().map((animation) => animation.finished)))
      for (const [value, top] of [
        ['68px', 68],
        ['20px', 20],
        ['', 16],
      ]) {
        await setInset(value)
        assert.deepEqual(await card.boundingBox(), {
          x: 16,
          y: top,
          width: 1248,
          height: 820 - top - 16,
        })
        assert.equal(await card.evaluate((el) => getComputedStyle(el).webkitAppRegion), 'no-drag')
        await checkFit()
      }
      await setInset('68px')
      for (const action of await card.locator('.vr-actions > button').all()) {
        assert((await action.boundingBox()).y >= 68)
        await action.click({ trial: true })
      }
      await button('查看源码').click()
      await card.locator('.vr-source').waitFor()
      await button('退出全屏').click()
      await button('全屏').waitFor()
      await button('查看源码').click()
      await setInset('')
      await page.setViewportSize(initial)
      await naturalHeight()
      console.log('PASS fullscreen controls clear DSH window chrome and restore inline layout')
    }
    if (spec.numbers) {
      await frame.getByLabel('初始数组').fill('9,3,6,1')
      await frame.getByText('应用').click()
      await frame.getByText('选取基准值 1').waitFor()
      await frame.getByLabel('播放进度').press('End')
      await frame.getByText('排序完成').waitFor()
      assert.deepEqual((await frame.locator('svg text').allTextContents()).slice(0, -1), [
        '1',
        '3',
        '6',
        '9',
      ])
      const saved = page.waitForEvent('download')
      await button('HTML').click()
      await (await saved).saveAs('.local/shots/sort.html')
    } else if (spec.frames) {
      await frame.getByRole('button', { name: '下一步' }).click()
      await frame.getByText('Step 1').waitFor()
      await frame.getByRole('button', { name: '播放' }).click()
      await frame.getByText('Step 4').waitFor()
      await frame.locator('span[data-action]').click()
      await frame
        .locator('span[data-action]')
        .getByText('2', { exact: true })
        .or(frame.locator('span[data-action]').filter({ hasText: '2' }))
        .first()
        .waitFor()
      const restore = frame.getByRole('button', { name: '复原' })
      assert.equal(await restore.getAttribute('type'), 'button')
      assert.equal(await restore.getAttribute('onclick'), null)
      assert(await frame.getByRole('button', { name: '未知' }).isDisabled())
      assert(await frame.getByRole('button', { name: '禁止' }).isDisabled())
      await restore.click()
      await frame.locator('span[data-action]').filter({ hasText: '1' }).waitFor()
    }
    if (spec.type === 'svg' || spec.static) {
      assert.equal(await button('重置').count(), 0)
      assert.equal(await frame.getByRole('slider').count(), 0)
      assert.equal(await frame.getByRole('button').count(), 0)
      if (spec.type === 'svg') {
        await naturalHeight()
        await frame.getByText('切点', { exact: true }).waitFor()
      } else
        assert.equal(
          await frame.locator('main').evaluate((el) => getComputedStyle(el).pointerEvents),
          'none',
        )
    }
    if (i <= 5 || spec.type === 'svg' || spec.static) {
      const pending = page.waitForEvent('download', { timeout: 5000 }).catch(() => null)
      await button('PNG').click()
      const file = await pending
      if (!file) {
        issues.push('PNG ' + i)
        console.log('PNG failed', i, await card.innerText())
      } else {
        await file.saveAs('.local/shots/export' + i + '.png')
        if ((await fs.stat(await file.path())).size < 1000) issues.push('empty PNG ' + i)
      }
    }
  }
}
