import assert from 'node:assert/strict'

export const flow = {
  direction: 'TB',
  nodes: [
    { id: 'start', label: '新请求', shape: 'pill', color: 'teal' },
    { id: 'check', label: '命中缓存？', shape: 'diamond', color: 'amber' },
    { id: 'cache', label: '读取缓存', shape: 'data', color: 'blue' },
    { id: 'database', label: '查询数据库\n更新缓存', shape: 'database', color: 'purple' },
    { id: 'end', label: '返回', shape: 'circle', color: 'green' },
  ],
  edges: [
    ['start', 'check'],
    { from: 'check', to: 'cache', label: '是', color: 'teal' },
    { from: 'check', to: 'database', label: '否', color: 'amber' },
    ['cache', 'end'],
    ['database', 'end'],
  ],
}

export const feedback = {
  direction: 'LR',
  nodes: [
    { id: 'input', label: '信息输入\n请求校验', vertical: true, shape: 'box', color: 'blue' },
    { id: 'gate', label: '校验\n通过？', shape: 'diamond', color: 'amber' },
    { id: 'result', label: '返回结果', shape: 'pill', color: 'teal' },
    { id: 'bad' },
  ],
  edges: [
    ['input', 'gate'],
    ['gate', 'result', '通过'],
    { from: 'gate', to: 'input', label: '修改\n再试', color: 'purple', dashed: true },
    ['gate', 'bad'],
  ],
}

