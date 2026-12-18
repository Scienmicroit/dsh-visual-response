import { preferenceMenu } from './preferences.mjs'
import { softwareExamples } from './software.mjs'
import http from 'node:http'
import fs from 'node:fs'
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const url = fs.readFileSync('.local/dsh.log', 'utf8').match(/http:\/\/127\.0\.0\.1:19415\S*/)[0]
const requests = []
const gradeRequests = []
const fence = String.fromCharCode(96).repeat(3)
const examples = [
  { type: 'lesson', title: '二叉树遍历', content: { kind: 'tree', nodes: ['A', 'B', 'C'] } },
  { type: 'lesson', title: '割线与切线', content: { kind: 'derivative', expr: 'x^2', at: 1, h: 1 } },
]
  .map((spec) => '\n\n' + fence + 'dsh-visual\n' + JSON.stringify(spec) + '\n' + fence)
  .join('')
function figure(spec) {
  return (
    '\n\n' + fence + 'dsh-visual\n' + JSON.stringify({ type: 'lesson', ...spec }) + '\n' + fence + '\n\n'
  )
}
const linked =
  figure({
    title: '计数信号量的变化',
    content: {
      kind: 'pv',
      initial: 1,
      ops: [
        ['A', 'P'],
        ['B', 'P'],
        ['A', 'V'],
      ],
    },
  }) +
  '**第 2 次操作 · B 申请资源后阻塞**，这时 S 为 −1。\n\n**第 3 次操作 · A 释放资源并唤醒 B**。' +
  figure({
    title: '插入排序中的相等元素',
    numbers: [8, 3, 8, 6],
    cues: [{ text: '把 8 向右移动一位', step: 3 }],
    content: { kind: 'insertion' },
  }) +
  '先将 3 放在 key 中，再**把 8 向右移动一位**。写回 3 后，下一轮遇到相等的两个 8，不必后移。'
const engineering = softwareExamples.map(([, title, content]) => figure({ title, content })).join('')
const server = http.createServer(async (req, res) => {
  let raw = ''
  for await (const part of req) raw += part
  const body = JSON.parse(raw || '{}')
  const tools = body.tools || []
  if (tools.length)
    requests.push({
      offered: tools.some((t) => t.name === 'visualize'),
      payload: JSON.stringify([body.system, body.messages]),
    })
  res.writeHead(200, { 'Content-Type': 'text/event-stream' })
  function event(type, data = {}) {
    res.write('event: ' + type + '\ndata: ' + JSON.stringify({ type, ...data }) + '\n\n')
  }
  event('message_start', {
    message: {
      id: 'msg_' + requests.length,
      type: 'message',
      role: 'assistant',
      model: body.model,
      content: [],
      usage: { input_tokens: 80, output_tokens: 0 },
    },
  })
  event('content_block_start', { index: 0, content_block: { type: 'text', text: '' } })
  event('content_block_delta', {
    index: 0,
    delta: {
      type: 'text_delta',
      text:
        '测试完成第' +
        requests.length +
        '次' +
        (tools.length && requests.length === 1
          ? examples
          : tools.length && requests.length === 4
            ? linked
            : tools.length && requests.length === 8
              ? engineering
              : ''),
    },
  })
  event('content_block_stop', { index: 0 })
  event('message_delta', { delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 15 } })
  event('message_stop')
  res.end()
})
server.listen(19416, '127.0.0.1')
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const page = await browser.newPage({ viewport: { width: 1320, height: 900 } })
page.setDefaultTimeout(6500)
// A locator in a frame can be stationary relative to the frame while the
// host chat is still following the streamed answer. Wait for both layouts.
async function settled(frame) {
  await frame.owner().evaluate(async (node) => {
    let last,
      stable = 0
    for (let i = 0; i < 90; i++) {
      await new Promise(requestAnimationFrame)
      const { top, height } = node.getBoundingClientRect()
      const next = top + ':' + height
      stable = next === last ? stable + 1 : 0
      if (stable >= 5) return
      last = next
    }
    throw Error('DSH card did not settle')
  })
}
const button = (name) => page.getByRole('button', { name, exact: true }).first()
const stage = async (n) =>
  await page.screenshot({ animations: 'disabled', path: '.local/shots/prefs-' + n + '.png' })
