import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { zoomMotion } from './zoom-motion.mjs'

export async function figureWidths({ page, frame, card, stream, button, naturalHeight }) {
  const viewport = page.viewportSize()
  const desktop = { width: 896, height: 900 }
  const narrow = { width: 380, height: 680 }
  const width = () => frame.locator('#root').evaluate(() => innerWidth)
  // Measure the actual rendered object, not just its enlarged iframe.
  async function checkZoom(selector, long = false) {
    const image = frame.locator(selector).first()
    const measure = () =>
      image.evaluate((el) => {
        const box = el.getBoundingClientRect()
        const stage = el.closest('.stage')
        return [box.width, box.height, box.x, box.y, stage.clientWidth, stage.clientHeight]
      })
    const before = await measure()
    const zoom = card.locator('.vr-head .vr-actions > .vr-zoom')
    assert.equal(await zoom.count(), 0)
    await button('全屏').click()
    await page.locator('.vr-card[data-modal="open"]').waitFor()
    await card.evaluate((d) => Promise.allSettled(d.getAnimations().map((a) => a.finished)))
    await zoom.waitFor()
    assert.equal(await frame.locator('.magnify').count(), 0)
    assert.deepEqual(
      await zoom.locator('button').evaluateAll((bs) => bs.map((b) => b.getAttribute('aria-label'))),
      ['缩小', '放大', '适应宽度', '完整显示'],
    )
    const tools = await zoom.boundingBox()
    const follow = await button('追问').boundingBox()
    assert(Math.abs(tools.x + tools.width - follow.x) < 1 && Math.abs(tools.y - follow.y) < 1)
    const slider = zoom.getByRole('slider', { name: '图形缩放' })
    const track = await slider.boundingBox()
    assert.equal(await slider.getAttribute('step'), 'any')
    const minus = await button('缩小').boundingBox()
    const plus = await button('放大').boundingBox()
    assert(track.x >= minus.x + minus.width && track.x + track.width <= plus.x)
    const readScale = async () => {
      // The renderer posts the result back to the host after painting.
      const expected = ((await measure())[0] / before[0]) * 100
      await page.waitForFunction(
        (percent) =>
          Math.abs(
            parseFloat(document.querySelector('.vr-zoom input')?.getAttribute('aria-valuetext')) -
              percent,
          ) < 0.1,
        expected,
      )
      return parseFloat(await slider.getAttribute('aria-valuetext'))
    }
    const [w, h, x, y, sw, sh] = await measure()
    const scale = w / before[0]
    if (!long) assert(scale > 1.05, selector + ' must enlarge the figure')
    assert(Math.abs(h / before[1] - scale) < 0.005, selector + ' distorted')
    assert(x >= -1 && y >= -1 && Math.abs(2 * x + w - sw) < 2, selector + ' off center')
    assert(y + h <= sh + 1 && Math.abs(2 * y + h - sh) < 2, selector + ' must fit vertically')
    if (long) assert(h > sh * 0.9 && scale < 1, 'tall chart should fit the available height')
    if (selector === 'circle' || long || selector === 'canvas' || selector === '#root svg') {
      const stage = frame.locator('.stage')
      // Sample the actual endpoint after both animation timelines have run.
      const waitForMotion = (element) =>
        element.evaluate(async (el) => {
          await new Promise(requestAnimationFrame)
          await Promise.allSettled(el.getAnimations().map((a) => a.finished))
          await new Promise(requestAnimationFrame)
        })
      const settled = () =>
        Promise.all([
          waitForMotion(stage.locator('.sheet')),
          waitForMotion(zoom.locator('.vr-track > span')),
        ])
      const initial = await readScale()
      const assertFullView = async () => {
        await settled()
        // Reapplying a serialized CSS transform can round fractional pixels.
        const box = await measure()
        assert.ok(
          box.every((v, i) => Math.abs(v - [w, h, x, y, sw, sh][i]) < 0.1),
          box.join(', '),
        )
        assert.equal(await readScale(), initial)
        assert(
          await stage.evaluate(
            (s) => s.scrollWidth === s.clientWidth && s.scrollHeight === s.clientHeight,
          ),
        )
      }
      if (selector === 'circle') {
        await zoomMotion(page, slider, stage, button, settled)
        await assertFullView()
      }
      await button('放大').click()
      await settled()
      const larger = await readScale()
      assert.equal(larger % 10, 0)
      assert(larger > initial && larger <= initial + 10)
      await button('缩小').click()
      await settled()
      assert.equal(await readScale(), Math.max(larger - 10, Math.min(25, initial)))
      await button('完整显示').click()
      await assertFullView()
      const fitWidth = button('适应宽度')
      await fitWidth.click()
      await settled()
      const wide = await measure()
      assert.ok(wide[0] >= w - 0.1)
      if (long) assert(wide[1] > sh)
      await button('完整显示').click()
      await assertFullView()
      await fitWidth.click()
      await settled()
      const atWidth = await readScale()
      await stage.dispatchEvent('wheel', { deltaY: -110, clientX: 200, clientY: 150, ctrlKey: true })
      const after = await measure()
      assert.ok(after[0] > wide[0] * 1.1)
      assert((await readScale()) > atWidth * 1.1)
      const bounds = await stage.boundingBox()
      await page.mouse.move(bounds.x + 120, bounds.y + 105)
      await page.mouse.down()
      await page.mouse.move(bounds.x + 190, bounds.y + 114, { steps: 4 })
      await page.mouse.up()
      assert.deepEqual(await measure(), after, 'pressing and dragging must not pan the figure')
      assert.doesNotMatch(await stage.evaluate((s) => getComputedStyle(s).cursor), /grab/)
      await stage.dblclick({ position: { x: 100, y: 100 } })
      await assertFullView()
      // Drag the actual range input. After release, the thumb must stay at
      // the last input, with both axes available to native wheel scrolling.
      const move = (f) =>
        page.mouse.move(track.x + 6 + f * (track.width - 12), track.y + track.height / 2)
      await move(Number(await slider.inputValue()) / 100)
      await page.mouse.down()
      await move(0.78)
      const mid = (await measure())[0]
      await move(0.88)
      await page.mouse.up()
      const enlarged = await measure()
      assert(enlarged[0] > mid && mid > w)
      assert(Math.abs((await readScale()) - (enlarged[0] / before[0]) * 100) < 0.1)
      const scroll = () => stage.evaluate((s) => [s.scrollLeft, s.scrollTop])
      const background = await page.evaluate(() => scrollY)
      await page.mouse.move(bounds.x + sw / 2, bounds.y + sh / 2)
      for (const [dx, dy] of [
        [0, 68],
        [57, 0],
        [0, -45],
        [-37, 0],
      ]) {
        const [left, top] = await scroll()
        await page.mouse.wheel(dx, dy)
        const moved = await stage.evaluate(
          async (s, [x, y]) => {
            for (let i = 0; i < 30; i++) {
              await new Promise(requestAnimationFrame)
              if (Math.abs(s.scrollLeft - x) < 1 && Math.abs(s.scrollTop - y) < 1) return true
            }
            return [s.scrollLeft, s.scrollTop, x, y]
          },
          [left + dx, top + dy],
        )
        assert.equal(moved, true, selector + ' scroll ' + JSON.stringify(moved))
        assert.equal((await measure())[0], enlarged[0])
      }
      assert.equal(await page.evaluate(() => scrollY), background)
      if (long) {
        // A physical Control key is distinguishable from a synthetic pinch.
        const previous = await scroll()
        await slider.focus()
        await page.keyboard.down('Control')
        try {
          await stage.dispatchEvent('wheel', { ctrlKey: true, deltaY: 42, cancelable: true })
        } finally {
          await page.keyboard.up('Control')
        }
        assert.deepEqual(await scroll(), [previous[0], previous[1] + 42])
        assert.equal((await measure())[0], enlarged[0])
        await stage.dispatchEvent('wheel', { ctrlKey: true, deltaY: 10, clientX: 200, clientY: 150 })
        assert((await measure())[0] < enlarged[0])
      }
      await slider.press('End')
      assert(await button('放大').isDisabled())
      await slider.press('Home')
      assert(await button('缩小').isDisabled())
      await slider.press('ArrowRight')
      assert(await button('缩小').isEnabled())
      await button('完整显示').click()
      await assertFullView()
      if (long) {
        await fitWidth.click()
        await button('退出全屏').click()
        await page.locator('.vr-card:not([data-modal])').waitFor()
        await naturalHeight()
        await button('全屏').click()
        await page.locator('.vr-card[data-modal="open"]').waitFor()
        await card.evaluate((d) => Promise.allSettled(d.getAnimations().map((a) => a.finished)))
        await assertFullView()
      }
    }
    await button('退出全屏').click()
    await page.locator('.vr-card:not([data-modal])').waitFor()
    assert.equal(await zoom.count(), 0)
    assert.equal(await frame.locator('.stage[tabindex]').count(), 0)
    await naturalHeight()
    assert.deepEqual(await measure(), before)
  }
  const checkCentered = async () => {
    const [left, right] = await card.evaluate((el) => {
      const column = el.closest('main').getBoundingClientRect()
      const box = el.getBoundingClientRect()
      return [box.left - column.left, column.right - box.right]
    })
    assert(left >= -1 && Math.abs(left - right) <= 1, `Card margins: ${left}px / ${right}px`)
  }
  // Changing the exercise sends a width request, then another height
  // message after the host applies that width. Wait for both, with a bound.
  const arraySize = async (target, greater) => {
    await frame.locator('#root').evaluate(
      async (root, { target, greater }) => {
        for (let i = 0; i < 30; i++) {
          await new Promise(requestAnimationFrame)
          if (
            (greater ? innerWidth > target : innerWidth === target) &&
            innerHeight === root.scrollHeight + document.querySelector('footer').offsetHeight
          )
            return
        }
      },
      { target, greater },
    )
    await naturalHeight()
    await checkCentered()
  }
  const show = async (title, type, content, extra = {}) => {
    await stream(JSON.stringify({ type, title, content, ...extra }), false)
    await card.getByText(title, { exact: true }).waitFor()
    await frame.locator('#root > *').first().waitFor()
    await page.locator('.vr-loading').waitFor({ state: 'hidden' })
    await naturalHeight()
    await checkCentered()
    return width()
  }
  const checkRows = async () => {
    const rows = await frame
      .locator('.trace-values')
      .evaluateAll((grids) =>
        grids.map((grid) => new Set([...grid.children].map((cell) => cell.offsetTop)).size),
      )
    assert.deepEqual(rows, [1, 1])
  }
  try {
    await page.setViewportSize(desktop)
    // The loading overlay must not disappear with the default 376px height
    // while the taller graph is still waiting to report its measurements.
    await page.evaluate(() => {
      const events = []
      function observe({ source, data }) {
        if (source !== document.querySelector('iframe[title="遍历图首屏"]')?.contentWindow) return
        events.push(data.event)
        if (data.event === 'ready') window.removeEventListener('message', observe)
      }
      window.addEventListener('message', observe)
      window.initialGraphEvents = events
    })
    await show('遍历图首屏', 'lesson', {
      kind: 'graph',
      nodes: ['A', 'B', 'C', 'D', 'E'],
      directed: true,
      edges: [
        [0, 1],
        [0, 2],
        [1, 3],
        [2, 4],
        [3, 4],
      ],
    })
    const events = await page.evaluate(() => {
      const names = window.initialGraphEvents
      delete window.initialGraphEvents
      return names
    })
    assert.equal(events.at(-1), 'ready')
    assert(events.includes('size') && events.includes('width'), events.join(', '))
    assert(await frame.locator('#root').evaluate(() => innerHeight > 376))
    for (const chart of [
      { kind: 'bar', labels: ['甲', '乙'], series: [{ name: '订单数', data: [0, 0] }] },
      {
        kind: 'scatter',
        series: [
          {
            name: '通勤',
            data: [
              [42, 52],
              [55, 72],
              [61, 44],
            ],
          },
        ],
      },
    ]) {
      const w = await show(chart.kind, 'chart', chart, { static: true })
      assert(w < 600)
      await checkZoom('#root svg')
      if (chart.kind === 'bar') {
        await show('交互柱形图', 'chart', chart)
        await checkZoom('#root svg')
      }
    }
    const seq = await show(
      '连接时序',
      'diagram',
      'sequenceDiagram\nparticipant C as 客户端\nparticipant S as 服务器\nC->>S: 请求连接\nS-->>C: 确认\nC->>S: 应答',
    )
    assert(seq < 480)
    const svg = frame.locator('#root > svg')
    const size = await svg.boundingBox()
    assert(size.width > seq - 64 && size.width <= seq)
    const download = page.waitForEvent('download')
    await button('PNG').click()
    const png = await readFile(await (await download).path())
    assert.equal(png.readUInt32BE(16), 2 * seq)
    await checkZoom('#root > svg')
    await checkCentered()
    assert.equal(await width(), seq)
    await page.setViewportSize(narrow)
    await naturalHeight()
    await checkCentered()
    assert((await width()) < seq)
    await page.setViewportSize(desktop)
    await naturalHeight()
    await checkCentered()
    assert.equal(await width(), seq)

    await show('曲面全屏滚动', 'surface', 'Math.sin(x)*Math.cos(y)')
    await checkZoom('canvas')
    assert.match(await frame.locator('#note').innerText(), /滚轮缩放/)

    await show(
      '长流程回归',
      'diagram',
      'flowchart TD\nA{温度 > 0} --> B{气压 > 0} --> C{速度 > 0} --> D{计数 > 0} --> E{总量 > 0} --> F{时间 > 0} --> G{余量 > 0} --> H[结束]',
    )
    await checkZoom('#root > svg', true)
    await show(
      '等比示意图',
      'svg',
      '<svg viewBox="0 0 400 200"><circle cx="200" cy="100" r="88"/></svg>',
    )
    await checkZoom('circle')
    // A function uses the full conversation column. Leave room to grow in
    // the modal, as in DSH with its workspace sidebar open.
    const column = page.locator('main')
    const initialWidth = await column.evaluate((el) => el.style.maxWidth)
    await column.evaluate((el) => (el.style.maxWidth = '540px'))
    try {
      await show('函数比例', 'function', { curves: [{ name: 'y', expr: 'x*x' }] }, { static: true })
      await checkZoom('#root svg')
    } finally {
      await column.evaluate((el, w) => (el.style.maxWidth = w), initialWidth)
    }
    assert((await show('短公式', 'formula', 'a^2+b^2=c^2')) < 480)
    await checkZoom('.katex-display')
    assert(
      (await show('矩阵', 'lesson', {
        kind: 'matrix',
        rows: [
          [1, 2],
          [3, 4],
        ],
      })) < 480,
    )
    const compact = await show('排序宽度', 'lesson', { kind: 'insertion' }, { numbers: [5, 2, 4, 1] })
    assert(compact < 600)
    await frame.getByLabel('初始数组').fill('9,8,7,6,5,4,3,2,1,0')
    await frame.getByText('应用', { exact: true }).click()
    await arraySize(compact + 200, true)
    const large = await width()
    assert(large > compact + 200)
    await frame.getByLabel('初始数组').fill('5,2,4,1')
    await frame.getByText('应用', { exact: true }).click()
    await arraySize(compact, false)
    assert.equal(await width(), compact)
    const queue = await show('先入队再出队', 'lesson', {
      kind: 'queue',
      items: [7, 3, 9],
      ops: [['dequeue'], ['enqueue', 5], ['dequeue'], ['dequeue'], ['dequeue']],
    })
    assert(queue < 600)
    await frame.getByLabel('播放进度').press('End')
    await naturalHeight()
    assert.equal(await frame.locator('.rail .unit').count(), 0)
    assert.equal(await width(), queue)
    console.log(
      'PASS proportional zoom, slider, pinch, native two-axis scroll, no grab, tall chart fit on entry and re-entry',
    )
    assert(
      (await show(
        '核对出栈和出队顺序',
        'lesson',
        {
          kind: 'trace',
          steps: [
            { note: '栈：9 → 5 → 3 → 7', values: [9, 5, 3, 7] },
            { note: '队列：7 → 3 → 9 → 5', values: [7, 3, 9, 5] },
          ],
        },
        { static: true },
      )) < large,
    )
    await checkRows()
    await page.setViewportSize(narrow)
    await naturalHeight()
    await checkRows()
    await page.setViewportSize(desktop)
    const paging = (refs) => ({ kind: 'paging', slots: 3, refs, policy: 'lru' })
    const small = await show('短访问串', 'lesson', paging([1, 0, 2, 1]))
    assert(small < 600)
    assert(
      (await show('长访问串', 'lesson', paging([1, 0, 2, 1, 3, 0, 2, 1, 4, 0, 5, 2, 0]))) > small + 200,
    )
  } finally {
    await page.setViewportSize(viewport)
  }
  console.log(
    'PASS intrinsic diagram width, PNG, fullscreen and narrow, formula, matrix, arrays, trace and paging',
  )
}
