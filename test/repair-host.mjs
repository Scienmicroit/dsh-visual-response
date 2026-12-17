// test/host.sh installs the packed plugin into a disposable web profile. The
// loopback provider deliberately miscounts one chart on the first attempt.
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { chromium } from 'playwright'

const origin = 'http://127.0.0.1:' + process.env.DSH_PORT
const url = readFileSync(process.env.DSH_LOG, 'utf8')
  .split(/\s+/)
  .find((s) => s.startsWith(origin))
assert(url && new URL(url).origin === origin)
const port = Number(process.env.PROVIDER_PORT)
assert.equal(process.env.DEEPSEEK_BASE_URL, 'http://127.0.0.1:' + port)

const prompt = '给我讲讲堆排序。'
const intro = '大顶堆把最大值放在堆顶。'
const middle = '观察这三个元素的大小。'
const ending = '交换后把堆的长度减一，再向下调整。'
const figure = (spec) => '```dsh-visual\n' + JSON.stringify(spec) + '\n```'
const heap = figure({
  type: 'svg',
  title: '大顶堆示意',
  content:
    '<svg viewBox="0 0 300 120"><path d="M82 84L150 30L218 84" stroke="#408070" fill="none"/>' +
    '<text x="146" y="22">9</text><text x="78" y="103">4</text><text x="214" y="103">6</text></svg>',
})
function answer(repaired) {
  const chart = figure({
    type: 'chart',
    title: '各位置的元素',
    static: true,
    content: {
      kind: 'bar',
      labels: ['堆顶', '左孩子', '右孩子'],
      series: [{ name: '元素值', data: repaired ? [9, 4, 6] : [9, 4] }],
    },
  })
  return [intro, heap, middle, chart, ending].join('\n\n')
}

function verifyCopy(text) {
  let previous = -1
  for (const part of [intro, '大顶堆示意', middle, '各位置的元素', ending]) {
    const at = text.indexOf(part)
    assert(at > previous, 'Missing or out of order: ' + part)
    assert.equal(text.lastIndexOf(part), at, 'Duplicate: ' + part)
    previous = at
  }
  assert.doesNotMatch(text, /dsh-vis|<svg|"content"|"series"|追问|PNG|HTML|复制|源码|全屏|重置/)
}

// A synthetic copy event can exercise the host document's selection handler
// without ever writing to the system clipboard.
async function copySelection(first, last) {
  return first.evaluate(
    (start, end) => {
      const selection = window.getSelection()
      selection.removeAllRanges()
      const range = document.createRange()
      range.setStart(start, 0)
      range.setEnd(end, end.childNodes.length)
      selection.addRange(range)
      try {
        const clipboardData = new DataTransfer()
        const event = new ClipboardEvent('copy', { bubbles: true, cancelable: true, clipboardData })
        start.dispatchEvent(event)
        return { handled: event.defaultPrevented, text: clipboardData.getData('text/plain') }
      } finally {
        selection.removeAllRanges()
      }
    },
    await last.elementHandle(),
  )
}

const requests = []
const server = createServer(async (req, res) => {
  const chunks = []
  for await (const chunk of req) chunks.push(chunk)
  const { model, messages = [] } = JSON.parse(Buffer.concat(chunks).toString() || '{}')
  // Ignore DSH's separate title generation. A second chat request must
  // contain the original user input, assistant text and the repair notice.
  const index = messages.findIndex(
    (m) =>
      m.role === 'user' &&
      (m.content === prompt ||
        (Array.isArray(m.content) && m.content.some((block) => block.text === prompt))),
  )
  let text = '堆排序讲解'
  if (index >= 0) {
    requests.push(messages.slice(index))
    text = requests.length > 2 ? '重复修复' : answer(requests.length === 2)
  }
  res.writeHead(200, { 'Content-Type': 'text/event-stream' })
  function event(type, data = {}) {
    res.write('event: ' + type + '\ndata: ' + JSON.stringify({ type, ...data }) + '\n\n')
  }
  event('message_start', {
    message: {
      id: 'msg_' + requests.length,
      type: 'message',
      role: 'assistant',
      model,
      content: [],
      usage: { input_tokens: 80, output_tokens: 0 },
    },
  })
  event('content_block_start', { index: 0, content_block: { type: 'text', text: '' } })
  event('content_block_delta', { index: 0, delta: { type: 'text_delta', text } })
  event('content_block_stop', { index: 0 })
  event('message_delta', { delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 160 } })
  event('message_stop')
  res.end()
})

