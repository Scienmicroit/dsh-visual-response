// Run only against the isolated DSH test profile. The local Messages provider
// has no upstream and never sees real keys, chats or workspace files.
import http from 'node:http'
import fs from 'node:fs'
import { chromium } from 'playwright'
import { tangent } from './examples.js'
import assert from 'node:assert/strict'
const url = fs.readFileSync('.local/dsh.log', 'utf8').match(/http:\/\/127\.0\.0\.1:19415\S*/)[0]
const streaming = !!process.env.TEST_STREAM
const gates = Array.from({ length: 3 }, () => Promise.withResolvers())
const inlineCurve = JSON.stringify({
  title: '参数曲线',
  type: 'function',
  controls: [{ key: 'a', label: '系数', min: -2, max: 2, value: 1, step: 0.1 }],
  content: { curves: [{ name: '曲线', expr: 'a*x*x' }], x: [-2, 2], y: [-8, 8] },
})
const svgText = JSON.stringify({
  title: '两个图元',
  type: 'svg',
  content:
    '<svg viewBox="0 0 640 100"><circle cx="60" cy="50" r="20" fill="#008a78"/><rect x="170" y="25" width="50" height="50" fill="#485eb7"/></svg>',
})
let previous,
  revising = false
let called = false,
  done = false
