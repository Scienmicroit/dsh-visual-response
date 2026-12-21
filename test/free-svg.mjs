import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'

// A custom marker and the shorthand arrows must coexist in one illustration.
const opticalLink = `<svg width="540" height="196">
  <defs>
    <linearGradient id="fiber"><stop offset="0" stop-color="#168aca"/><stop offset="1" stop-color="#5956cf"/></linearGradient>
    <marker id="handoff" viewBox="0 0 8 8" refX="8" refY="4" markerWidth="6" markerHeight="6" orient="auto">
      <path d="M0 0 L8 4 L0 8 Z" fill="#5956cf"/>
    </marker>
  </defs>
  <g font-size="16" text-anchor="middle" fill="#1c3750">
    <rect x="18" y="24" width="116" height="82" rx="12" fill="#d9eff9"/>
    <text id="sourceLabel" x="76" y="59">光源
发射端</text>
    <line id="inputBeam" x1="140" y1="65" x2="199" y2="65" stroke="#168aca" stroke-width="2" data-arrow="end"/>
    <rect id="medium" x="206" y="55" width="128" height="20" rx="10" fill="url(#fiber)"/>
    <text x="270" y="44">光纤</text>
    <path id="outputBeam" d="M340 65 H400" stroke="#5956cf" stroke-width="2" marker-end="url(#handoff)"/>
    <rect x="406" y="24" width="116" height="82" rx="12" fill="#e8e7ff"/>
    <text id="receiverLabel" x="464" y="59">探测器
接收端</text>
    <path id="clockSync" d="M76 158 H464" stroke="#297a75" stroke-width="2" data-arrow="both"/>
    <text x="270" y="146">双向校时</text>
  </g>
</svg>`

async function checkLink(frame) {
  const graphic = frame.locator('main > svg')
  await graphic.locator('#medium').waitFor()
  const result = await graphic.evaluate((svg) => {
    const box = svg.viewBox.baseVal
    const reference = (selector, name) => {
      const ref = svg.querySelector(selector).getAttribute(name)
      const id = ref?.match(/^url\(["']?#([^"')]+)["']?\)$/)?.[1]
      return id && svg.getElementById(id)?.localName
    }
    const lines = [...svg.querySelectorAll('#sourceLabel tspan, #receiverLabel tspan')]
    return {
      bounds: [box.x, box.y, box.width, box.height],
      text: lines.map((line) => line.textContent),
      y: lines.map((line) => line.getBoundingClientRect().y),
      marks: [
        reference('#inputBeam', 'marker-end'),
        reference('#clockSync', 'marker-start'),
        reference('#clockSync', 'marker-end'),
        reference('#outputBeam', 'marker-end'),
        reference('#medium', 'fill'),
      ],
    }
  })
  assert.deepEqual(result.bounds, [0, 0, 540, 196])
  assert.deepEqual(result.text, ['光源', '发射端', '探测器', '接收端'])
  assert(result.y[1] > result.y[0] && result.y[3] > result.y[2])
  assert.deepEqual(result.marks, ['marker', 'marker', 'marker', 'marker', 'linearGradient'])
  assert.equal(await graphic.locator('#inputBeam').getAttribute('marker-start'), null)
  assert.equal(await graphic.locator('#fiber stop').count(), 2)
  assert.equal(await graphic.locator('#handoff path').count(), 1)
  assert.equal(await frame.locator('#error').innerText(), '')
}

