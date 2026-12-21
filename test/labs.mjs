import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { sorts } from '../lessons.js'

export async function labs({ page, frame, card, stream, button, naturalHeight }) {
  const exports = []
  const show = async (title, content, extra = {}) => {
    await stream(JSON.stringify({ type: 'lesson', title, content, ...extra }), false)
    await page.getByText(title, { exact: true }).first().waitFor()
    await page.locator('.vr-loading').waitFor({ state: 'hidden' })
    assert.equal(await page.locator('.vr-alert,.vr-invalid').count(), 0)
    await naturalHeight()
  }
  const shot = async (name) => {
    await page.mouse.move(1, 1)
    await naturalHeight()
    await card.screenshot({ path: '.local/shots/lab-' + name + '.png' })
    if (name !== 'narrow') {
      const download = page.waitForEvent('download')
      await button('HTML').click()
      const path = '.local/shots/lab-' + name + '.html'
      await (await download).saveAs(path)
      exports.push([name, pathToFileURL(path).href])
    }
  }
  const next = () => frame.getByLabel('下一步').click()
  const seek = frame.locator('#seek')
  const last = () => seek.press('End')
  for (const kind of sorts) {
    await show(
      kind === 'quick' ? '快速排序 · 单向分区' : '排序 · ' + kind,
      { kind },
      { numbers: [3, 1, 4, 3, -1] },
    )
    const stage = frame.locator('.sort-stage')
    const total = frame.locator('.sort-total')
    assert.equal(await stage.innerText(), '初始状态')
    const originalTotal = await total.innerText()
    await next()
    assert.match(await stage.innerText(), kind === 'heap' ? /^建堆$/ : /^第 1 /)
    if (kind === 'quick') {
      await next()
      await shot(kind)
    }
    await last()
    assert.equal(await stage.innerText(), originalTotal)
    assert.equal(await total.count(), 0)
    assert.deepEqual(await frame.locator('.cell b').allTextContents(), ['-1', '1', '3', '3', '4'])
    await frame.getByLabel('初始数组').fill('9, 0, 5')
    await frame.getByText('应用').click()
    assert.equal(await stage.innerText(), '初始状态')
    const totals = {
      quick: '1 次分区',
      merge: '2 次归并',
      heap: '2 次取顶',
      radix: '1 趟',
      shell: '1 趟',
    }
    assert.equal(await total.innerText(), '共 ' + (totals[kind] ?? '2 趟'))
    await last()
    assert.equal(await stage.innerText(), '共 ' + (totals[kind] ?? '2 趟'))
    assert.deepEqual(await frame.locator('.cell b').allTextContents(), ['0', '5', '9'])
  }
  for (const [kind, add, remove] of [
    ['stack', '入栈', '出栈'],
    ['queue', '入队', '出队'],
    ['linked', '插入', '删除'],
  ]) {
    const title = { stack: '栈 · 后进先出', queue: '队列 · 先进先出', linked: '单链表 · 插入结点' }[kind]
    await show(title, { kind, items: ['A', 'B'] })
    if (kind === 'linked') await frame.getByLabel('下标').fill('1')
    await frame.getByLabel('元素值').fill('C')
    await frame.getByText(add, { exact: true }).click()
    assert.equal(await frame.locator('#counter').textContent(), '操作 1 / 1')
    await shot(kind)
    await frame.getByText(remove, { exact: true }).click()
    assert.deepEqual(
      await frame.locator('.unit b').allTextContents(),
      kind === 'queue' ? ['B', 'C'] : ['A', 'B'],
    )
    await frame.getByLabel('上一步').click()
    assert.equal(await frame.locator('.unit').count(), 3)
    await frame.getByLabel('元素值').fill('D')
    await frame.getByText(add, { exact: true }).click()
    assert.equal(await frame.locator('.unit').count(), 4)
    assert.equal(await seek.getAttribute('max'), '2')
    assert.equal(await seek.getAttribute('aria-valuetext'), '操作 2 / 2')
  }
  const tree = { kind: 'tree', nodes: ['A', 'B', 'C', 'D', 'E', null, 'F'] }
  await show('二叉树 · 对比四种遍历顺序', tree)
  assert.equal(await frame.locator('#counter').textContent(), '访问 0 / 6')
  await frame.getByText('中序', { exact: true }).click()
  await last()
  assert.equal(await frame.locator('.visit').textContent(), 'D → B → E → A → C → F')
  await seek.press('ArrowLeft')
  await shot('tree')
  const graph = {
    kind: 'graph',
    nodes: ['A', 'B', 'C', 'D', 'E'],
    edges: [
      [0, 1],
      [0, 2],
      [1, 3],
      [2, 4],
      [3, 4],
    ],
    directed: true,
  }
  await show('图 · 广度与深度优先遍历', graph)
  await next()
  await next()
  await shot('graph')
  await frame.getByText('深度优先 DFS').click()
  await last()
  assert.equal(await frame.locator('#counter').textContent(), '访问 5 / 5')
  assert.equal(await frame.locator('.visit').textContent(), 'A → B → D → E → C')
  await button('追问').click()
  assert.match(await page.getByLabel('追问内容').inputValue(), /A → B → D → E → C/)
  await button('关闭').click()
  await frame.getByLabel('起点').selectOption('4')
  await last()
  assert.equal(await frame.locator('.visit').textContent(), 'E')
  await frame.getByText(/4 个不可达/).waitFor()
  await show('二叉树 · 对比四种遍历顺序', tree)
  assert.equal(await frame.locator('.visit').textContent(), 'D → B → E → A → C')
  console.log('PASS eight sorts, manual operations, traversal, replay, question')
  const examples = [
    ['导数 · 从割线到切线', { kind: 'derivative', expr: 'x^2', at: 1, h: 1 }],
    ['定积分 · 中点矩形法', { kind: 'integral', expr: 'sin(x)', a: -1, b: 3, n: 10 }],
    ['极限 · 从左右两侧靠近零点', { kind: 'limit', expr: 'sin(x)/x', at: 0, k: 1 }],
    ['向量 · 合成、点积与投影', { kind: 'vector', u: [3, 1], v: [-1, 2] }],
    [
      '矩阵 · 水平剪切',
      {
        kind: 'transform',
        matrix: [
          [1, 1],
          [0, 1],
        ],
        v: [1, 2],
      },
    ],
  ]
  for (const [title, p] of examples) {
    await show(title, p)
    await frame.locator('.math svg').waitFor()
    assert.equal(await frame.locator('[d*="NaN"],[points*="NaN"]').count(), 0)
    await shot(p.kind)
    const initial = await frame.locator('.math').innerText()
    const slider = frame.getByRole('slider').last()
    await slider.press('ArrowLeft')
    assert.notEqual(await frame.locator('.math').innerText(), initial)
    if (p.kind === 'derivative') {
      await button('追问').click()
      assert.match(await page.getByLabel('追问内容').inputValue(), /h=0.99/)
      await button('关闭').click()
      const dl = page.waitForEvent('download')
      await button('PNG').click()
      await (await dl).saveAs('.local/shots/lab-export.png')
    }
  }
  for (const [title, matrix, v, expected] of [
    [
      '矩阵与一般向量',
      [
        [2, 1],
        [1, 2],
      ],
      [1, 0],
      '网格定向保持不变。当前向量与原向量不共线',
    ],
    [
      '正特征值',
      [
        [2, 1],
        [1, 2],
      ],
      [1, 1],
      '同向，Bv = 3v',
    ],
    [
      '反射轴',
      [
        [1, 0],
        [0, -1],
      ],
      [1, 0],
      '网格定向翻转。当前向量与原向量同向',
    ],
    [
      '旋转半圈',
      [
        [-1, 0],
        [0, -1],
      ],
      [1, 0],
      '反向，Bv = -1v',
    ],
    [
      '零特征值',
      [
        [1, 0],
        [0, 0],
      ],
      [0, 1],
      '原向量被映到原点',
    ],
    [
      '零向量',
      [
        [1, 0],
        [0, 1],
      ],
      [0, 0],
      '原向量为零向量',
    ],
  ]) {
    await show(title, { kind: 'transform', matrix, v, t: 1 }, { static: true })
    await frame.getByText(expected).waitFor()
  }
  await show(...examples[0])
  assert.equal(await frame.getByLabel('增量 h').inputValue(), '0.99')
  await show('负向投影', { kind: 'vector', u: [-1, -1], v: [6, 2] })
  const y = Number(await frame.locator('svg circle').getAttribute('cy'))
  assert(y > 16 && y < 286)
  const opposite = { kind: 'vector', u: [1, -1], v: [-1, 1] }
  await show('反向共线', opposite, { static: true })
  await frame.getByText('180°').waitFor()
  assert.equal(await frame.locator('.math .keys span').count(), 2)
  assert.equal(await frame.locator('.math svg circle').count(), 0)
  await show('反向共线时的投影', opposite, { static: true })
  await frame.getByText('投影点').waitFor()
  await show('绝对值的尖点', { kind: 'derivative', expr: 'abs(x)', at: 0 }, { static: true })
  await frame.getByText('无法确认').waitFor()
  assert.equal(await frame.getByRole('slider').count(), 0)
  const math = frame.locator('.math')
  const hole = math.locator('circle[fill="var(--bg)"]')
  const tangent = math.locator('line[stroke="var(--blue)"]')
  const oscillation = { kind: 'limit', expr: 'cos(2*pi*1e-4/x)', at: 0, k: 5 }
  await show('重合的十进取样', oscillation)
  const note = math.locator('.note')
  assert.match(await note.innerText(), /无法确认极限/)
  assert.match(await note.innerText(), /约为 -1/)
  assert.equal(await hole.count(), 0)
  const curve = math.locator('svg path').first()
  assert.equal(await curve.getAttribute('stroke-width'), '1.8')
  assert.equal(await curve.getAttribute('vector-effect'), 'non-scaling-stroke')
  assert(
    await math.locator('svg text').evaluateAll((labels) =>
      labels.every((label) => {
        const r = label.getBBox()
        return r.x >= 0 && r.x + r.width <= 620
      }),
    ),
  )
  const initialPath = await curve.getAttribute('d')
  await frame.getByRole('slider').last().press('ArrowRight')
  assert.notEqual(await curve.getAttribute('d'), initialPath)
  assert.equal(await hole.count(), 0)
  await button('追问').click()
  assert.match(await page.getByLabel('追问内容').inputValue(), /无法确认极限/)
  await button('关闭').click()
  await show('稳定空心点', { kind: 'limit', expr: 'sin(x)/x', at: 0, k: 5 }, { static: true })
  assert.equal(await hole.count(), 1)
  assert.match(await note.innerText(), /有限取样不能证明/)
  for (const [expr, warning] of [
    ['abs(x)*cos(500000*pi*x)', /差商/],
    ['1e12+x', /精度/],
  ]) {
    await show('可疑切线 ' + expr, { kind: 'derivative', expr, at: 0, h: 1 }, { static: true })
    assert.equal(await tangent.count(), 0)
    assert.equal(await math.locator('line[stroke="var(--amber)"]').count(), 1)
    assert.match(await note.innerText(), warning)
    assert.match(await math.locator('.results').innerText(), /无法确认/)
  }
  await show('水平切线', { kind: 'derivative', expr: 'x^2', at: 0, h: 0 }, { static: true })
  assert.equal(await tangent.count(), 1)
  assert.equal(await tangent.getAttribute('stroke-width'), '1.5')
  assert.match(await note.innerText(), /有限取样不能证明可导/)
  console.log('PASS oscillatory limit, marker, dynamic zoom, follow-up and derivative uncertainty')
  const viewport = page.viewportSize()
  await page.setViewportSize({ width: 375, height: 770 })
  await show('窄屏正弦演示', { kind: 'sine', a: 2, w: 1 })
  const wave = frame.locator('.wave svg path[stroke="var(--accent)"]')
  assert.equal(await wave.getAttribute('stroke-width'), '1.8')
  assert.equal(await wave.getAttribute('vector-effect'), 'non-scaling-stroke')
  await show('窄屏极限', oscillation)
  assert.equal(await curve.getAttribute('stroke-width'), '1.8')
  assert.equal(await hole.count(), 0)
  for (const [title, p] of examples) await show(title, p)
  await shot('narrow')
  await page.setViewportSize(viewport)
  console.log('PASS calculus, vectors, matrix, narrow layout, static, progress, question and PNG')
  const offline = await page.context().browser().newPage()
  const failures = []
  offline.setDefaultTimeout(5000)
  offline.on('pageerror', (e) => failures.push(e.message))
  await offline.route(/^https?:/, (r) => {
    failures.push(r.request().url())
    return r.abort()
  })
  try {
    const f = offline.frameLocator('iframe')
    for (const [name, url] of exports) {
      await offline.goto(url)
      await f.locator('#root > *').first().waitFor()
      const root = f.locator('#root')
      const before = await root.innerText()
      if (['stack', 'queue', 'linked'].includes(name)) {
        await f.getByLabel('元素值').fill('C')
        await f.getByLabel('元素值').press('Enter')
      } else if (['quick', 'tree', 'graph'].includes(name)) await f.getByLabel('下一步').click()
      else await f.getByRole('slider').last().press('ArrowLeft')
      assert.notEqual(await root.innerText(), before, name)
    }
    assert.deepEqual(failures, [])
    console.log('PASS', exports.length, 'offline HTML interactions without network access')
  } finally {
    await offline.close()
  }
}