const server = http.createServer(async (req, res) => {
  let raw = ''
  for await (const part of req) raw += part
  if (!raw) {
    res.writeHead(404)
    res.end()
    return
  }
  const body = JSON.parse(raw)
  const tools = body.tools || []
  const has = tools.some((t) => t.name === 'visualize')
  const last = JSON.stringify(body.messages.at(-1))
  const id = last.match(/dsh-visual\\n([0-9a-f]{32})/)?.[1]
  console.log('Messages', req.url, 'tools', tools.length, 'visualize', has, 'result', !!id)
  if (last.includes('tool_result') && !id) console.log(last.slice(-420))
  const call = (!streaming || revising) && has && !id && !called
  if (call) called = true
  if (id) {
    done = true
    if (!previous) previous = id
  }
  const answer =
    id && process.env.TEST_FALLBACK
      ? '请拖动下方滑块查看切线的变化。'
      : id
        ? '在抛物线 y = x² 上，切线斜率等于切点横坐标的两倍。\n\n```dsh-visual\n' +
          id +
          '\n```\n\n当 x 从负变正时，切线会从向下倾斜变为向上倾斜。'
        : '切线的斜率'
  res.writeHead(200, { 'Content-Type': 'text/event-stream' })
  function event(type, data = {}) {
    res.write('event: ' + type + '\ndata: ' + JSON.stringify({ type, ...data }) + '\n\n')
  }
  event('message_start', {
    message: {
      id: 'msg_1',
      type: 'message',
      role: 'assistant',
      model: body.model,
      content: [],
      usage: { input_tokens: 80, output_tokens: 0 },
    },
  })
  event('content_block_start', {
    index: 0,
    content_block: call
      ? { type: 'tool_use', id: revising ? 'toolu_2' : 'toolu_1', name: 'visualize', input: {} }
      : { type: 'text', text: '' },
  })
  if (streaming && has && !revising) {
    const emit = (text) =>
      event('content_block_delta', { index: 0, delta: { type: 'text_delta', text } })
    const cut = svgText.indexOf('<rect')
    emit('先观察圆形与矩形。\n\n```dsh-visual\n' + svgText.slice(0, cut))
    await gates[0].promise
    emit(svgText.slice(cut, -3))
    await gates[1].promise
    emit(
      svgText.slice(-3) + '\n```\n\n下图可以拖动系数。\n\n```dsh-visual\n' + inlineCurve + '\n```\n\n',
    )
    await gates[2].promise
    emit('两张图已就绪。')
  } else
    event('content_block_delta', {
      index: 0,
      delta: call
        ? {
            type: 'input_json_delta',
            partial_json: JSON.stringify(
              streaming
                ? {
                    previousTitle: '参数曲线',
                    patch: JSON.stringify({ title: '扩大横轴', content: { x: [-4, 4] } }),
                  }
                : revising
                  ? {
                      previous,
                      patch: JSON.stringify({
                        title: '抛物线与切线 · 扩展区间',
                        sliders: { [tangent.controls[0].key]: { min: -2.2, max: 2.2 } },
                      }),
                    }
                  : tangent,
            ),
          }
        : { type: 'text_delta', text: answer },
    })
  event('content_block_stop', { index: 0 })
  event('message_delta', {
    delta: { stop_reason: call ? 'tool_use' : 'end_turn' },
    usage: { output_tokens: 120 },
  })
  event('message_stop')
  res.end()
})
server.listen(19416, '127.0.0.1')
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const page = await browser.newPage({ viewport: { width: 1340, height: 970 } })
page.setDefaultTimeout(8500)
await page.addInitScript(() => {
  if (window !== window.top) return
  Object.defineProperty(navigator.clipboard, 'writeText', {
    value: async (text) => {
      window.testCopy = text
    },
  })
})
async function copiedAnswer() {
  await page.evaluate(() => {
    window.testCopy = null
  })
  await page.locator('[data-turn-tail] > [data-clock="end"] button[aria-label="复制"]').last().click()
  await page.waitForFunction(() => typeof window.testCopy === 'string')
  const text = await page.evaluate(() => window.testCopy)
  assert.doesNotMatch(text, /dsh-vis|[a-f0-9]{32}|<svg|"content"|[.]log\(/)
  return text
}
page.on('pageerror', (e) => console.log('PAGE', e.message.slice(0, 300)))
page.on('console', (m) => {
  if (m.type() === 'error' || m.text().includes('visual-response')) console.log(m.text().slice(0, 250))
})
try {
  await page.goto(url)
  await page
    .getByText('继续', { exact: true })
    .first()
    .click({ timeout: 3200 })
    .catch(() => {})
  const box = page.locator('[data-composer-input]').first()
  if ((await box.getAttribute('contenteditable')) === 'false') await box.click()
  await page.locator('[data-composer-input][contenteditable=true]').first().waitFor()
  await box.fill('请用可拖动的图形讲解抛物线的切线斜率。')
  await box.press('Enter')
  if (streaming) {
    const svg = page.frameLocator('.vr-card iframe').first()
    await svg.locator('circle').waitFor()
    assert.equal(await svg.locator('rect').count(), 0)
    gates[0].resolve()
    await svg.locator('rect').waitFor()
    gates[1].resolve()
    const second = page.frameLocator('.vr-card iframe').nth(1)
    await second.getByRole('slider', { name: '系数' }).waitFor()
    gates[2].resolve()
    await page.getByText('两张图已就绪。', { exact: true }).first().waitFor()
    await second.getByRole('slider', { name: '系数' }).press('ArrowRight')
    assert.equal(await second.getByRole('slider', { name: '系数' }).inputValue(), '1.1')
    assert.equal(await page.locator('.vr-card').count(), 2)
    assert(!called)
    await page.reload()
    await svg.locator('rect').waitFor()
    await second.getByRole('slider', { name: '系数' }).waitFor()
    assert.equal(await second.getByRole('slider', { name: '系数' }).inputValue(), '1.1')
    const copied = await copiedAnswer()
    assert.match(copied, /两个图元[\s\S]*参数曲线[\s\S]*系数 = 1[.]1/)
    const ask = page.locator('.vr-card').nth(1).getByRole('button', { name: '追问' })
    await ask.click()
    await page.waitForFunction(() =>
      document.querySelector('[data-composer-input]').innerText.includes('1.1'),
    )
    await second.getByRole('slider', { name: '系数' }).press('ArrowRight')
    await ask.click()
    await page.waitForFunction(() =>
      document.querySelector('[data-composer-input]').innerText.includes('1.2'),
    )
    assert.doesNotMatch(await box.innerText(), /1\.1/)
    await second.getByRole('slider', { name: '系数' }).press('ArrowLeft')
    console.log('PASS DSH replaces only untouched same-card follow-ups')
    await box.fill('保留原草稿')
    await page.locator('.vr-card').nth(1).getByRole('button', { name: '追问' }).click()
    const append = page.getByRole('button', { name: '追加到草稿' })
    await append.waitFor()
    assert.equal((await box.innerText()).trim(), '保留原草稿')
    await append.click()
    await page.waitForFunction(() =>
      document.querySelector('[data-composer-input]').innerText.includes('1.1'),
    )
    assert.match(await box.innerText(), /保留原草稿/)
    console.log('PASS DSH append without submitting')
    revising = true
    await box.fill('把参数曲线的横轴扩大到正负四。')
    await box.press('Enter')
    await page.getByText('扩大横轴', { exact: true }).first().waitFor()
    const third = page.frameLocator('.vr-card iframe').nth(2)
    assert.equal(await third.getByRole('slider', { name: '系数' }).inputValue(), '1.1')
    assert(called && done)
    console.log('PASS inline patch and carry')
    console.log('PASS DSH previews before closing, two inline figures before end_turn, replay')
  } else {
    await page.locator('.vr-card iframe').first().waitFor()
    const frame = page.frameLocator('.vr-card iframe').first()
    await frame.locator('circle').waitFor()
    await page.waitForTimeout(550)
    assert.equal(await page.locator('.vr-card').count(), 1)
    await page.screenshot({
      path: process.env.TEST_FALLBACK ? '.local/fallback.png' : '.local/host.png',
    })
    assert(called && done)
    await frame.getByRole('slider').press('ArrowRight')
    await frame.getByText('斜率 = 2.2').waitFor()
    await page.getByRole('button', { name: '全屏', exact: true }).first().click()
    await page.waitForTimeout(430)
    await frame.getByText('斜率 = 2.2').waitFor()
    await page.keyboard.press('Escape')
    await page.waitForTimeout(400)
    await page.reload()
    await frame.locator('circle').waitFor()
    await frame.getByText('斜率 = 2.2').waitFor()
    if (!process.env.TEST_FALLBACK) {
      // Only move this test fixture in the throwaway host profile.
      assert(process.env.DSH_HOME?.startsWith(process.cwd() + '/.local/test-home.'))
      assert.match(previous, /^[0-9a-f]{32}$/)
      const path = process.env.DSH_HOME + '/dsh-visual-response/' + previous + '.json'
      fs.renameSync(path, path + '.held')
      try {
        await page.reload()
        await frame.locator('circle').waitFor()
        await page.getByText(/原记录缺失或损坏/).waitFor({ timeout: 5000 })
        await frame.getByText('斜率 = 2.2').waitFor()
        assert(!fs.existsSync(path))
      } finally {
        fs.renameSync(path + '.held', path)
      }
      console.log('PASS DSH tool metadata restores a missing figure and keeps progress')
    }
    const originalCopy = await copiedAnswer()
    assert.match(originalCopy, /抛物线与切线/)
    assert.match(originalCopy, /斜率 = 2[.]2/)
    if (!process.env.TEST_FALLBACK) {
      revising = true
      called = done = false
      await box.fill('把上一张图的切点范围扩展到正负 2.2，保留旧图。')
      await box.press('Enter')
      await page.getByText('抛物线与切线 · 扩展区间', { exact: true }).first().waitFor()
      await page.locator('.vr-card').nth(1).locator('iframe').waitFor()
      const next = page.frameLocator('.vr-card iframe').nth(1)
      await next.locator('circle').waitFor()
      assert.equal(await next.getByRole('slider').getAttribute('max'), '2.2')
      await next.getByText('斜率 = 2.2').waitFor()
      assert.equal(await frame.getByRole('slider').getAttribute('max'), '2')
      assert.match(await page.locator('.vr-card').nth(1).locator('.vr-history').textContent(), /v2/)
      assert(called && done)
      await page.getByRole('button', { name: '上一版本' }).click()
      await next.getByText('斜率 = 2.2').waitFor()
      assert.equal(await next.getByRole('slider').getAttribute('max'), '2')
      const old = await copiedAnswer()
      assert.doesNotMatch(old, /扩展区间/)
      assert.match(old, /抛物线与切线/)
      await page.getByRole('button', { name: '下一版本' }).click()
      await page.getByText('抛物线与切线 · 扩展区间', { exact: true }).first().waitFor()
      assert.equal(await next.getByRole('slider').getAttribute('max'), '2.2')
      assert.match(await copiedAnswer(), /抛物线与切线 · 扩展区间/)
      console.log('PASS patch, version history, active version copy and separate state')
    }
    console.log('PASS DSH tool call, inline answer, slider, fullscreen, replay')
    if (process.env.TEST_FALLBACK) {
      await box.click()
      await page.keyboard.press('ControlOrMeta+Alt+Comma')
      await page.getByRole('button', { name: '可视化偏好', exact: true }).click()
      const history = page.locator('.vr-storage-history')
      const scan = async (label) => {
        const response = page.waitForResponse(
          (r) => r.url().endsWith('/api/dsh-visual-response/storage') && r.request().method() === 'POST',
        )
        await history.getByRole('button', { name: label }).click()
        const rows = (await (await response).text())
          .trim()
          .split('\n')
          .map((line) => JSON.parse(line))
        const result = rows.at(-1)
        assert(
          result.done && result.total >= 5 && result.total === result.checked && !result.skipped,
          JSON.stringify(result),
        )
        assert(result.count >= 11 && result.bytes > 0)
        await history.getByRole('button', { name: '重新统计' }).waitFor()
        assert.match(
          await history.locator('strong').innerText(),
          new RegExp('^' + result.count + ' 张 · 约 '),
        )
        return result
      }
      const stats = await scan('统计全部会话')
      assert.deepEqual(await scan('重新统计'), stats)
      await page.locator('.vr-storage').screenshot({ path: '.local/shots/history.png' })
      console.log('PASS DSH multi-chat history, repeatable scan and byte totals', stats)
    }
  }
} finally {
  for (const gate of gates) gate.resolve()
  console.log((await page.locator('body').innerText()).slice(-570))
  await page.screenshot({ path: '.local/last.png' })
  await browser.close()
  server.close()
}
