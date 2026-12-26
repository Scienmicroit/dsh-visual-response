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

const partial = process.env.TEST_PARTIAL === '1'
const prompt = '给我讲讲堆排序。'
const intro = '大顶堆把最大值放在堆顶。'
const middle = '观察这三个元素的大小。'
const ending = '交换后把堆的长度减一，再向下调整。'
const initialEnding = '第一次回答的末段。'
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
  if (partial && repaired) return chart
  return [intro, heap, middle, chart, repaired || partial ? ending : initialEnding].join('\n\n')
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

// A provider can still repeat the key in ordinary Markdown. Exercise the
// real DSH renderer while the stream is open, after finishing and on replay.
const quizPrompt = '来个小测。'
const question = {
  question: '2 + 3 = ?',
  options: ['4', '5'],
  answer: 1,
  why: '相加得到五。',
  hint: '再加一次。',
}
const quiz = figure({ type: 'lesson', title: '加法小测', content: { kind: 'quiz', ...question } })
const set = figure({
  type: 'lesson',
  title: '联合练习',
  content: {
    kind: 'quizSet',
    questions: [question, { ...question, question: '2 + 2 = ?', answer: 0, why: '相加得到四。' }],
  },
})
const quizReply = [
  '请先作答。',
  quiz,
  '正确答案是 **5**。如果选 4，少加了一次。',
  '## 再试一次',
  quiz,
  '## 换一组',
  set,
  '### Answer key',
  '1. B\n2. A',
  '## 扩展',
  '还可以试试减法。',
].join('\n\n')
const hardPrompt = '再来一道难一点的。'
const requestedGrade = '我选择B选项，请你判定我的答案'
const hard = figure({
  type: 'lesson',
  title: '分步推导',
  content: {
    kind: 'quiz',
    grading: 'chat',
    question: '把 3 倍增两次再减 1，结果为？',
    options: ['10', '11', '12'],
  },
})
const submissions = []
const failedPrompt = '再举个堆排序的例子。'
const checkPrompt = '画出温度变化。'
const correction = '更正：温度最高值是 9 度。'
let checks = 0
let failures = 0
const finish = Promise.withResolvers()
const retryStream = Promise.withResolvers()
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
  const practice = messages.some(
    (m) =>
      m.role === 'user' &&
      (m.content === quizPrompt ||
        (Array.isArray(m.content) && m.content.some((b) => b.text === quizPrompt))),
  )
  const lastUser = messages.findLast((m) => m.role === 'user')?.content
  const input = Array.isArray(lastUser) ? lastUser.find((b) => b.type === 'text')?.text : lastUser
  if (input === checkPrompt || (checks && input?.includes('初始数据复算'))) {
    checks++
    text =
      checks === 1
        ? '温度最高值为 12 度。\n\n' +
          figure({
            type: 'chart',
            title: '温度记录',
            content: { kind: 'line', unit: '度', labels: ['上午', '下午'], series: [['温度', [3, 9]]] },
          })
        : correction
  } else if (input === '换一道同样的题。') text = hard
  else if (input === '先暂停做题。') text = '好的，稍后再做。'
  else if (input?.startsWith(requestedGrade + '\n> ')) {
    submissions.push(input)
    text = '已核对先前的题目。'
  } else if (
    messages.some((m) => m.role === 'user' && JSON.stringify(m.content).includes(failedPrompt))
  ) {
    failures++
    text = answer(false)
  } else if (input === requestedGrade) {
    submissions.push(input)
    text = '判定正确。3 × 2 × 2 − 1 = 11。'
  } else if (input === hardPrompt) text = hard + '\n\n偷偷提醒，算出来是十一。'
  else if (practice) text = quizReply
  else if (index >= 0) {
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
  // DSH splits reasoning and answer into two DOM nodes with the same key.
  // Cover both this case and plain assistant steps in the same session.
  const block = index >= 0 && !practice ? 1 : 0
  if (block) {
    event('content_block_start', { index: 0, content_block: { type: 'thinking', thinking: '' } })
    event('content_block_delta', { index: 0, delta: { type: 'thinking_delta', thinking: 'test' } })
    event('content_block_stop', { index: 0 })
  }
  event('content_block_start', { index: block, content_block: { type: 'text', text: '' } })
  event('content_block_delta', { index: block, delta: { type: 'text_delta', text } })
  if (index >= 0 && !practice && requests.length === 2) await retryStream.promise
  if (practice) await finish.promise
  event('content_block_stop', { index: block })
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

  const introVisible = page.locator('p:visible').filter({ hasText: intro })
  await page.getByText(ending, { exact: true }).waitFor()
  assert.equal(
    await introVisible.count(),
    1,
    'retry must not append another visible reply while streaming',
  )
  assert.equal(await page.locator('.vr-reply-switch').count(), 0)
  if (partial)
    await page
      .locator('[data-chat-group-part="response"][data-vr-folded]')
      .waitFor({ state: 'attached' })
  retryStream.resolve()
  const actions = page.locator('[data-turn-tail="1"] > [data-clock="end"]')
  const versions = actions.getByRole('group', { name: '切换回答版本' })
  const back = versions.getByRole('button', { name: '上一次回答' })
  const forward = versions.getByRole('button', { name: '下一次回答' })
  async function verifyAnswer() {
    await back.waitFor()
    assert.equal(await versions.innerText(), '2 / 2')
    assert(await forward.isDisabled())
    assert.equal(await versions.locator('button svg').count(), 2)
    assert.equal(await page.locator('[data-chat-group-part="reasoning"]').count(), 2)
    assert.equal(await page.locator('[data-chat-group-part="response"][data-vr-folded]').count(), 1)
    assert.equal(await page.locator('.vr-invalid:visible').count(), 0)
    await page.locator('.vr-heading:visible').nth(1).waitFor()
    assert.equal(await page.locator('.vr-heading:visible').count(), 2)
    assert.equal(await page.locator('p:visible').filter({ hasText: intro }).count(), 1)
    await back.click()
    await page.locator('.vr-invalid:visible').first().waitFor()
    assert.equal(await introVisible.count(), 1)
    assert.equal(await versions.innerText(), '1 / 2')
    assert(await back.isDisabled())
    assert.equal(await page.getByText(ending, { exact: true }).isVisible(), partial)
    await actions.getByRole('button', { name: '复制', exact: true }).click()
    await page.waitForFunction(() => window.copyWrites.length)
    const originalCopy = await page.evaluate(() => window.copyWrites.pop())
    assert(
      partial
        ? originalCopy.includes(ending)
        : originalCopy.includes(initialEnding) && !originalCopy.includes(ending),
    )
    assert.doesNotMatch(originalCopy, /dsh-vis|"series"|1 \/ 2/)
    await forward.click()
    assert.equal(await versions.innerText(), '2 / 2')
    assert.equal(await page.locator('.vr-invalid:visible').count(), 0)
    assert.equal(await introVisible.count(), 1)
    const node = page
      .locator('[data-chat-node-key]:visible')
      .filter({ has: page.locator('.vr-heading').filter({ hasText: '各位置的元素' }) })
      .last()
    const first = node.getByText(intro, { exact: true }).first()
    const last = node.getByText(ending, { exact: true }).first()
    await first.waitFor()
    await last.waitFor()
    const cards = node.locator('.vr-card')
    await cards.nth(0).frameLocator('iframe').locator('svg text').first().waitFor()
    await cards.nth(1).frameLocator('iframe').locator('#root svg').first().waitFor()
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
    assert(!writes[1].includes(initialEnding))
  }
  await verifyAnswer()
  // Exercise the real DSH sprite, not the component placeholders of the
  // stand-alone browser harness. A missing symbol also has an empty bbox.
  const toolbar = page.locator('.vr-card:visible .vr-actions').first()
  const download = toolbar.locator('[data-vr-menu="download"]')
  await download.hover()
  const arrow = download.locator('svg.vr-chevron')
  const more = toolbar.locator('[data-vr-menu="more"] svg')
  for (const icon of [arrow, more]) {
    assert((await icon.locator('use').count()) === 1)
    assert(await icon.evaluate((el) => el.getBBox().width > 0 && el.getBBox().height > 0))
  }
  async function checkArrow(open) {
    await toolbar.locator('[data-vr-menu="download"][aria-expanded="' + open + '"]').waitFor()
    const metrics = await arrow.evaluate(async (el) => {
      await Promise.allSettled(el.getAnimations().map((a) => a.finished))
      const label = el.parentElement.querySelector('span').getBoundingClientRect()
      const b = el.getBoundingClientRect()
      const matrix = new DOMMatrix(getComputedStyle(el).transform)
      return [b.top + b.height / 2 - label.top - label.height / 2, matrix.a]
    })
    assert(Math.abs(metrics[0]) < 0.6, 'download label and chevron should have the same centre')
    assert.equal(metrics[1], open ? -1 : 1)
  }
  await checkArrow(false)
  await download.click()
  await page.getByRole('button', { name: 'PNG', exact: true }).waitFor()
  await page.getByRole('button', { name: 'SVG', exact: true }).waitFor()
  await checkArrow(true)
  await page.keyboard.press('Escape')
  await checkArrow(false)
  console.log('PASS DSH native download and more symbols, vertical centre, open and Escape')
  const zoom = toolbar.locator('.vr-zoom')
  assert.equal(await zoom.count(), 0)
  await toolbar.getByRole('button', { name: '全屏', exact: true }).click()
  const slider = zoom.getByRole('slider', { name: '图形缩放' })
  await zoom.locator('input:enabled').waitFor()
  const initial = await slider.inputValue()
  await zoom.getByRole('button', { name: '放大', exact: true }).click()
  const fullFrame = page.frameLocator('.vr-card:modal iframe')
  const stage = fullFrame.locator('.stage.zoom-view')
  await stage.waitFor()
  await page.waitForFunction(
    (v) => Number(document.querySelector('.vr-zoom input').value) > v,
    Number(initial),
  )
  assert(await stage.evaluate((s) => s.scrollWidth > s.clientWidth || s.scrollHeight > s.clientHeight))
  await slider.press('End')
  assert.equal(await slider.inputValue(), '100')
  await zoom.getByRole('button', { name: '完整显示' }).click()
  await page.waitForFunction((v) => document.querySelector('.vr-zoom input').value === v, initial)
  assert(
    await stage.evaluate((s) => s.scrollWidth === s.clientWidth && s.scrollHeight === s.clientHeight),
  )
  await toolbar.getByRole('button', { name: '退出全屏' }).click()
  await zoom.waitFor({ state: 'detached' })
  console.log('PASS DSH fullscreen header zoom and fit, inline controls restored')
  const retry = requests[1]
  const previous = retry.findIndex((m) => m.role === 'assistant' && JSON.stringify(m).includes(intro))
  assert(previous >= 0, 'Expected the initial answer in the repair context')
  assert.match(JSON.stringify(retry.slice(previous + 1)), /图形校验.*仅返回该图/)
  await page.reload()
  await verifyAnswer()
  console.log(
    'PASS DSH one repair, retained explanation, corrected chart, selection and message copy, replay',
  )

  await box.fill(quizPrompt)
  await box.press('Enter')
  const spoiler = page.locator('p').filter({ hasText: '正确答案是 5。' })
  const key = page.getByRole('heading', { name: 'Answer key', includeHidden: true })
  const singles = page.frameLocator('iframe[title="加法小测"]')
  const single = singles.first()
  const sibling = singles.nth(1)
  const group = page.frameLocator('iframe[title="联合练习"]').last()
  const pick = (name) => single.getByRole('button', { name, exact: true }).click()
  async function checkHidden() {
    await spoiler.waitFor({ state: 'attached' })
    await key.waitFor({ state: 'attached' })
    assert.equal(await spoiler.isVisible(), false)
    assert.equal(await key.isVisible(), false)
    await page.getByText('还可以试试减法。', { exact: true }).waitFor()
  }
  await page.locator('[data-streaming] [data-vr-quiz]').first().waitFor()
  await checkHidden()
  finish.resolve()
  const copy = page.locator('[data-turn-tail] > [data-clock="end"] button[aria-label="复制"]')
  await copy.nth(1).waitFor()
  await page.reload()
  await single.getByText('给我提示').waitFor()
  await checkHidden()
  await pick('给我提示')
  assert.equal(await single.locator('.grade').count(), 0)
  await checkHidden()
  await copy.last().click()
  await page.waitForFunction(() => window.copyWrites.length)
  const selected = await copySelection(
    page.getByText('请先作答。', { exact: true }),
    page.getByText('还可以试试减法。', { exact: true }),
  )
  for (const text of [selected.text, await page.evaluate(() => window.copyWrites.at(-1))]) {
    assert.match(text, /请先作答。.*加法小测.*联合练习.*还可以试试减法。/s)
    assert.doesNotMatch(text, /正确答案是|如果选|相加得到|Answer key|1\. B/)
  }
  await pick('4')
  await single.getByText('相加得到五。').waitFor()
  await checkHidden()
  await pick('重新作答')
  await single.locator('.grade').waitFor({ state: 'detached' })
  await checkHidden()
  await pick('5')
  await single.locator('.grade.right').waitFor()
  await checkHidden()
  const wrong = sibling.getByRole('button', { name: '4', exact: true })
  await wrong.waitFor()
  assert.equal(await sibling.locator('.grade').count(), 0)
  await wrong.click()
  await sibling.locator('.grade.wrong').waitFor()
  await page.reload()
  await single.locator('.grade.right').waitFor()
  await sibling.locator('.grade.wrong').waitFor()
  await pick('再做一次')
  await single.locator('.grade').waitFor({ state: 'detached' })
  assert(await sibling.locator('.grade.wrong').isVisible())
  console.log('PASS DSH identical sibling quizzes keep independent answers across reload and reset')
  await checkHidden()
  await group.getByRole('radio').nth(1).check()
  await group.getByText('下一题', { exact: true }).click()
  await group.getByRole('radio').first().check()
  await checkHidden()
  await group.getByText('统一交卷', { exact: true }).click()
  await group.getByText('重新答题', { exact: true }).waitFor()
  await checkHidden()
  assert.equal(await spoiler.isVisible(), false)
  await group.getByText('重新答题', { exact: true }).click()
  await checkHidden()
  console.log('PASS DSH streaming, history, quiz and set disclosure, copy, hint, retry and reset')

  await box.fill(hardPrompt)
  await box.press('Enter')
  const complex = page.frameLocator('iframe[title="分步推导"]').last()
  const choose = complex.getByRole('button', { name: 'B. 11', exact: true })
  await choose.waitFor()
  const leak = page.locator('p').filter({ hasText: '偷偷提醒' })
  await leak.waitFor({ state: 'attached' })
  assert.equal(await leak.isVisible(), false)
  await copy.nth(2).waitFor()
  await copy.last().click()
  await page.waitForFunction(() => window.copyWrites.at(-1)?.includes('倍增'))
  assert.doesNotMatch(await page.evaluate(() => window.copyWrites.at(-1)), /偷偷提醒|正确选项/)
  await box.fill('未发送的草稿')
  await choose.evaluate((button) => button.click())
  assert.deepEqual(submissions, [])
  await choose.click()
  await complex.getByText(/已发送选项 B/).waitFor()
  await page.getByText('判定正确。3 × 2 × 2 − 1 = 11。', { exact: true }).waitFor()
  assert.equal(await box.innerText(), '未发送的草稿')
  assert.equal(await choose.isDisabled(), true)
  assert.equal(await complex.locator('.grade').count(), 0)
  await page.reload()
  await complex.getByText(/已发送选项 B/).waitFor()
  assert.equal(await choose.isDisabled(), true)
  assert.equal(await leak.isVisible(), false)
  assert.deepEqual(submissions, [requestedGrade])
  console.log('PASS DSH chat choice, exact message, next turn, draft, click guard and no replay')
  await box.fill(failedPrompt)
  await box.press('Enter')
  await copy.nth(4).waitFor()
  const failed = page.locator('[data-turn-tail="5"] .vr-reply-switch')
  const invalid = page.locator('[data-chat-turn="5"] .vr-invalid')
  await failed.waitFor()
  assert.equal(await invalid.count(), 2)
  assert.equal(await invalid.filter({ visible: true }).count(), 1)
  assert.equal(await failed.innerText(), '2 / 2')
  await failed.getByRole('button', { name: '上一次回答' }).press('Enter')
  assert.equal(await failed.innerText(), '1 / 2')
  assert(await invalid.first().isVisible())
  assert(!(await invalid.last().isVisible()))
  assert.equal(await versions.innerText(), '2 / 2')
  assert.equal(await page.locator('.vr-reply-switch').count(), 2)
  assert(
    await failed
      .getByRole('button', { name: '下一次回答' })
      .evaluate((el) => el === document.activeElement),
  )
  await page.keyboard.press('Enter')
  assert(await invalid.last().isVisible())
  assert.equal(failures, 2)
  console.log(
    'PASS DSH independent reply switches, failed retry, no third request, no pager on normal replies',
  )

  // The original is answered. An identical question on another turn must
  // start unattempted and remain bound to its own prompt after a detour.
  await box.fill('换一道同样的题。')
  await box.press('Enter')
  await page.locator('iframe[title="分步推导"]').nth(1).waitFor()
  await choose.waitFor()
  assert.equal(await choose.isEnabled(), true)
  await box.fill('先暂停做题。')
  await box.press('Enter')
  await page.getByText('好的，稍后再做。', { exact: true }).waitFor()
  await choose.click()
  await page.getByText('已核对先前的题目。', { exact: true }).waitFor()
  assert.equal(submissions.length, 2)
  assert.deepEqual(JSON.parse(submissions[1].slice(submissions[1].indexOf('{'))), {
    question: '把 3 倍增两次再减 1，结果为？',
    options: ['10', '11', '12'],
  })
  console.log('PASS DSH identical quizzes stay independent and earlier grading quotes its own prompt')
  await box.fill(checkPrompt)
  await box.press('Enter')
  const checked = page.locator('[data-turn-tail]').last()
  for (let i = 0; i < 2; i++) {
    if (i) await page.reload()
    await page.getByText(correction, {exact:true}).waitFor()
    const button = checked.locator('[data-clock="end"] button[aria-label="复制"]').last()
    await button.waitFor()
    await page.locator('.vr-heading:visible').filter({hasText:'温度记录'}).waitFor()
    assert.equal(await checked.locator('.vr-reply-switch').count(), 0)
    await page.evaluate(() => {
      window.copyWrites.length = 0
    })
    await button.click()
    await page.waitForFunction(() =>
      window.copyWrites.some((x) => x.includes('温度记录') && x.includes('更正')),
    )
    assert.equal(checks, 2)
  }
  console.log('PASS DSH local correction retains original chart, copy and replay')
  await box.click()
  await page.keyboard.press('ControlOrMeta+Alt+Comma')
  await page.getByRole('button', { name: '可视化偏好', exact: true }).click()
  const storage = page.locator('.vr-storage')
  await storage.getByRole('button', { name: '查看用量' }).click()
  const refresh = storage.getByRole('button', { name: '刷新用量' })
  await refresh.waitFor()
  const metrics = storage.locator('[role=status] dd')
  const values = await metrics.allTextContents()
  assert(parseInt(values[0]) >= 5, JSON.stringify(values))
  assert.equal(values[1], '0 条')
  assert(parseInt(values[2]) > 0)
  assert.match(values[3], /^约 /)
  assert.match(values[5], /^约 /)
  await refresh.click()
  await refresh.waitFor()
  assert.deepEqual(await metrics.allTextContents(), values)
  console.log('PASS DSH current chat counts and progress are stable on refresh', values)
} finally {
  retryStream.resolve()
  finish.resolve()
  await browser.close()
  server.close()
}