const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  server.listen(port, '127.0.0.1')
  await once(server, 'listening')
  const page = await browser.newPage({
    viewport: { width: 1320, height: 1500 },
    reducedMotion: 'reduce',
  })
  page.setDefaultTimeout(12000)
  await page.addInitScript(() => {
    if (window !== window.top) return
    window.copyWrites = []
    Object.defineProperty(navigator.clipboard, 'writeText', {
      value: async (text) => {
        window.copyWrites.push(text)
      },
    })
  })
  await page.goto(url)
  await page
    .getByText('继续', { exact: true })
    .first()
    .click({ timeout: 2600 })
    .catch(() => {})
  const picker = page
    .locator('button[aria-haspopup=menu]:enabled')
    .filter({ hasText: /标准模式|可视化对话|可视化学习/ })
    .first()
  const box = page.locator('[data-composer-input]').first()
  await picker.waitFor()
  if ((await box.getAttribute('contenteditable')) === 'false') await box.click()
  await page.locator('[data-composer-input][contenteditable=true]').first().waitFor()
  await picker.click()
  await page.getByRole('menu').getByText('可视化学习', { exact: true }).click()
  await picker.filter({ hasText: '可视化学习' }).waitFor()
  await box.fill(prompt)
  await box.press('Enter')

  async function verifyAnswer() {
    // DSH can collapse the earlier step. Both figures and the prose must
    // coexist in the same answer even when that step is no longer visible.
    const node = page
      .locator('[data-chat-node-key]')
      .filter({ has: page.locator('.vr-heading').filter({ hasText: '各位置的元素' }) })
      .last()
    const first = node.getByText(intro, { exact: true }).first()
    const last = node.getByText(ending, { exact: true }).first()
    await first.waitFor()
    await last.waitFor()
    const cards = node.locator('.vr-card')
    await cards.nth(0).frameLocator('iframe').locator('svg text').first().waitFor()
    await cards.nth(1).frameLocator('iframe').locator('canvas').first().waitFor()
    assert.deepEqual(await node.locator('.vr-heading').allTextContents(), ['大顶堆示意', '各位置的元素'])
    assert.equal(await node.locator('.vr-invalid, .vr-alert').count(), 0)
    assert.equal(requests.length, 2, 'Expected one original response and one repair')

    assert.deepEqual(await copySelection(first, first), { handled: false, text: '' })
    const selected = await copySelection(first, last)
    assert.equal(selected.handled, true)
    verifyCopy(selected.text)

    // Drag the actual pointer over both opaque sandbox boundaries, then
    // dispatch only the clipboard event locally, without a system write.
    await first.evaluate((n) => n.scrollIntoView({ block: 'start', behavior: 'instant' }))
    await page.waitForTimeout(120)
    const position = (el, last) =>
      el.evaluate((node, end) => {
        const r = document.createRange()
        r.selectNodeContents(node)
        const rect = r.getBoundingClientRect()
        return [end ? rect.right - 1 : rect.left + 1, rect.top + rect.height / 2]
      }, last)
    const a = await position(first, false),
      b = await position(last, true)
    await page.mouse.move(...a)
    await page.mouse.down()
    await page.mouse.move(...b, { steps: 25 })
    await page.mouse.up()
    const dragged = await first.evaluate((node) => {
      const clipboardData = new DataTransfer()
      node.dispatchEvent(new ClipboardEvent('copy', { bubbles: true, cancelable: true, clipboardData }))
      document.getSelection().removeAllRanges()
      return clipboardData.getData('text/plain')
    })
    verifyCopy(dragged)
    assert.equal(await page.locator('html[data-vr-selecting]').count(), 0)
    console.log('PASS pointer drag over two sandboxed figures')

    // Click the original DSH controls, including the unchanged user bubble.
    const copy = 'button[aria-label="复制"]'
    await page
      .locator('[data-clock="start"] ' + copy)
      .first()
      .click()
    await page
      .locator('[data-turn-tail] > [data-clock="end"] ' + copy)
      .last()
      .click()
    await page.waitForFunction(() => window.copyWrites.length >= 2)
    const writes = await page.evaluate(() => window.copyWrites)
    assert.equal(writes.length, 2)
    assert.equal(writes[0], prompt)
    verifyCopy(writes[1])
  }
  await verifyAnswer()
  const retry = requests[1]
  const previous = retry.findIndex((m) => m.role === 'assistant' && JSON.stringify(m).includes(intro))
  assert(previous >= 0, 'Expected the initial answer in the repair context')
  assert.match(JSON.stringify(retry.slice(previous + 1)), /图形校验/)
  await page.reload()
  await verifyAnswer()
  console.log(
    'PASS DSH one repair, retained explanation, corrected chart, selection and message copy, replay',
  )
} finally {
  await browser.close()
  server.close()
}