page.on('request', (req) => {
  if (req.url().includes('/learning')) gradeRequests.push(req.method())
})
page.on('pageerror', (e) => console.log('page error', e.message.slice(0, 160)))
page.on('console', (m) => {
  if (m.type() === 'error') console.log(m.text().slice(0, 240))
})
try {
  await page.goto(url)
  await page
    .getByText('继续', { exact: true })
    .first()
    .click({ timeout: 3000 })
    .catch(() => {})
  const box = page.locator('[data-composer-input]').first()
  if ((await box.getAttribute('contenteditable')) === 'false') await box.click()
  await page.locator('[data-composer-input][contenteditable=true]').first().waitFor()
  const { preferences, section, option, openPreferences, saveOption, checkOption, closePreferences } =
    preferenceMenu(page)
  const trigger = button('会话可视化偏好')
  const mode = async (label, global = false) => {
    await openPreferences()
    assert.equal(await section('自适应讲解').count(), 0)
    assert.equal(await section('本会话工具').count(), 0)
    if (global) {
      await option(preferences, '全局默认').click()
      await preferences.getByText('全局默认 · 配图偏好').waitFor()
      assert.equal(await section('推理强度').count(), 0)
    }
    await saveOption(preferences, label)
    if (!global && label === '简洁') {
      await openPreferences()
      await checkOption(preferences, label)
      await stage('mode')
      const anchor = await trigger.boundingBox()
      const menu = await preferences.boundingBox()
      assert(menu.y + menu.height <= anchor.y && Math.abs(menu.x - anchor.x) < 3)
      await box.click({ position: { x: 8, y: 8 } })
      await preferences.waitFor({ state: 'hidden' })
      assert.equal(await trigger.getAttribute('aria-expanded'), 'false')
      await openPreferences()
      await option(preferences, '全局默认').click()
      await option(preferences, '返回当前会话').click()
      await checkOption(preferences, label)
      await closePreferences()
    }
  }
  const send = async (n, expected, offered = true, prompt = '问题' + n) => {
    await box.fill(prompt)
    await box.press('Enter')
    await page
      .getByText('测试完成第' + n + '次', { exact: true })
      .first()
      .waitFor()
    const req = requests.at(-1)
    console.log(
      'request',
      n,
      req.offered,
      req.payload.match(/当前会话(?:选择|已关闭).{0,16}/g)?.slice(-3),
    )
    assert.equal(req.offered, offered)
    assert(req.payload.includes(expected), 'missing ' + expected)
    assert.doesNotMatch(req.payload, /本轮自适应讲解|当前为「可视化(学习|对话)」/)
  }
  // Keep both frames in view during DSH's automatic scroll to the latest answer.
  const viewport = page.viewportSize()
  await page.setViewportSize({ ...viewport, height: 1850 })
  await send(1, '对话内可视化', true, '讲讲二叉树遍历和导数的意义。')
  assert.match(requests[0].payload, /derivative/)
  assert.match(requests[0].payload, /二叉树/)
  const frames = page.frameLocator('.vr-card iframe')
  const tree = frames.nth(0),
    calculus = frames.nth(1)
  await calculus.getByLabel('增量 h').waitFor()
  await page.locator('.vr-loading').first().waitFor({ state: 'hidden' })
  await settled(tree)
  await tree.getByText('中序', { exact: true }).click()
  await tree.getByText('中序遍历', { exact: true }).waitFor()
  await tree.getByLabel('下一步').click()
  assert.equal(await tree.locator('.visit').textContent(), 'B')
  await calculus.getByLabel('增量 h').press('ArrowRight')
  assert.equal(await calculus.getByLabel('增量 h').inputValue(), '1.01')
  await stage('labs')
  await page.setViewportSize(viewport)
  console.log('PASS inline tree traversal, derivative and teaching guidance in DSH')
  await mode('简洁')
  await send(2, '当前会话选择「简洁」')
  await mode('关闭')
  await send(3, '当前会话已关闭', false)
  await mode('图文并茂')
  await page.setViewportSize({ ...viewport, height: 1660 })
  await send(4, '当前会话选择「图文并茂」')
  const pv = page.frameLocator('iframe[title="计数信号量的变化"]')
  const sort = page.frameLocator('iframe[title="插入排序中的相等元素"]')
  await sort.locator('.cell').first().waitFor()
  await page.locator('strong[data-vr-step]').first().waitFor()
  await button('第 2 次操作 · B 申请资源后阻塞').click()
  await pv.getByText(/B 阻塞/).waitFor()
  assert.equal(await pv.locator('#seek').inputValue(), '2')
  await settled(pv)
  await pv.getByText('预测下一步', { exact: true }).click()
  await pv.locator('.answers').waitFor()
  await settled(pv)
  await pv.locator('.answers').getByText('增加可用资源').click()
  await pv.getByText(/恰好等于 0/).waitFor()
  await button('第 3 次操作 · A 释放资源并唤醒 B').press('Enter')
  await pv.locator('.practice').waitFor({ state: 'hidden' })
  await pv.getByText(/唤醒队首 B/).waitFor()
  await button('把 8 向右移动一位').click()
  await sort.getByText(/向右复制/).waitFor()
  assert.deepEqual(await sort.locator('.cell b').allTextContents(), ['8', '8', '8', '6'])
  assert.equal(await pv.locator('#seek').inputValue(), '3')
  await settled(sort)
  await stage('linked')
  await sort.getByLabel('初始数组').fill('9, 7, 1')
  await sort.getByText('应用', { exact: true }).click()
  await sort.getByLabel('下一步').click()
  await sort.getByText('key = 7').waitFor()
  await button('把 8 向右移动一位').click()
  await button('返回我的进度').waitFor()
  await sort.getByText(/向右复制/).waitFor()
  assert.deepEqual(await sort.locator('.cell b').allTextContents(), ['8', '8', '8', '6'])
  await settled(sort)
  await stage('original')
  await button('返回我的进度').click()
  await sort.getByText('key = 7').waitFor()
  assert.deepEqual(await sort.locator('.cell b').allTextContents(), ['9', '7', '1'])
  assert.equal(await sort.locator('#seek').inputValue(), '1')
  console.log('PASS DSH prediction, temporary step preview and returning to the edited input')
  await page.setViewportSize(viewport)
  console.log('PASS DSH step links, keyboard controls, separate timelines and authored captions')
  await mode('跟随全局')
  console.log('PASS per-session preferences in actual provider payloads')
  await mode('关闭', true)
  await page.getByText('新会话', { exact: true }).first().click()
  await page.getByText('测试完成第4次', { exact: true }).first().waitFor({ state: 'hidden' })
  if ((await box.getAttribute('contenteditable')) === 'false') await box.click()
  await page.locator('[data-composer-input][contenteditable=true]').first().waitFor()
  await page.locator('.vr-mode').filter({ hasText: '关闭' }).first().waitFor()
  await send(5, '当前会话已关闭', false)
  await mode('简洁')
  await mode('图文并茂', true)
  assert.equal(await button('会话可视化偏好').innerText(), '简洁')
  await mode('关闭', true)
  await send(6, '当前会话选择「简洁」')
  await mode('跟随全局')
  await send(7, '当前会话已关闭', false)
  await mode('自动', true)
  console.log('PASS global off, override in a second session and return to inheritance')
  await send(8, '软件工程绘图', true, '请举个例子说明软件工程中的常用图形。')
  for (const [kind, title, content] of softwareExamples) {
    // Far-away slots deliberately have no renderer until the reader approaches.
    await page.locator('.vr-slot').getByText(title, { exact: true }).scrollIntoViewIfNeeded()
    const graph = page.frameLocator('iframe[title="' + title + '"]')
    await graph.locator(kind === 'ns' ? '.ns' : 'svg[data-diagram="' + content.kind + '"]').waitFor()
    assert.equal(await graph.locator('#error').innerText(), '')
    await settled(graph)
    await graph.owner().evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
    await settled(graph)
    if (kind === 'er') await stage('software')
  }
  assert.deepEqual(gradeRequests, [])
  console.log('PASS native software diagrams in standard DSH, no learning events or requests')
  assert.equal(await page.locator('.vr-desk, .vr-entry').count(), 0)
  assert.equal(await button('可视化回答').count(), 0)
} finally {
  await stage('last')
  console.log((await page.locator('body').innerText()).slice(-390))
  await browser.close()
  server.close()
}
