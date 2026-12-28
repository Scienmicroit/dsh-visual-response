import assert from 'node:assert/strict'

export async function reading({ page, frame, stream, naturalHeight, records, show }) {
  const host = page.locator('main')
  const size = async (width) => {
    await host.evaluate((n, w) => {
      n.style.width = w ? w + 'px' : ''
    }, width)
    await page.waitForTimeout(120)
  }
  await size(691)
  const before = records.length
  records.push({
    type: 'interactive',
    title: '长段落测试',
    content:
      '<section style="display:grid;grid-template-columns:260px 260px;gap:12px"><div style="height:23px">标题很长时，本段说明应该自动折行且不遮挡后面的行。请同时保留每一个数字和原来的顺序。</div><div>这是第二列</div></section><div>底部标记</div>',
  })
  await show(before)
  const state = () =>
    frame.locator('section').evaluate((n) => {
      const a = n.firstElementChild,
        b = n.lastElementChild
      return [
        a.clientHeight >= a.scrollHeight - 1,
        a.offsetTop === b.offsetTop,
        n.getBoundingClientRect().bottom <= n.nextElementSibling.getBoundingClientRect().top + 1,
      ]
    })
  for (const w of [691, 263, 691]) {
    await size(w)
    await naturalHeight()
    assert.deepEqual(await state(), [true, w > 263, true])
  }
  await size(0)
  const svg = {
    type: 'svg',
    title: '加载失败仍可阅读',
    content:
      '<svg viewBox="0 0 200 90"><text x="20" y="40">可见文字</text><g opacity="0"><text x="20" y="70">隐藏文字</text></g></svg>',
  }
  await page.route('**/dsh-visual-response/svg', (route) => route.fulfill({ status: 503 }), { times: 1 })
  // A fresh reply has no previously fetched renderer.
  await page.evaluate((raw) => window.repeatQuiz(raw, 'reading-retry', 1), JSON.stringify(svg))
  const fallback = page.locator('.vr-fallback .vr-readable')
  await fallback.waitFor()
  assert.match(await fallback.innerText(), /可见文字/)
  assert.doesNotMatch(await fallback.innerText(), /隐藏文字|<svg/)
  await page.getByRole('button', { name: '重试' }).click()
  await frame.locator('svg text').first().waitFor()
  assert.equal(await fallback.count(), 0)
  await page.evaluate(() => {
    Object.defineProperty(navigator.clipboard, 'writeText', {
      configurable: true,
      value: async (t) => {
        window.copied = t
      },
    })
  })
  try {
    await page.getByRole('button', { name: '复制图表文字' }).click()
    const text = await page.evaluate(() => window.copied)
    assert.match(text, /可见文字/)
    assert.doesNotMatch(text, /隐藏文字|<svg/)
  } finally {
    await page.evaluate(() => {
      delete navigator.clipboard.writeText
    })
  }
  await stream(
    JSON.stringify({
      ...svg,
      title: '仅可信字段',
      description: '看右边的节点',
      content: '<script>secret</script>',
    }),
    false,
  )
  await page.locator('.vr-invalid').waitFor()
  assert.match(await fallback.innerText(), /看右边的节点/)
  assert.doesNotMatch(await fallback.innerText(), /secret|script/)
  console.log('PASS reversible reflow 691/263/691, readable fallback, retry, hidden SVG and card copy')
}

export async function proportions({ page, frame, stream, naturalHeight, records, show }) {
  const resize = async (w) => {
    await page.locator('main').evaluate((n, w) => {
      n.style.width = w ? w + 'px' : ''
    }, w)
    await page.waitForTimeout(90)
  }
  const widths = [691, 263, 691]
  const metric = (label, value, unit) => ({ kind: 'metric', label, value, unit })
  const items = [
    metric('整体通过率', '98.76', '%'),
    metric('总量', '−1,234,567.89', 'MB'),
    metric('余量', '88.23%'),
  ]
  await stream(JSON.stringify({ type: 'board', title: '完整数值', content: { items } }), false)
  await frame.locator('.metric').first().waitFor()
  for (const width of widths) {
    await resize(width)
    await naturalHeight()
    const values = await frame.locator('.metric-value').evaluateAll((nodes) =>
      nodes.map((n) => {
        const r = n.getBoundingClientRect(),
          cell = n.closest('.metric').getBoundingClientRect()
        const a = document.createRange()
        a.selectNodeContents(n)
        return [
          n.textContent,
          r.left >= cell.left &&
            r.right <= cell.right + 1 &&
            r.height < 1.8 * parseFloat(getComputedStyle(n).fontSize) &&
            [...a.getClientRects()].every((q) => q.right <= cell.right + 1 && q.bottom <= r.bottom + 1),
        ]
      }),
    )
    assert.deepEqual(
      values,
      items.map((n) => [n.value + (n.unit || ''), true]),
    )
  }
  const bar = (label, v) =>
    '<div style="display:flex;align-items:center;gap:8px"><span>' +
    label +
    '</span><div style="flex:1;height:10px;background:#eee"><div style="width:' +
    v +
    '%;height:100%;background:#098"></div></div><span>' +
    v +
    '%</span></div>'
  await show(
    records.push({
      type: 'interactive',
      title: '比较比例',
      content: '<section>' + bar('甲', 80) + bar('文字明显更长的乙方案', 60) + '</section>',
    }) - 1,
  )
  for (const width of widths) {
    await resize(width)
    await naturalHeight()
    const [a, b] = await frame
      .locator('section>div>div')
      .evaluateAll((nodes) =>
        nodes.map((t) => [t.clientWidth, t.firstElementChild.getBoundingClientRect().width]),
      )
    assert(a[0] > 0 && a[0] === b[0] && Math.abs(a[1] / b[1] - 4 / 3) < 0.002, JSON.stringify({ a, b }))
  }
  await stream(
    JSON.stringify({
      title: '正交单位向量',
      type: 'lesson',
      static: true,
      content: { kind: 'vector', u: [1, 0], v: [0, 1] },
    }),
    false,
  )
  await frame.locator('svg polygon').first().waitFor()
  for (const width of widths) {
    await resize(width)
    await naturalHeight()
    const lengths = await frame.locator('svg line[stroke-width="3"]').evaluateAll((lines) =>
      lines.map((line) => {
        const { width, height } = line.getBoundingClientRect()
        return Math.hypot(width, height)
      }),
    )
    assert(lengths.length >= 2 && Math.abs(lengths[0] - lengths[1]) < 0.1, JSON.stringify(lengths))
  }
  await resize(0)
  console.log('PASS numbers, units, 80:60 bar lengths and equal vector units at 691/263/691')
}
