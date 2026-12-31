import assert from 'node:assert/strict'

export async function svgBounds({ page, records, show: showRecord }) {
  const frame = page.frameLocator('iframe')
  async function show(type, title, content) {
    if (type === 'interactive') return showRecord(records.push({ type, title, content }) - 1)
    await page.evaluate((raw) => window.stream(raw, false), JSON.stringify({ type, title, content }))
    await page.getByText(title, { exact: true }).first().waitFor()
    await page.locator('.vr-loading').waitFor({ state: 'hidden' })
    await frame.locator('main svg').first().waitFor()
  }
  const chart = frame.locator('main svg').first()
  for (const args of ['', 's, frame, t, dark']) {
    await show(
      'interactive',
      '完整匿名函数 ' + (args ? '带参数' : '闭包'),
      'function(' +
        args +
        '){return "<p>"+[frame,t,typeof s,typeof dark,typeof document].join(",")+"</p>"};',
    )
    await frame.getByText('0,0,object,boolean,undefined').waitFor()
  }
  await show(
    'svg',
    '标签碰撞',
    '<svg viewBox="0 0 300 100"><text x="15" y="32">Alpha</text><text x="16" y="33">Beta</text></svg>',
  )
  await page.getByText(/部分标注可能/).waitFor()
  await page.getByText('查看位置', { exact: true }).click()
  const details = await page.locator('.vr-locations').innerText()
  assert.match(details, /text #2 “Beta” \[\d+, \d+, \d+, \d+\].*text #1 “Alpha”/)
  await page.locator('.vr-alert button').first().click()
  const request = await page.locator('.vr-alert .vr-repair').innerText()
  assert.match(request, /VR-301[\s\S]*text #2 \[.*text #1 \[/)
  assert.doesNotMatch(request, /Beta|Alpha/)
  await page.getByText('查看位置', { exact: true }).click()
  await show(
    'svg',
    '穿过文字',
    '<svg viewBox="0 0 300 100"><line data-arrow="end" x1="20" y1="44" x2="280" y2="44" stroke="black"/><text x="100" y="50">文字不能被遮挡</text></svg>',
  )
  await chart.locator('text[transform]').waitFor()
  assert(
    await chart.evaluate((svg) => {
      const text = svg.querySelector('text').getBoundingClientRect()
      const y = svg.querySelector('line').getBoundingClientRect().top
      return text.bottom < y || text.top > y
    }),
  )
  assert.equal(await page.locator('.vr-alert').count(), 0)
  for (const type of ['svg', 'interactive']) {
    await show(
      type,
      type + ' 双向连线的箭头不被后画的面板遮挡',
      '<svg viewBox="0 0 240 140">' +
        '<g><path d="M10 42L180 42" data-arrow="end" stroke="red"/><text x="32" y="30">A</text></g>' +
        '<g><line x1="180" y1="70" x2="10" y2="70" data-arrow="end" stroke="gray"/></g>' +
        '<rect x="150" y="10" width="80" height="80" fill="white"/>' +
        '<line x1="10" y1="110" x2="230" y2="110" data-arrow="end" stroke="green"/>' +
        '<rect x="70" y="100" width="60" height="20" fill="white"/></svg>',
    )
    await chart.locator(':scope > rect + g > path').waitFor({ state: 'attached' })
    assert.equal(await chart.locator('g path').getAttribute('d'), 'M10 42L180 42')
    assert.equal(await chart.locator(':scope > line + rect').count(), 1)
  }
  await show(
    'interactive',
    '分栏中的方向标注',
    '<svg viewBox="0 0 250 200"><g transform="translate(20 10) scale(0.8)"><rect x="0" y="0" width="230" height="190" fill="white"/><line data-arrow="end" x1="100" y1="155" x2="100" y2="20" stroke="black"/><text x="100" y="94" font-size="14" text-anchor="middle">原方向</text><text x="112" y="99">v</text></g></svg>',
  )
  await chart.locator('text[transform]').first().waitFor()
  assert.match(await chart.locator('line').getAttribute('marker-end'), /^url\(#vr-arrow-/)
  assert(
    await chart.evaluate((svg) => {
      const text = svg.querySelector('text').getBoundingClientRect()
      return (
        text.right < svg.querySelector('line').getBoundingClientRect().left &&
        text.left > svg.querySelector('rect').getBoundingClientRect().left
      )
    }),
  )
  await show(
    'svg',
    '无可用空间的标注',
    '<svg viewBox="0 0 300 100"><rect x="48" y="30" width="204" height="30" fill="none" stroke="black"/><line data-arrow="end" x1="20" y1="44" x2="280" y2="44" stroke="black"/><text x="100" y="50">保留原标注</text></svg>',
  )
  await page.getByText(/部分标注可能/).waitFor()
  await page.getByText('查看位置', { exact: true }).click()
  await page
    .getByText(/连线穿过文字/)
    .first()
    .waitFor()
  await show(
    'svg',
    '单行文字微调',
    '<svg viewBox="0 0 160 80"><rect x="44" y="25" width="72" height="30" fill="none" stroke="black"/><text text-anchor="middle" font-size="15" x="80" y="45">五个中文字</text></svg>',
  )
  await chart.locator('text[textLength]').waitFor()
  assert.equal(await page.locator('.vr-alert').count(), 0)
  await show(
    'svg',
    '裁切区外的横竖标注',
    `<svg viewBox="-20 0 300 140" font-size="16">
    <defs><clipPath id="plot"><rect width="200" height="100"/></clipPath></defs>
    <g clip-path="url(#plot)"><text x="900" y="50">绘图区外隐藏的数据</text></g>
    <g transform="translate(262 40)"><text x="0" y="0">横向标题</text></g>
    <text x="110" y="120" writing-mode="vertical-rl">纵坐标</text>
  </svg>`,
  )
  const original = page.viewportSize()
  try {
    const bounds = await chart.getAttribute('viewBox')
    for (const size of [original, { width: 360, height: 640 }, original]) {
      await page.setViewportSize(size)
      assert.equal(await chart.getAttribute('viewBox'), bounds)
      assert.equal(await chart.locator('g[clip-path]').count(), 1)
      assert.equal(await chart.locator('g[transform]').getAttribute('transform'), 'translate(262 40)')
      const visible = await chart.evaluate((svg) => {
        const view = svg.viewBox.baseVal
        const r = svg.getBoundingClientRect()
        return (
          view.x <= -20 &&
          view.y <= 0 &&
          view.width > 300 &&
          view.width < 450 &&
          Math.abs(view.width / view.height - 300 / 140) < 0.0001 &&
          [...svg.querySelectorAll('text')].slice(1).every((el) => {
            const b = el.getBoundingClientRect()
            return b.left >= r.left && b.top >= r.top && b.right <= r.right && b.bottom <= r.bottom
          })
        )
      })
      assert(visible, 'Unclipped labels must fit in the original aspect ratio at ' + size.width)
    }
  } finally {
    await page.setViewportSize(original)
  }

  await show(
    'interactive',
    '同帧两张图独立取景',
    `<div>
    <svg viewBox="0 0 240 120"><g transform="rotate(-90 26 16)">
      <text x="26" y="16" font-size="16">流量</text>
    </g></svg>
    <svg viewBox="0 0 240 120">
      <path d="M0 40 H350" stroke="blue"/>
      <text x="222" y="44" opacity="0">隐藏标注</text>
      <text x="120" y="68" text-anchor="middle">中心</text>
    </svg>
  </div>`,
  )
  assert(await chart.evaluate((svg) => svg.viewBox.baseVal.y < 0))
  assert.equal(await frame.locator('main svg').nth(1).getAttribute('viewBox'), '0 0 240 120')

  await show(
    'svg',
    '静态图元原有边界保护',
    '<svg viewBox="0 0 200 100"><path d="M0 50 H230" stroke="blue"/></svg>',
  )
  assert(
    await chart.evaluate((svg) => {
      const b = svg.viewBox.baseVal
      return b.x <= 0.001 && b.x + b.width >= 230
    }),
  )
  console.log('PASS SVG transformed captions, clipping, responsive bounds and static geometry')
}