export async function freeSvg({ page, card, frame, stream, naturalHeight, button }) {
  const display = async (title, content) => {
    await stream(JSON.stringify({ type: 'svg', title, content }), false)
    await page.getByText(title, { exact: true }).waitFor()
    await page.locator('.vr-loading').waitFor({ state: 'hidden' })
    await frame.locator('main > svg').waitFor()
    await naturalHeight()
  }
  const guides = '<path d="M5 40H305 M5 80H305" stroke="gray" stroke-dasharray="3 3"/>'
  await display('实验读数变化曲线', '<svg viewBox="0 0 310 100">' + guides + '</svg>')
  await card.getByText(/可能缺少数据点/).waitFor()
  assert.equal(await frame.locator('main > svg path').count(), 1)
  await button('仅修复此图').click()
  await card.getByText(/请只重绘这张图卡/).waitFor()
  await page.evaluate(() => window.switchLocale('en'))
  await card.getByText(/Data points or curves may be missing/).waitFor()
  await page.evaluate(() => window.switchLocale('zh'))
  await display(
    '实验读数变化曲线（完整）',
    '<svg viewBox="0 0 310 100">' +
      guides +
      '<polyline points="5,90 120,40 300,18" fill="none" stroke="blue"/></svg>',
  )
  assert.equal(await card.locator('.vr-alert').count(), 0)
  console.log(
    'PASS incomplete plot warning, original paths, manual repair, language and complete series',
  )
  await display('光纤链路与校时信号', opticalLink)
  await checkLink(frame)
  const path = '.local/shots/free-svg'
  await page.mouse.move(1, 1)
  await card.screenshot({ path: path + '.png' })
  for (const format of ['PNG', 'HTML']) {
    await button(format).focus()
    const pending = page.waitForEvent('download')
    await button(format).click()
    await (await pending).saveAs(path + (format === 'PNG' ? '-export.png' : '.html'))
  }
  const bitmap = await readFile(path + '-export.png')
  assert.deepEqual([...bitmap.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10])
  assert(bitmap.length > 1000)
  const offline = await page.context().browser().newPage({ offline: true })
  try {
    await offline.goto(pathToFileURL(path + '.html').href)
    await checkLink(offline.frameLocator('iframe'))
  } finally {
    await offline.close()
  }

  // Expand only as needed. A nonzero origin and the original empty margins
  // must survive even when a label sticks out on the opposite side.
  await display(
    '声波传播距离',
    `<svg viewBox="-40 -20 360 140">
      <path d="M0 68 H300" stroke="#117d78" stroke-width="2"/>
      <text x="302" y="73" font-size="18">距离（米）</text>
    </svg>`,
  )
  const bounds = await frame.locator('main > svg').evaluate((svg) => {
    const box = svg.viewBox.baseVal
    const label = svg.querySelector('text').getBBox()
    return [box.x, box.y, box.x + box.width, box.y + box.height, label.x + label.width]
  })
  const [left, top, right, bottom, labelRight] = bounds
  assert(left <= -40 && top <= -20 && right >= 320 && bottom >= 120)
  assert(labelRight > 320 && right >= labelRight, 'caption must fit in the expanded viewBox')
  await card.screenshot({ path: path + '-bounds.png' })

  await display(
    '同一注释的横排与竖排',
    `<svg viewBox="0 0 448 218" font-size="16" text-anchor="middle" fill="#1c3750">
      <text id="single" x="224" y="28">连接已关闭，旧请求仍在网络中传输</text>
      <rect x="14" y="50" width="208" height="116" rx="10" fill="#d9eff9"/>
      <text id="horizontal" x="118" y="100">连接已关闭<br/>旧请求滞留</text>
      <rect x="240" y="50" width="86" height="116" rx="10" fill="#e8e7ff"/>
      <text id="rtl" writing-mode="vertical-rl" x="293" y="108">连接已关闭
旧请求滞留</text>
      <g writing-mode="vertical-lr">
        <rect x="346" y="50" width="86" height="116" rx="10" fill="#e8e7ff"/>
        <text id="ltr" x="379" y="108">连接已关闭&#10;旧请求滞留</text>
      </g>
      <text id="manual" y="195">
        <tspan x="118">从上到下</tspan>
        <tspan x="283">从右到左</tspan>
        <tspan x="389">从左到右</tspan>
      </text>
    </svg>`,
  )
  const graphic = frame.locator('main > svg')
  for (const [id, axis, sign] of [
    ['horizontal', 'y', 1],
    ['rtl', 'x', -1],
    ['ltr', 'x', 1],
  ]) {
    const parts = graphic.locator('#' + id + ' tspan')
    assert.deepEqual(await parts.allTextContents(), ['连接已关闭', '旧请求滞留'])
    const [first, second] = await parts.evaluateAll((nodes) =>
      nodes.map((n) => {
        const { x, y } = n.getStartPositionOfChar(0)
        return { x, y }
      }),
    )
    assert((second[axis] - first[axis]) * sign > 10, id + ' must advance along the block axis')
    const inline = axis === 'x' ? 'y' : 'x'
    assert(Math.abs(first[inline] - second[inline]) < 1, id + ' must return to the line start')
  }
  assert.equal(await graphic.locator('#single tspan').count(), 0)
  assert.deepEqual(
    await graphic.locator('#manual tspan').evaluateAll((nodes) => nodes.map((n) => n.getAttribute('x'))),
    ['118', '283', '389'],
  )
  await card.screenshot({ path: path + '-writing-modes.png' })
  console.log(
    'PASS SVG inferred dimensions, horizontal and vertical breaks, markers, gradient, bounds, PNG and offline HTML',
  )
}
