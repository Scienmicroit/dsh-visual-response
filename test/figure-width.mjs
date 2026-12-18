import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

export async function figureWidths({ page, frame, card, stream, button, naturalHeight }) {
  const viewport = page.viewportSize()
  const desktop = { width: 896, height: 900 }
  const narrow = { width: 380, height: 680 }
  const width = () => frame.locator('#root').evaluate(() => innerWidth)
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
    await button('全屏').click()
    await page.locator('.vr-card[data-modal="open"]').waitFor()
    assert((await width()) > seq)
    await button('退出全屏').click()
    await page.locator('.vr-card:not([data-modal])').waitFor()
    await naturalHeight()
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

    assert((await show('短公式', 'formula', 'a^2+b^2=c^2')) < 480)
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