export async function drawing({ page, frame, stream, naturalHeight, card }) {
  async function checkDecision(axis) {
    const ports = await frame.locator('.drawing svg').evaluate((svg) => {
      const diamond = svg.querySelector('polygon.shape')
      const transform = diamond.getScreenCTM().inverse()
      return [...svg.querySelectorAll('.wire')].slice(1, 3).map((wire) => {
        const p = wire
          .getPointAtLength(0)
          .matrixTransform(wire.getScreenCTM())
          .matrixTransform(transform)
        return [p.x, p.y]
      })
    })
    assert.equal(ports.length, 2)
    assert.ok(ports[0][axis] * ports[1][axis] < 0)
    assert.ok(ports.every((p) => Math.abs(p[1 - axis]) < 0.01))
  }
  async function show(title, content) {
    await stream(JSON.stringify({ type: 'drawing', title, content }), false)
    await card.getByText(title, { exact: true }).waitFor()
    await page.locator('.vr-loading').waitFor({ state: 'hidden' })
    await frame.locator('.drawing svg').waitFor()
    await naturalHeight()
    assert.equal(await frame.locator('#error').innerText(), '')
    const failures = await frame.locator('.drawing svg').evaluate((image) => {
      const viewport = image.getBoundingClientRect()
      const labels = [...image.querySelectorAll('text')].map((t) => ({
        s: t.textContent,
        r: t.getBoundingClientRect(),
      }))
      const errors = []
      for (const { s, r } of labels) {
        if (
          r.width <= 0 ||
          r.height <= 0 ||
          r.top < viewport.top - 1 ||
          r.left < viewport.left - 1 ||
          r.bottom > viewport.bottom + 1 ||
          r.right > viewport.right + 1
        )
          errors.push('outside: ' + s)
        for (const other of labels) {
          const b = other.r
          if (
            r !== b &&
            Math.min(b.right, r.right) > Math.max(b.left, r.left) + 1 &&
            Math.min(b.bottom, r.bottom) > Math.max(b.top, r.top) + 1
          )
            errors.push(s + ' / ' + other.s)
        }
      }
      for (const node of image.querySelectorAll('.node')) {
        const outline = node.querySelector('.shape')
        const inverse = outline.getScreenCTM().inverse()
        for (const text of node.querySelectorAll('text')) {
          const r = text.getBoundingClientRect()
          for (const x of [r.left, r.right])
            for (const y of [r.top, r.bottom]) {
              if (!outline.isPointInFill(new DOMPoint(x, y).matrixTransform(inverse)))
                errors.push('clipped: ' + text.textContent)
            }
        }
      }
      if (/NaN|Infinity|undefined/.test(image.outerHTML)) errors.push('bad coordinate')
      return errors
    })
    assert.deepEqual(failures, [])
  }
  await show('并排因果链', {
    paths: [
      ['开窗', '空气流通', '温度变化'],
      ['关窗', '空气流动减弱'],
    ],
  })
  assert.equal(await frame.locator('.drawing .wire').count(), 3)
  await show('分组结构', {
    kind: 'group',
    root: {
      label: '学生成绩册',
      children: [
        '日期',
        {
          label: '学生记录',
          repeat: '1..n',
          children: [
            '学号',
            '姓名',
            { label: '所选课程', repeat: '0..m', children: ['课程号', '成绩'] },
          ],
        },
      ],
    },
  })
  assert.equal(await frame.locator('.drawing path').count(), 3)
  const offsets = await frame.locator('.drawing svg').evaluate((svg) =>
    [...svg.querySelectorAll('path')].map((p) => {
      const b = p.getBoundingClientRect()
      const parent = [...svg.querySelectorAll('g')]
        .map((g) => g.getBoundingClientRect())
        .filter((r) => r.right < b.left)
        .sort((a, c) => c.right - a.right || Math.abs(a.y - b.y) - Math.abs(c.y - b.y))
      return Math.min(
        ...parent
          .filter((r) => b.left - r.right < 26)
          .map((r) => Math.abs(r.y + r.height / 2 - b.y - b.height / 2)),
      )
    }),
  )
  assert.ok(offsets.every((n) => n < 1))
  await show('输入处理输出', {
    kind: 'ipo',
    input: ['数量', '单价'],
    process: '计算乘积',
    output: '合计',
  })
  assert.equal(await frame.locator('.node').count(), 3)
  await show('缓存访问流程', flow)
  await checkDecision(0)
  assert.equal(await frame.locator('.node').count(), 5)
  assert.equal(await frame.locator('.arrow').count(), 5)
  assert.equal(await frame.locator('.partial').count(), 0)
  assert.equal(
    await frame
      .locator('.shape')
      .evaluateAll((s) => new Set(s.map((n) => getComputedStyle(n).stroke)).size),
    5,
  )
  await card.screenshot({ path: '.local/shots/drawing.png' })
  const downloading = page.waitForEvent('download')
  await card.locator('[data-vr-menu=download]').click()
  await card.getByRole('button', { name: 'PNG', exact: true }).click()
  await (await downloading).saveAs('.local/shots/drawing-export.png')

  const viewport = page.viewportSize()
  const original = await page.evaluate(() => {
    const style = document.body.style.cssText
    document.body.style = 'background:#14171b;color:white;padding:4px'
    return style
  })
  await page.setViewportSize({ width: 390, height: 700 })
  await show('校验与反馈', feedback)
  await checkDecision(1)
  assert.equal(await card.getAttribute('data-dark'), 'true')
  assert.equal(await frame.locator('.node').count(), 3)
  assert.equal(await frame.locator('.wire').count(), 3)
  assert.match(await frame.locator('.partial').innerText(), /1 个无效节点和 1 条无效连线/)
  assert.deepEqual(await frame.locator('text[writing-mode="vertical-rl"]').allTextContents(), [
    '信息输入',
    '请求校验',
  ])
  await card.screenshot({ path: '.local/shots/drawing-feedback.png' })
  await show('换行与安全文本', {
    nodes: [
      { id: 'a', label: '<script>1</script> ' + '较长的内容'.repeat(7) },
      { id: 'b', label: '竖排标签'.repeat(5), vertical: true },
    ],
  })
  assert.equal(await frame.locator('.drawing script').count(), 0)
  assert((await frame.locator('.node').nth(1).locator('text').count()) > 1)
  await page.setViewportSize(viewport)
  await page.evaluate((style) => (document.body.style.cssText = style), original)
  console.log('PASS drawing layout, PNG, narrow dark, vertical labels and partial fallback')
}
