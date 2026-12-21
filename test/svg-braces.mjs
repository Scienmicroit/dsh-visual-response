import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'

// These labels and repetition counts aren't grouped with their paths in the DOM.
const nested = `<svg viewBox="0 0 1000 520">
<g stroke="currentColor" stroke-width="2" fill="none">
  <path id="group-outer" d="M204 46 C188 46 186 64 186 90 L186 190 C186 224 178 240 154 259 C178 278 186 294 186 328 L186 428 C186 454 188 472 204 472"/>
  <path id="group-inner" d="M452 158 C438 158 436 172 436 192 L436 264 C436 287 428 299 412 309 C428 319 436 331 436 354 L436 426 C436 446 438 460 452 460"/>
  <path id="group-last" d="M704 276 C690 276 688 290 688 308 L688 328 C688 345 680 352 666 358 C680 364 688 371 688 388 L688 408 C688 426 690 440 704 440"/>
</g>
<g font-size="21">
  <text id="group-parent" x="20" y="270" font-size="24">图书目录表</text>
  <text id="group-first" x="230" y="90">馆名</text><text x="230" y="132">年份</text>
  <text id="group-books" x="230" y="196">书目记录</text><text id="group-count" x="336" y="196">(1..n)</text>
  <text id="group-title" x="472" y="194">书名</text><text x="472" y="236">书号</text>
  <text id="group-authors" x="472" y="306">作者信息</text><text id="group-times" x="578" y="306">(0..m)</text>
  <text id="group-name" x="726" y="310">姓名</text><text id="group-org" x="726" y="352">单位</text>
  <text id="group-legend" x="850" y="196">阅读规则</text>
  <text id="group-footer" x="500" y="504" text-anchor="middle">自上而下阅读</text>
</g></svg>`

async function verify(graphic, groups, horizontal = false) {
  const values = await graphic.evaluate((svg, horizontal) => {
    const entries = [...svg.querySelectorAll('[id]')].map((node) => {
      const r = node.getBoundingClientRect()
      const start = horizontal ? r.left : r.top
      const end = horizontal ? r.right : r.bottom
      const mid = (start + end) / 2
      const p =
        node.localName === 'path' &&
        node.getPointAtLength(node.getTotalLength() / 2).matrixTransform(node.getScreenCTM())
      const tip = p ? (horizontal ? p.x : p.y) : mid
      return [node.id, { start, end, mid, tip, transform: node.getAttribute('transform') }]
    })
    return Object.fromEntries(entries)
  }, horizontal)
  for (const [brace, parent, first, last, count] of groups) {
    const b = values[brace]
    assert(
      Math.abs(b.tip - values[parent].mid) < 1,
      JSON.stringify({ brace, parent, b, label: values[parent] }),
    )
    assert(b.start < values[first].start && b.end > values[last].end)
    assert(Math.abs(values[first].start - b.start - (b.end - values[last].end)) < 1)
    if (count) assert(Math.abs(values[count].mid - values[parent].mid) < 0.5)
  }
  return values
}

const levels = [
  ['group-outer', 'group-parent', 'group-first', 'group-inner'],
  ['group-inner', 'group-books', 'group-title', 'group-last', 'group-count'],
  ['group-last', 'group-authors', 'group-name', 'group-org', 'group-times'],
]
const path =
  'M130 20 C122 20 120 24 120 34 L120 78 C120 92 116 96 108 100 C116 104 120 108 120 122 L120 166 C120 176 122 180 130 180'
const vertical = `<text id="p" x="96" y="75" text-anchor="end">All</text>
  <text id="a" x="148" y="55">A</text><text id="b" x="148" y="135">B</text>`
const one = [['brace', 'p', 'a', 'b']]

export async function svgBraces({ page, frame, show, records, naturalHeight, button }) {
  const graphic = frame.locator('main > svg')
  const display = async (title, content, type = 'svg') => {
    await show(records.push({ type, title, content }) - 1)
    await graphic.waitFor()
    await naturalHeight()
  }
  await display('多层分组', nested)
  const values = await verify(graphic, levels)
  for (const label of ['group-first', 'group-name', 'group-org', 'group-footer', 'group-legend'])
    assert.equal(values[label].transform, null)
  const size = page.viewportSize()
  try {
    await page.setViewportSize({ width: 380, height: 770 })
    await naturalHeight()
    await verify(graphic, levels)
  } finally {
    await page.setViewportSize(size)
  }
  await button('HTML').focus()
  const pending = page.waitForEvent('download')
  await button('HTML').click()
  const file = '.local/shots/braces.html'
  await (await pending).saveAs(file)
  const offline = await page.context().browser().newPage({ offline: true })
  try {
    await offline.goto(pathToFileURL(file).href)
    await verify(offline.frameLocator('iframe').locator('main > svg'), levels)
  } finally {
    await offline.close()
  }
  const diagram = (body) => `<svg viewBox="0 0 300 200" font-size="16">${body}</svg>`
  const curve = (attrs = '', d = path) =>
    `<path id="brace" fill="none" stroke="currentColor" d="${d}" ${attrs}/>`
  await display(
    '右侧分组',
    diagram(`<g transform="translate(300 0) scale(-1 1)">${curve()}${vertical}</g>`),
    'interactive',
  )
  await verify(graphic, one)
  for (const below of [false, true]) {
    const transform = below ? 'matrix(0 -1 1 0 0 200)' : 'matrix(0 1 1 0 0 0)'
    await display(
      below ? '下方分组' : '上方分组',
      diagram(
        curve(`transform="${transform}"`) +
          `
      <g text-anchor="middle"><text id="p" x="76" y="${below ? 125 : 87}">Pair</text>
      <text id="a" x="50" y="${below ? 51 : 159}">A</text><text id="b" x="145" y="${below ? 51 : 159}">B</text></g>`,
      ),
    )
    await verify(graphic, one, true)
  }
  await display(
    '文字花括号',
    diagram(
      `<text id="brace" x="108" y="137" font-size="110">{</text>${vertical.replaceAll('148', '170').replace('55', '67').replace('135', '119')}`,
    ),
  )
  await verify(graphic, one)
  for (const [title, body] of [
    ['已对齐', curve() + vertical.replace('75', '106').replace('55', '43').replace('135', '169')],
    ['连线', curve('data-arrow="end"') + vertical],
    ['普通弧线', curve('', 'M130 20 C100 40 100 80 108 100 C115 125 115 155 130 180') + vertical],
    ['多个父项', curve() + vertical + '<text x="80" y="140">C</text>'],
    [
      '框内文字',
      curve() + vertical + '<rect x="52" y="54" width="50" height="30" fill="none" stroke="red"/>',
    ],
    [
      '成对括号',
      curve() +
        vertical +
        curve('transform="translate(300 0) scale(-1 1)"').replace('id="brace"', 'id="right"'),
    ],
  ]) {
    await display(title, diagram(body))
    assert.equal(await graphic.locator('#p').getAttribute('transform'), null, title)
    assert.equal(await graphic.locator('#brace').getAttribute('transform'), null, title)
  }
  console.log(
    'PASS SVG grouping braces, nested extents, mirrored and horizontal paths, glyphs, export and exclusions',
  )
}
