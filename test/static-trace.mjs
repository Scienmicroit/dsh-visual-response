import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { build } from 'esbuild'
import { chromium } from 'playwright'
import { inlineSpec } from '../ui/inline.js'

const stock = [
  { note: '开仓时的库存', values: [10, 20, 30] },
  { note: '二号仓收到货物', values: [10, 27, 30], focus: 1, code: 'stock[1] += 7' },
  { note: '三号仓清空，移出统计', values: [10, 27] },
]
const trace = (steps, options) =>
  inlineSpec({
    title: '库存变化',
    type: 'lesson',
    static: true,
    content: { kind: 'trace', steps },
    ...options,
  })
const full = Array.from({ length: 12 }, (_, i) => ({
  note: '批次 ' + (i + 1),
  values: Array.from({ length: 12 }, (_, j) => (i === j ? '转运途中' : 100)),
  focus: i,
}))
assert.throws(() => trace([...full, stock[0]]), /12/)
assert.throws(() => trace([{ ...stock[0], values: Array(13).fill(1) }]), /12/)
assert.throws(() => trace(stock, { cues: [{ step: 1, text: '开仓' }] }), /playable/)
trace(Array(200).fill({ ...stock[0], values: Array(50).fill(1) }), { static: false })

const runtime = (
  await build({
    entryPoints: ['engine/frame.js'],
    bundle: true,
    write: false,
    platform: 'browser',
    alias: { renderer: resolve('engine/lesson.js') },
    loader: { '.css': 'text' },
  })
).outputFiles[0].text
const template = await readFile('engine/frame.html', 'utf8')
const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const page = await browser.newPage({ offline: true })
  page.setDefaultTimeout(5000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  async function open(spec, width, dark = false) {
    await page.setViewportSize({ width, height: 900 })
    const payload = { token: 'testing', spec, dark, initial: { frame: 0, total: 3 } }
    const doc = template.replace(/__TOKEN__|__DATA__|__RUNTIME__/g, (k) =>
      k === '__TOKEN__'
        ? 'testing'
        : k === '__RUNTIME__'
          ? runtime.replace(/<\/script/gi, '<\\/script')
          : JSON.stringify(payload).replaceAll('<', '\\u003c'),
    )
    await page.goto('about:blank')
    await page.setContent(doc)
    await page.waitForSelector('#root > *')
    assert.equal(await page.locator('#error').innerText(), '')
  }
  const gate = {
    title: '门禁',
    type: 'lesson',
    content: { kind: 'ns', blocks: [{ if: '有人经过', then: ['亮灯'], else: [] }, '继续检测'] },
  }
  await open(inlineSpec(gate), 390)
  assert.deepEqual(await page.locator('.halves .stmt').allTextContents(), ['亮灯', '跳过'])
  for (const [content, text] of [
    [{ kind: 'stack', ops: [['push', 9], ['pop']] }, /空栈/],
    [{ kind: 'queue', ops: [['dequeue'], ['enqueue', 0]] }, /已执行 1 次，未执行 1 次/],
    [{ kind: 'linked', ops: [['insert', 0, 3]] }, /初始状态|插入|head/],
    [{ kind: 'tree', nodes: ['根', null, '右'] }, /共访问 2 个节点/],
    [
      {
        kind: 'graph',
        nodes: ['A', 'B', 'C', 'D'],
        edges: [
          [0, 1],
          [1, 0],
          [2, 3],
        ],
        order: 'bfs',
        start: 0,
      },
      /另有 2 个不可达/,
    ],
    [{ kind: 'paging', slots: 1, refs: [0, 0, 1, 0] }, /置换 2 次/],
    [
      {
        kind: 'schedule',
        jobs: [
          ['A', 2, 2],
          ['B', 6, 1],
        ],
      },
      /运行 3 · 空闲 4/,
    ],
    [{ kind: 'pipeline', instructions: ['LW R1, 0(R2)', 'ADD R3, R1, R4'] }, /时钟周期 7 \/ 7/],
    [
      {
        kind: 'pv',
        ops: [
          ['A', 'P'],
          ['B', 'P'],
          ['B', 'V'],
          ['A', 'V'],
        ],
      },
      /实际执行 3 次/,
    ],
  ]) {
    const title = content.kind === 'graph' ? '从 A 出发的有向图 BFS' : '示例'
    const spec = inlineSpec({ type: 'lesson', title, content, static: true })
    for (const width of [820, 320]) {
      await open(spec, width, width === 320)
      assert(await page.locator('#timeline').isHidden())
      assert.equal(
        await page.locator('#controls input,#controls button,#controls select,.predict').count(),
        0,
      )
      assert.match(await page.locator('#root').innerText(), text, content.kind)
      assert(
        await page.locator('#root').evaluate((e) => e.scrollWidth <= e.clientWidth + 1),
        content.kind,
      )
      if (content.kind === 'graph') {
        assert.equal(await page.locator('.visit').textContent(), 'A → B')
        assert.equal(await page.locator('svg path').count(), 3)
      }
    }
  }
  await open(trace(stock), 820)
  assert.equal(await page.locator('.trace-number').count(), 0)
  assert.equal(await page.locator('.trace-caption code').innerText(), 'stock[1] += 7')
  assert.equal(await page.locator('.trace-value.focused b').innerText(), '27')
  const columns = await page
    .locator('.trace-value:nth-child(2)')
    .evaluateAll((nodes) => nodes.map((n) => n.getBoundingClientRect().left))
  assert.equal(new Set(columns).size, 1)
  assert(await page.locator('#timeline').isHidden())
  assert.equal(await page.locator('.predict, [data-frames]').count(), 0)
  const insertion = inlineSpec({
    title: '插入排序',
    type: 'lesson',
    numbers: [5, 2, 4, 1],
    content: { kind: 'insertion' },
    static: true,
  })
  const old = trace(
    [
      { note: '初始：有序前缀只有 5', values: [5, 2, 4, 1] },
      { note: '插入 2 后', values: [2, 5, 4, 1] },
      { note: '插入 4 后', values: [2, 4, 5, 1] },
      { note: '插入 1 后', values: [1, 2, 4, 5] },
    ],
    { title: '插入排序的四轮结果' },
  )
  for (const item of [insertion, old]) {
    for (const width of [820, 320]) {
      await open(item, width, width === 320)
      assert.deepEqual(await page.locator('.trace-number').allTextContents(), [
        '初始',
        '第 1 趟',
        '第 2 趟',
        '第 3 趟',
      ])
      assert.deepEqual(await page.locator('li:last-child .trace-value b').allTextContents(), [
        '1',
        '2',
        '4',
        '5',
      ])
      if (item === insertion) {
        assert.deepEqual(
          await page
            .locator('li')
            .evaluateAll((rows) =>
              rows.map((row) => row.querySelectorAll('.trace-value.focused').length),
            ),
          [1, 2, 3, 4],
        )
        assert.match(
          await page.locator('li:nth-child(3) .trace-caption code').innerText(),
          /比较 2.*后移 1/,
        )
      }
      assert(await page.locator('#timeline').isHidden())
      assert.equal(await page.locator('#controls input, .predict').count(), 0)
      assert(await page.locator('#root').evaluate((root) => root.scrollWidth <= root.clientWidth))
    }
  }
  await open(trace(full), 300, true)
  assert.equal(await page.locator('.trace-value').count(), 144)
  assert(
    await page
      .locator('#root')
      .evaluate(
        (root) =>
          root.scrollWidth === root.clientWidth &&
          [...root.querySelectorAll('.trace-value')].every((c) => c.scrollWidth <= c.clientWidth),
      ),
  )
  await page.evaluate(() => {
    window.addEventListener('message', (e) => {
      if (e.data.event === 'png' && e.data.data) window.bitmap = e.data.data
    })
    window.postMessage({ token: 'testing', event: 'png' }, '*')
  })
  await page.waitForFunction(() => !!window.bitmap)
  assert(
    await page.evaluate(async () => {
      const image = new Image()
      image.src = window.bitmap
      await image.decode()
      const root = document.querySelector('#root')
      return (
        window.bitmap.startsWith('data:image/png') &&
        Math.abs(image.height - (image.width * root.scrollHeight) / root.scrollWidth) < 20
      )
    }),
  )
  const partial = [
    { note: '初始 · 空队列', values: [] },
    { note: '第1次操作 · 出队失败', values: [] },
    { note: '第3次操作 · 入队 5', values: [0, 5] },
  ]
  for (const width of [310, 820]) {
    await open(trace(partial), width)
    assert.equal(await page.locator('.trace-number').count(), 0)
    assert.deepEqual(
      await page.locator('.trace-caption').allTextContents(),
      partial.map((s) => s.note),
    )
    assert.equal(await page.locator('.empty-sequence').count(), 2)
    assert.equal(await page.locator('.trace-value').count(), 2)
    assert(await page.locator('#root').evaluate((el) => el.scrollWidth <= el.clientWidth))
  }
  await open(trace(partial, { static: false }), 820)
  assert.equal(await page.locator('#counter').innerText(), '快照 1 / 3')
  assert.equal(await page.locator('.empty-sequence').innerText(), '[] 空序列')
  await page.locator('#seek').press('End')
  assert.equal(await page.locator('#counter').innerText(), '快照 3 / 3')
  assert.deepEqual(await page.locator('.cell b').allTextContents(), ['0', '5'])
  await open(trace(stock, { static: false }), 820)
  assert(await page.locator('#timeline').isVisible())
  await page.locator('#next').click()
  assert.equal(await page.locator('.cell.active b').innerText(), '27')
  assert.deepEqual(errors, [])
  console.log('Static trace boundaries, layout, PNG and interactive playback passed')
} finally {
  await browser.close()
}
