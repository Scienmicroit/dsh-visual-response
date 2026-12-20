import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

// Keep the separate initialization rows and explicit empty branch from DSH.
const sum = [
  'sum = 0',
  'i = 1',
  {
    while: 'i ≤ 10',
    body: ['读入 x', { if: 'x > 0', then: ['sum = sum + x'], else: [] }, 'i = i + 1'],
  },
  '输出 sum',
]

// Both orientations of each loop, including unequal parallel branches.
const variants = [
  { while: 'A', body: ['计数'] },
  { until: 'B', body: ['继续'] },
  { for: 'i = 1..3', side: 'right', body: ['读取'] },
  {
    if: '多次执行',
    then: [{ while: '继续', side: 'right', body: ['处理'] }],
    else: ['收集', '分类', '汇总', '报告'],
  },
  {
    switch: '类型',
    cases: [
      ['甲', [{ for: 'k = 1..5', body: ['取样'] }]],
      ['乙', [{ until: '完成', side: 'left', body: ['发送'] }]],
      ['丙', ['检查', '装载', { call: '提交' }]],
    ],
  },
  '结束',
]

export async function nsLayout({ page, frame, card, stream, naturalHeight, button }) {
  const viewport = page.viewportSize()
  const ns = frame.locator('#root > .ns')
  const show = async (title, blocks, notation) => {
    await stream(
      JSON.stringify({ title, type: 'lesson', content: { kind: 'ns', blocks, notation } }),
      false,
    )
    await card.getByText(title, { exact: true }).waitFor()
    await ns.waitFor()
    await page.locator('.vr-loading').waitFor({ state: 'hidden' })
    await naturalHeight()
  }
  const boundaries = async (count) => {
    const result = await ns.evaluate((root) => {
      const errors = []
      const loops = root.querySelectorAll('.loop')
      const edges = (node, expected) => {
        const style = getComputedStyle(node)
        const actual = ['Top', 'Right', 'Bottom', 'Left'].map((side) =>
          parseFloat(style['border' + side + 'Width']),
        )
        if (actual.join() !== expected.join()) errors.push([node.className, actual, expected])
      }
      for (const loop of loops) {
        const post = !loop.previousElementSibling
        const right = loop.classList.contains('right')
        edges(loop, [0, 0, 0, 0])
        edges(loop.parentElement.querySelector(':scope > .test'), [0, 0, 0, 0])
        edges(loop.firstElementChild, [+!post, +right, +post, +!right])
      }
      for (const node of root.querySelectorAll('.blocks > *'))
        edges(node, [+!!node.previousElementSibling, 0, 0, 0])
      for (const row of root.querySelectorAll('.halves,.cases')) {
        edges(row, [1, 0, 0, 0])
        for (const column of row.children) {
          edges(column, [0, 0, 0, +!!column.previousElementSibling])
          const last =
            column.querySelector(':scope > .blocks')?.lastElementChild ?? column.lastElementChild
          if (Math.abs(last.getBoundingClientRect().bottom - row.getBoundingClientRect().bottom) > 1)
            errors.push('floating divider in ' + column.textContent)
        }
      }
      return { loops: loops.length, errors }
    })
    assert.deepEqual(result, { loops: count, errors: [] })
  }
  try {
    await show('累加正数：N-S 盒图', sum, 'standard')
    const size = await ns.boundingBox()
    assert(size.width / size.height < 1.45 && size.width >= 360)
    assert.equal(await ns.locator('.skip').count(), 1)
    await boundaries(1)

    // The exported bitmap is a separate render. Probe the exact corner using
    // its position in the frame, not a hard-coded row or a theme color.
    const corner = await ns.locator('.loop > .blocks').evaluate((body) => {
      const { x, y } = body.getBoundingClientRect()
      return { x, y, w: innerWidth }
    })
    const downloading = page.waitForEvent('download')
    await button('PNG').click()
    const path = '.local/shots/ns-sum.png'
    await (await downloading).saveAs(path)
    const strokes = await page.evaluate(
      async ({ png, x, y, w }) => {
        const image = new Image()
        image.src = 'data:image/png;base64,' + png
        await image.decode()
        const canvas = document.createElement('canvas')
        canvas.width = image.width
        canvas.height = image.height
        const ctx = canvas.getContext('2d')
        ctx.drawImage(image, 0, 0)
        const scale = image.width / w
        const pixel = (i, j) =>
          ctx.getImageData(Math.round(i * scale), Math.round(j * scale), 1, 1).data.join()
        const stroke = pixel(x + 12, y)
        return {
          left: pixel(x - 6, y) === stroke,
          up: pixel(x, y - 5) === stroke,
          down: pixel(x, y + 5) === stroke,
          body: pixel(x + 12, y + 5) === stroke,
        }
      },
      { png: (await readFile(path)).toString('base64'), ...corner },
    )
    assert.deepEqual(strokes, { left: false, up: false, down: true, body: false })
    await button('全屏').click()
    await page.locator('.vr-card[data-modal="open"]').waitFor()
    await card.evaluate((d) => Promise.allSettled(d.getAnimations().map((a) => a.finished)))
    const expanded = await ns.boundingBox()
    assert(expanded.width > size.width && expanded.width / expanded.height < 1.45)
    assert(Math.abs(expanded.width / size.width - expanded.height / size.height) < 0.005)
    await button('退出全屏').click()
    await page.locator('.vr-card:not([data-modal])').waitFor()
    await naturalHeight()
    assert.equal((await ns.boundingBox()).width, size.width)
    await show('多分支与镜像循环', variants, 'textbook')
    await boundaries(6)
    assert((await ns.boundingBox()).width > size.width)
    await page.setViewportSize({ width: 380, height: 680 })
    await naturalHeight()
    await boundaries(6)
    await show('窄屏正数求和', sum, 'standard')
    await boundaries(1)
    assert((await ns.boundingBox()).width < size.width)
  } finally {
    await page.setViewportSize(viewport)
  }
  console.log('PASS N-S loop corners, branch dividers, adaptive widths, PNG, fullscreen and narrow view')
}
