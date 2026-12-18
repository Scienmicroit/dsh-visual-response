// Build only the local lesson renderer in memory. The browser stays offline,
// uses the production CSP and an opaque sandbox exactly like a chat iframe.
import { build } from 'esbuild'
import { chromium } from 'playwright'
import { inlineSpec } from '../ui/inline.js'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import { resolve } from 'node:path'
const runtime = (
  await build({
    bundle: true,
    write: false,
    platform: 'browser',
    entryPoints: ['engine/frame.js'],
    alias: { renderer: resolve('engine/lesson.js') },
    loader: { '.css': 'text' },
  })
).outputFiles[0].text
const template = (await fs.readFile('engine/frame.html', 'utf8'))
  .replace('__LANG__', 'zh-CN')
  .replace('__CONTENT_LANG__', '')
const plan = {
  kind: 'plan',
  stages: [
    { name: '准备资料', tasks: ['列出本周重点', '核对考试范围'] },
    { name: '模拟练习', tasks: ['完成一套模拟题', '记录失分原因'] },
  ],
}
const choice = {
  kind: 'decision',
  criteria: ['速度', '舒适'],
  options: [
    { name: '高铁', scores: [9, 6] },
    { name: '大巴', scores: [6, 9] },
  ],
}
const budget = {
  kind: 'budget',
  income: 2400,
  items: [
    ['餐饮', 1200],
    ['日用品', 310.54],
    ['交通', 250],
    ['休闲', 200],
  ],
}
await fs.mkdir('.local/shots', { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const page = await browser.newPage({ offline: true, viewport: { width: 820, height: 960 } })
  const errs = []
  page.on('pageerror', (e) => errs.push(e.message))
  page.setDefaultTimeout(5000)
  const frame = page.frameLocator('iframe')
  async function open(content, initial, dark = false, fixed = false) {
    const spec = inlineSpec({ title: '示例', type: 'lesson', static: fixed, content })
    const doc = template.replace(/__TOKEN__|__DATA__|__RUNTIME__/g, (k) =>
      k === '__TOKEN__'
        ? 'testing'
        : k === '__RUNTIME__'
          ? runtime.replace(/<\/script/gi, '<\\/script')
          : JSON.stringify({ token: 'testing', spec, initial, dark }).replaceAll('<', '\\u003c'),
    )
    await page.goto('data:text/html,<!doctype html><body></body>')
    await page.evaluate((srcdoc) => {
      document.body.style = 'margin:0'
      const node = document.createElement('iframe')
      node.style = 'border:none;width:100%;height:900px;display:block'
      node.setAttribute('sandbox', 'allow-scripts')
      window.responses = {}
      node.onload = () => node.contentWindow.postMessage({ token: 'testing', event: 'inline' }, '*')
      window.onmessage = (e) => {
        if (e.source === node.contentWindow) window.responses[e.data.event] = e.data.data
      }
      node.srcdoc = srcdoc
      document.body.append(node)
    }, doc)
    await frame.locator('.everyday').waitFor()
    await page.waitForFunction(() => window.responses.size > 0)
    assert.equal(await frame.locator('#error').innerText(), '')
    assert(await frame.locator('#root').evaluate((e) => e.scrollWidth <= e.clientWidth + 1))
  }
  async function snapshot(kind) {
    await frame
      .locator('#root')
      .screenshot({ animations: 'disabled', path: '.local/shots/everyday-' + kind + '.png' })
    await page.evaluate(() =>
      document
        .querySelector('iframe')
        .contentWindow.postMessage({ token: 'testing', event: 'png' }, '*'),
    )
    await page.waitForFunction(() => window.responses.png || window.responses.exportError)
    const png = await page.evaluate(() => window.responses.png)
    assert(png?.startsWith('data:image/png;base64,'))
    await fs.writeFile(
      '.local/shots/everyday-' + kind + '-export.png',
      Buffer.from(png.split(',')[1], 'base64'),
    )
  }
  async function saved(key, v) {
    await page.waitForFunction(([k, v]) => window.responses.state?.state[k][0] === v, [key, v])
    return page.evaluate(() => window.responses.state)
  }
  await open(plan)
  await frame.getByRole('button', { name: '列出本周重点' }).click()
  assert.equal(
    await frame
      .locator('.ev-live')
      .innerText()
      .then((s) => s.includes('25%')),
    true,
  )
  await open(plan, await saved('done', true))
  assert.equal(await frame.locator('button.ev-task[aria-pressed=true]').count(), 1)
  await snapshot('plan')
  await open(choice)
  assert.match(await frame.locator('.ev-live').innerText(), /并列最高/)
  await frame.getByLabel('速度权重').press('End')
  await open(choice, await saved('weights', 100))
  assert.match(await frame.locator('.ev-live').innerText(), /当前最高 · 高铁/)
  await snapshot('decision')
  await frame.getByLabel('舒适权重').press('Home')
  await frame.getByLabel('速度权重').press('Home')
  assert.match(await frame.locator('.ev-live').innerText(), /正权重/)
  await open(budget)
  await frame.getByLabel('收入金额').fill('1800')
  await open(budget, await saved('amounts', 1800))
  assert.match(await frame.locator('.ev-live').innerText(), /超支\s*160.54/)
  await frame.getByLabel('餐饮金额').fill('400')
  assert.match(await frame.locator('.ev-live').innerText(), /结余\s*639.46/)
  await snapshot('budget')
  for (const [name] of budget.items) await frame.getByLabel(name + '金额').fill('0')
  assert.doesNotMatch(await frame.locator('.everyday').innerText(), /0\.0%|NaN|Infinity/)
  await frame.getByLabel('交通金额').fill('1')
  assert.match(await frame.locator('.everyday').innerText(), /100\.0%/)
  for (const content of [plan, choice, budget]) {
    await page.setViewportSize({ width: 310, height: 1000 })
    await open(content, undefined, true)
    await snapshot(content.kind + '-narrow')
    await open(content, undefined, false, true)
    assert.equal(await frame.locator('#root input,#root button').count(), 0)
  }
  await open({ kind: 'plan', stages: [{ name: '安全', tasks: ['<img src=x onerror="alert(1)">'] }] })
  assert.equal(await frame.locator('#root img').count(), 0)
  await open({
    kind: 'plan',
    stages: [
      {
        name: '长清单',
        tasks: Array.from(
          { length: 60 },
          (_, i) => '准备第 ' + (i + 1) + ' 项。这是一条容易在小屏幕上大幅换行的测试条目。'.repeat(3),
        ),
      },
    ],
  })
  const size = await frame.locator('#root').evaluate((root) => [root.clientWidth, root.scrollHeight])
  assert(size[1] > 4096)
  await page.evaluate(() =>
    document.querySelector('iframe').contentWindow.postMessage({ token: 'testing', event: 'png' }, '*'),
  )
  await page.waitForFunction(() => window.responses.png || window.responses.exportError)
  const pixelSize = await page.evaluate(async () => {
    const img = new Image()
    img.src = window.responses.png
    await img.decode()
    return [img.naturalWidth, img.naturalHeight]
  })
  assert.equal(pixelSize[1], 4096)
  assert(Math.abs(pixelSize[0] - (size[0] * 4096) / size[1]) < 1.01)
  assert.deepEqual(errs, [])
  console.log(
    'PASS daily components, local controls, state restore, static, HTML, dark, narrow, sandbox and PNG',
  )
} finally {
  await browser.close()
}
