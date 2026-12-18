import { englishCards } from './language.mjs'
import { inspectMath } from './inspect-math.mjs'
import { replay } from './replay.mjs'
import { fullscreenMotion } from './motion.mjs'
import { svgBounds } from './svg-bounds.mjs'
import { reading, proportions } from './reading.mjs'
import { schedule } from './schedule.mjs'
import { geographyTest } from './geography.mjs'
import { quizSet } from './quiz-set.mjs'
import { board } from './board.mjs'
import { table } from './table.mjs'
import { drawing } from './drawing.mjs'
import { wrapping } from './wrapping.mjs'
import { paletteTests } from './palette.mjs'
import { coaching } from './coaching.mjs'
import { textbook } from './textbook.mjs'
import { nsLayout } from './ns-layout.mjs'
import { figureWidths } from './figure-width.mjs'
import { freeSvg } from './free-svg.mjs'
import { software } from './software.mjs'
import { systemLessons } from './systems.mjs'
import { labs } from './labs.mjs'
import { mathDetail } from './math-detail.mjs'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import { build } from 'esbuild'
import { chromium } from 'playwright'
import { examples, sort, tangent } from './examples.js'
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const page = await browser.newPage({ viewport: { width: 850, height: 770 } })
const issues = [],
  external = []
page.on('pageerror', (e) => {
  issues.push(e.message)
  console.log('page', e.message.slice(0, 260))
})
page.on('console', (m) => {
  if (m.type() === 'error') console.log('console', m.text().slice(0, 200))
})
page.setDefaultTimeout(7000)
await fs.mkdir('.local/shots', { recursive: true })
const base = 'http://localhost:18088'
const bootstrap = (
  await build({
    stdin: {
      contents: `
import React from 'react'
import {createRoot} from 'react-dom/client'
const app=createRoot(document.querySelector('main'))
let active = 'zh', messages
const listeners = new Set()
window.switchLocale = lang => { active = lang; for (const notify of listeners) notify() }
window.__ModuleLoader__={load(o){o.factory(()=>React).apply({
  effect:fn=>fn(),
  locale:{
    getSnapshot:()=>({active}),
    register:(id,resources)=>{messages=resources;return ()=>{messages=undefined}},
    bind:()=>key=>(messages[active] ?? messages.en)[key],
    subscribe:fn=>{listeners.add(fn);return ()=>listeners.delete(fn)}
  },
  slots:{inject:(name,fn)=>fn(),register:(options,C)=>{
    if(options.key==='dsh-vis') window.shortFigure=code=>app.render(React.createElement(C,{code,streaming:false,...options.inject('alpha')}))
    if(options.key==='dsh-visual') {
      window.stream=(code,streaming,session='alpha')=>app.render(React.createElement(C,{code,streaming,...options.inject(session)}))
      window.show=id=>app.render(React.createElement(C,{key:id,code:id}))
      window.mixed=ids=>app.render(ids.flatMap((id,i)=>[React.createElement('p',{key:'t'+id},i?'调整切点并观察切线变化。':'先看曲线和切点的相对位置。'),React.createElement(C,{key:id,code:id})]))
    }
  }}
})}}`,
      resolveDir: process.cwd(),
    },
    bundle: true,
    write: false,
    define: { 'process.env.NODE_ENV': '"production"' },
  })
).outputFiles[0].text
const insertion = JSON.parse(await fs.readFile('test/insertion.json', 'utf8'))
// Unmodified model output declaring its own 'const s' in the player.
const playback = JSON.parse(await fs.readFile('test/insertion-steps.json', 'utf8'))
const variable = {
  type: 'interactive',
  title: '随内容增高与缩回',
  height: 800,
  controls: [{ key: 'long', label: '展开', min: 0, max: 1, step: 1, value: 0 }],
  content: `return '<div style="height:100dvh;font-size:18px"><div style="height:'+(s.long?1200:40)+'px">起点</div><button data-action="long" data-value="'+(1-s.long)+'">切换长度</button></div>'`,
}
const figure = {
  type: 'svg',
  title: '曲线与切线',
  content:
    '<svg viewBox="0 0 480 175"><path d="M30 35 Q210 260 410 25" fill="none" stroke="#08796d" stroke-width="3"/><path d="M90 145 H360" stroke="#dc8030" stroke-width="3"/><circle cx="220" cy="145" r="5" fill="currentColor"/><text x="220" y="120" fill="currentColor">切点</text></svg>',
}
const fixedChart = { ...examples.find((e) => e.type === 'chart'), static: true, title: '静态柱形图' }
const fixedCurve = {
  ...examples[1],
  controls: undefined,
  static: true,
  title: '静态函数图',
  content: JSON.stringify({ curves: [{ name: 'y = x²', expr: 'x*x' }] }),
}
const records = [
  ...examples,
  sort,
  insertion,
  variable,
  playback,
  figure,
  fixedChart,
  fixedCurve,
  {
    type: 'interactive',
    title: '隔离',
    content: `return '<p>'+[typeof fetch,typeof document,typeof window,typeof process].join(' ')+'</p><img src="https://example.invalid/test"><script>throw Error(1)</script>'`,
  },
  { type: 'interactive', title: '超时', content: 'while(true){}' },
]
await page.route('**/*', async (route) => {
  const url = new URL(route.request().url())
  if (url.origin !== base && url.protocol !== 'data:' && url.protocol !== 'blob:') {
    external.push(url.origin)
    return route.abort()
  }
  const name = url.pathname.split('/').pop()
  if (!name)
    return route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><meta charset="utf-8"><body style="padding:28px;font:15px system-ui"><main></main></body>',
    })
  if (name === 'learning') return route.fulfill({ status: 204 })
  if (name === 'record') {
    const id = url.searchParams.get('id')
    return route.fulfill({ json: { id, version: 1, spec: records[Number(id)] } })
  }
  return route.fulfill({ contentType: 'text/plain', body: await fs.readFile('dist/' + name + '.js') })
})
try {
  await replay({ browser, base, bootstrap })
  await page.goto(base)
  await page.addScriptTag({ content: bootstrap })
  await page.addScriptTag({ path: 'client.js' })
  await fullscreenMotion(page, figure)
  const card = page.locator('.vr-card')
  const frame = page.frameLocator('iframe')
  const show = async (i) => {
    await page.evaluate((id) => window.show(id), String(i).padStart(32, '0'))
    await page.getByText(records[i].title, { exact: true }).first().waitFor()
    await page.locator('.vr-loading').waitFor({ state: 'hidden' })
  }
  const button = (name) => page.getByRole('button', { name, exact: true })
  const checkHeader = async (interactive) => {
    const actions = card.locator('.vr-head .vr-actions')
    const labels = await actions
      .locator('button')
      .evaluateAll((buttons) => buttons.map((b) => b.getAttribute('aria-label') || b.textContent.trim()))
    assert.deepEqual(labels, [
      '追问',
      '复制图表文字',
      'PNG',
      'HTML',
      '查看源码',
      ...(interactive ? ['重置'] : []),
      '全屏',
    ])
    assert.equal(await card.locator('.vr-bottom, .vr-tag').count(), 0)
    const layout = await card.evaluate((node) => {
      const outer = node.getBoundingClientRect()
      const inside = [...node.querySelectorAll('.vr-heading, .vr-actions button')].every((item) => {
        const r = item.getBoundingClientRect()
        return (
          r.left >= outer.left &&
          r.right <= outer.right &&
          r.bottom <= node.querySelector('iframe').getBoundingClientRect().top
        )
      })
      const edge = getComputedStyle(node, '::after')
      return {
        inside,
        painted: edge.boxShadow.includes('inset'),
        passThrough: edge.pointerEvents === 'none',
      }
    })
    assert(layout.inside)
    assert(layout.painted && layout.passThrough)
    assert.doesNotMatch(await card.innerText(), /DSH Visual Response/)
  }
  const naturalHeight = async () => {
    // A viewport or content change can send a width message and then a
    // second height message after reflow. Do not sample the previous frame.
    await frame.locator('#root').evaluate(async (root, maxWidth) => {
      const footer = document.querySelector('body > .panel > footer')
      for (let i = 0; i < 30; i++) {
        await new Promise(requestAnimationFrame)
        if (innerWidth <= maxWidth && innerHeight === root.scrollHeight + footer.offsetHeight) return
      }
    }, page.viewportSize().width)
    await checkFit()
    const result = await frame.locator('#root').evaluate((root) => {
      const footer = document.querySelector('body > .panel > footer')
      return {
        height: innerHeight,
        content: root.scrollHeight + footer.offsetHeight,

        scale: root.getBoundingClientRect().width / root.offsetWidth,
        controlsScale: footer.getBoundingClientRect().width / footer.offsetWidth,
      }
    })
    assert.equal(result.scale, 1)
    assert.equal(result.controlsScale, 1)
    assert.equal(result.height, result.content)
    return result.height
  }
  const checkFit = async (target = frame) => {
    const failures = await target.locator('body').evaluate(async (body) => {
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      const problems = []
      const footer = document.querySelector('body > .panel > footer').getBoundingClientRect()
      for (const el of [
        document.documentElement,
        body,
        ...body.querySelectorAll('.stage,main,.panel'),
      ]) {
        if (
          el.scrollHeight > el.clientHeight + 1 &&
          ['auto', 'scroll'].includes(getComputedStyle(el).overflowY)
        )
          problems.push('scrolling ' + el.tagName)
      }
      if (document.documentElement.scrollHeight > innerHeight + 1) problems.push('scrolling page')
      for (const el of body.querySelectorAll(
        'main,main div,main svg,main button,footer,label,input,select,footer button',
      )) {
        const r = el.getBoundingClientRect()
        if (!r.width || !r.height) continue
        const bottom = el.closest('main') ? footer.top : innerHeight
        if (r.top < -1 || r.bottom > bottom + 1 || r.left < -1 || r.right > innerWidth + 1)
          problems.push([el.tagName, r.x, r.y, r.right, r.bottom, bottom])
      }
      return problems
    })
    assert.deepEqual(failures, [])
  }
  for (const [i, spec] of records.entries()) {
    console.log('Testing', i, spec.title)
    await show(i)
    if (i === records.length - 1) {
      assert.match(await page.locator('.vr-alert').innerText(), /超时|运行失败/)
      assert.match(await page.locator('.vr-readable').innerText(), /超时/)
      assert.equal(await page.locator('.vr-body').isVisible(), false)
      continue
    }
    if (await page.locator('.vr-alert').count()) {
      issues.push(await page.locator('.vr-alert').innerText())
      console.log(issues.at(-1))
      continue
    }
    if (i === records.length - 2) {
      assert.match(await frame.locator('#root').innerText(), /undefined undefined undefined undefined/)
      assert.equal(await frame.locator('#root img,#root script').count(), 0)
      continue
    }
    await page.waitForTimeout(120)
    await checkFit()
    await card.screenshot({ path: '.local/shots/' + i + '.png' })
    if (spec === playback) {
      const sequence = [
        '5241',
        '5_41',
        '5_41',
        '_541',
        '2541',
        '25_1',
        '25_1',
        '2_51',
        '2_51',
        '2451',
        '245_',
        '245_',
        '24_5',
        '24_5',
        '2_45',
        '2_45',
        '_245',
        '1245',
      ]
      await page.setViewportSize({ width: 1280, height: 820 })
      await page.locator('main').evaluate((el) => {
        el.style.maxWidth = '824px'
      })
      const cells = frame
        .locator('svg text:is([y="200"],[y="202"],[y="215"],[y="210"],[y="213"])')
        .filter({ hasText: /^(空位|[1245]|—)$/ })
      for (const [step, state] of sequence.entries()) {
        if (step) await frame.getByRole('button', { name: '下一步' }).click()
        const key = !step ? '—' : step <= 4 ? '2' : step <= 9 ? '4' : '1'
        const expected = [key, ...state.split('').map((v) => (v === '_' ? '空位' : v))]
        await frame
          .locator('#counter')
          .getByText(step + 1 + ' / 18', { exact: true })
          .waitFor()
        await naturalHeight()
        assert.deepEqual(await cells.allTextContents(), expected)
        if ([0, 3, 17].includes(step))
          await card.screenshot({ path: '.local/shots/playback-' + step + '.png' })
      }
      await frame.getByRole('button', { name: '上一步' }).click()
      await frame.getByText('17 / 18', { exact: true }).waitFor()
      await frame.getByLabel('播放进度').press('Home')
      await frame.getByText('1 / 18', { exact: true }).waitFor()
      const download = page.waitForEvent('download')
      await button('HTML').click()
      await (await download).saveAs('.local/shots/playback.html')
      await page.setViewportSize({ width: 850, height: 770 })
      await page.locator('main').evaluate((el) => {
        el.style.maxWidth = ''
      })
      continue
    }
    if (spec === variable) {
      const compact = await naturalHeight()
      assert(compact < 200)
      const change = frame.getByRole('button', { name: '切换长度' })
      await change.click()
      const expanded = await naturalHeight()
      assert.equal(expanded - compact, 1160)
      assert(expanded > page.viewportSize().height)
      await change.click()
      assert.equal(await naturalHeight(), compact)
      await button('全屏').click()
      await button('退出全屏').waitFor()
      // A frame locator can report a stable button while its parent is
      // still translating. Click only after the shell is at the target.
      await card.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)))
      await change.click()
      assert.equal(await frame.getByRole('slider').inputValue(), '1')
      await button('退出全屏').click()
      await button('全屏').waitFor()
      assert.equal(await naturalHeight(), expanded)
      await change.click()
      assert.equal(await naturalHeight(), compact)
    }
    if (spec === insertion) {
      await checkHeader(true)
      await page.setViewportSize({ width: 1280, height: 820 })
      await page.locator('main').evaluate((el) => {
        el.style.maxWidth = '824px'
      })
      const slider = frame.getByRole('slider')
      for (let step = 0; step <= 11; step++) {
        if (step) await frame.getByRole('button', { name: /下一步/ }).click()
        await frame.getByText('步骤 ' + step + ' / 11', { exact: true }).waitFor()
        assert.equal(await slider.inputValue(), String(step))
        const actual = await naturalHeight()
        assert(actual > 500)
        if (step === 2) {
          console.log(
            'Insertion step 2 / iframe height',
            actual,
            'card height',
            (await card.boundingBox()).height,
          )
          await page.setViewportSize({ width: 1280, height: 420 })
          assert.equal(await naturalHeight(), actual)
          await page.setViewportSize({ width: 1280, height: 820 })
        }
        if (step === 0 || step === 2)
          await card.screenshot({ path: '.local/shots/insertion-' + step + '.png' })
      }
      const download = page.waitForEvent('download')
      await button('HTML').click()
      const path = process.cwd() + '/.local/shots/insertion.html'
      await (await download).saveAs(path)
      const offline = await browser.newPage({ offline: true, viewport: { width: 1024, height: 440 } })
      await offline.goto('file://' + path)
      const replay = offline.frameLocator('iframe')
      await replay.getByText('步骤 11 / 11').waitFor()
      await replay.getByRole('button', { name: /上一步/ }).click()
      await replay.getByText('步骤 10 / 11').waitFor()
      await checkFit(replay)
      await offline.close()
      await slider.press('ArrowLeft')
      await frame.getByText('步骤 10 / 11').waitFor()
      await button('全屏').click()
      await page.waitForTimeout(460)
      await checkFit()
      await button('退出全屏').click()
      await page.waitForTimeout(380)
      await naturalHeight()
      assert.equal(await slider.inputValue(), '10')
      for (const [width, height] of [
        [720, 600],
        [390, 740],
        [1280, 1024],
      ]) {
        await page.setViewportSize({ width, height })
        await page.waitForTimeout(100)
        await naturalHeight()
        await checkHeader(true)
        await card.screenshot({ path: '.local/shots/insertion-' + width + '.png' })
      }
      await page.setViewportSize({ width: 850, height: 770 })
      await page.locator('main').evaluate((el) => {
        el.style.maxWidth = ''
      })
    }
    if (i === 0) {
      const slider = frame.getByRole('slider')
      await slider.press('ArrowRight')
      await frame.getByText('斜率 = 2.2').waitFor()
      await button('全屏').click()
      await page.waitForTimeout(460)
      assert(await card.evaluate((e) => e.matches(':modal')))
      await frame.getByText('斜率 = 2.2').waitFor()
      await frame.locator('body').press('Escape')
      await page.waitForTimeout(380)
      assert(!(await card.evaluate((e) => e.matches(':modal'))))
      await button('查看源码').click()
      assert((await page.locator('.vr-source').innerText()).includes('viewBox'))
      await button('重置').click()
      await frame.getByText('斜率 = 2.0').waitFor()
      const pending = page.waitForEvent('download')
      await button('HTML').click()
      const path = process.cwd() + '/.local/shots/visual.html'
      await (await pending).saveAs(path)
      const offline = await browser.newPage({ offline: true })
      offline.on('pageerror', (e) => console.log('offline', e.message.slice(0, 200)))
      await offline.goto('file://' + path)
      await offline.frameLocator('iframe').locator('circle').waitFor({ timeout: 5000 })
      await offline.close()
    }
    if (spec === figure) {
      // DSH updates the root inset when its native window enters or exits fullscreen.
      const initial = page.viewportSize()
      await page.setViewportSize({ width: 1280, height: 820 })
      const setInset = (value) =>
        page.evaluate(
          (v) => document.documentElement.style.setProperty('--dsh-frame-overlay-top', v),
          value,
        )
      await setInset('calc(48px + 20px)')
      await button('全屏').click()
      await button('退出全屏').waitFor()
      await card.evaluate((el) => Promise.all(el.getAnimations().map((animation) => animation.finished)))
      for (const [value, top] of [
        ['68px', 68],
        ['20px', 20],
        ['', 16],
      ]) {
        await setInset(value)
        assert.deepEqual(await card.boundingBox(), {
          x: 16,
          y: top,
          width: 1248,
          height: 820 - top - 16,
        })
        assert.equal(await card.evaluate((el) => getComputedStyle(el).webkitAppRegion), 'no-drag')
        await checkFit()
      }
      await setInset('68px')
      for (const action of await card.locator('.vr-actions button').all()) {
        assert((await action.boundingBox()).y >= 68)
        await action.click({ trial: true })
      }
      await button('查看源码').click()
      await card.locator('.vr-source').waitFor()
      await button('退出全屏').click()
      await button('全屏').waitFor()
      await button('查看源码').click()
      await setInset('')
      await page.setViewportSize(initial)
      await naturalHeight()
      console.log('PASS fullscreen controls clear DSH window chrome and restore inline layout')
    }
    if (spec.numbers) {
      await frame.getByLabel('初始数组').fill('9,3,6,1')
      await frame.getByText('应用').click()
      await frame.getByText('选取基准值 1').waitFor()
      await frame.getByLabel('播放进度').press('End')
      await frame.getByText('排序完成').waitFor()
      assert.deepEqual((await frame.locator('svg text').allTextContents()).slice(0, -1), [
        '1',
        '3',
        '6',
        '9',
      ])
      const saved = page.waitForEvent('download')
      await button('HTML').click()
      await (await saved).saveAs('.local/shots/sort.html')
    } else if (spec.frames) {
      await frame.getByRole('button', { name: '下一步' }).click()
      await frame.getByText('Step 1').waitFor()
      await frame.getByRole('button', { name: '播放' }).click()
      await frame.getByText('Step 4').waitFor()
      await frame.locator('span[data-action]').click()
      await frame
        .locator('span[data-action]')
        .getByText('2', { exact: true })
        .or(frame.locator('span[data-action]').filter({ hasText: '2' }))
        .first()
        .waitFor()
      const restore = frame.getByRole('button', { name: '复原' })
      assert.equal(await restore.getAttribute('type'), 'button')
      assert.equal(await restore.getAttribute('onclick'), null)
      assert(await frame.getByRole('button', { name: '未知' }).isDisabled())
      assert(await frame.getByRole('button', { name: '禁止' }).isDisabled())
      await restore.click()
      await frame.locator('span[data-action]').filter({ hasText: '1' }).waitFor()
    }
    if (spec.type === 'svg' || spec.static) {
      assert.equal(await button('重置').count(), 0)
      assert.equal(await frame.getByRole('slider').count(), 0)
      assert.equal(await frame.getByRole('button').count(), 0)
      if (spec.type === 'svg') {
        await naturalHeight()
        await frame.getByText('切点', { exact: true }).waitFor()
      } else
        assert.equal(
          await frame.locator('main').evaluate((el) => getComputedStyle(el).pointerEvents),
          'none',
        )
    }
    if (i <= 5 || spec.type === 'svg' || spec.static) {
      const pending = page.waitForEvent('download', { timeout: 5000 }).catch(() => null)
      await button('PNG').click()
      const file = await pending
      if (!file) {
        issues.push('PNG ' + i)
        console.log('PNG failed', i, await card.innerText())
      } else {
        await file.saveAs('.local/shots/export' + i + '.png')
        if ((await fs.stat(await file.path())).size < 1000) issues.push('empty PNG ' + i)
      }
    }
  }
  await page.evaluate(
    (ids) => window.mixed(ids),
    [records.indexOf(figure), 0].map((n) => String(n).padStart(32, '0')),
  )
  await page.frameLocator('iframe').first().getByText('切点', { exact: true }).waitFor()
  const dynamic = page.frameLocator('iframe').last()
  await dynamic.getByRole('slider').press('ArrowRight')
  await dynamic.getByText('斜率 = 2.2').waitFor()
  assert.equal(await page.locator('iframe').count(), 2)
  assert.equal(await page.frameLocator('iframe').first().getByRole('slider').count(), 0)
  const stream = (raw, streaming = true) =>
    page.evaluate(([code, active]) => window.stream(code, active), [raw, streaming])
  await page.evaluate((code) => window.shortFigure(code), JSON.stringify(figure))
  await frame.getByText('切点').waitFor()
  await page.evaluate(
    (code) => window.shortFigure(code),
    JSON.stringify({ ...figure, content: '<svg viewBox="0 0 6 6"><script>bad()</script></svg>' }),
  )
  await page.locator('.vr-invalid').waitFor()
  assert.equal(await page.locator('iframe').count(), 0)
  await reading({ page, frame, stream, naturalHeight, records, show })
  await svgBounds({ page, records, show })
  await proportions({ page, frame, stream, naturalHeight, records, show })
  const symbol = {
    title: '连接顺序',
    type: 'lesson',
    content: { kind: 'ns', blocks: ['读入 a', '输出 a'] },
  }
  await stream(JSON.stringify(symbol), false)
  await frame.getByText('读入 a').waitFor()
  await page.locator('.vr-loading').waitFor({ state: 'hidden' })
  await naturalHeight()
  await checkHeader(false)
  const compactWidth = () => card.evaluate((e) => e.clientWidth)
  const small = await compactWidth()
  assert(small <= 420)
  await button('查看源码').focus()
  await page.waitForFunction(
    () => getComputedStyle(document.querySelector('.vr-actions')).opacity === '1',
  )
  await button('查看源码').click()
  await card.locator('.vr-source').waitFor()
  await button('查看源码').click()
  await button('全屏').click()
  await button('退出全屏').waitFor()
  assert((await compactWidth()) > small)
  await button('退出全屏').click()
  await button('全屏').waitFor()
  assert.equal(await compactWidth(), small)
  await naturalHeight()
  await card.screenshot({ path: '.local/shots/compact-ns.png' })
  await stream(
    JSON.stringify({
      ...symbol,
      title: '嵌套示意',
      description: '示例图注',
      content: {
        kind: 'ns',
        blocks: [{ while: 'k > 0', body: [{ if: 'k > 1', then: ['循环'], else: ['退出'] }] }],
      },
    }),
    false,
  )
  await frame.getByText('退出', { exact: true }).waitFor()
  await card.getByText('示例图注').waitFor()
  assert((await compactWidth()) > small)
  await naturalHeight()
  console.log('PASS inline illustrations, captions, keyboard, natural sizing, fullscreen and return')
  const chartStart =
    '{"title":"分段图表","type":"chart","content":{"kind":"bar","labels":["甲","乙"],"series":['
  const one = chartStart + '{"name":"甲组","data":[3,4]}'
  const two = one + ',{"name":"乙组","data":[4,1]}'
  await stream(one)
  await frame.locator('canvas').waitFor()
  const draft = await frame.locator('canvas').evaluate((el) => el.toDataURL())
  await stream(two)
  await frame.locator('canvas').evaluate(
    (el, before) =>
      new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(Error('no series update')), 3500)
        const raf = () => {
          if (el.toDataURL() !== before) {
            clearTimeout(timeout)
            resolve()
          } else requestAnimationFrame(raf)
        }
        raf()
      }),
    draft,
  )
  assert.equal(await button('HTML').count(), 0)
  await stream(two + ']}}')
  await button('HTML').waitFor()
  await frame.locator('canvas').waitFor()
  await stream(JSON.stringify(tangent), false)
  await page.locator('.vr-invalid').waitFor()
  assert.equal(await page.locator('iframe').count(), 0)
  const curve = JSON.stringify({ ...examples[1], content: JSON.parse(examples[1].content) })
  await stream(curve)
  await frame.getByRole('slider', { name: '振幅' }).press('ArrowRight')
  await stream(curve, false)
  assert.equal(await frame.getByRole('slider', { name: '振幅' }).inputValue(), '1.1')
  await button('重置').click()
  assert.equal(await frame.getByRole('slider', { name: '振幅' }).inputValue(), '1')
  for (const s of [figure, ...examples.filter((x) => !['interactive', 'function'].includes(x.type))]) {
    await stream(JSON.stringify(s), false)
    await card.getByText(s.title, { exact: true }).waitFor()
    await page.locator('.vr-loading').waitFor({ state: 'hidden' })
    assert.equal(await page.locator('.vr-alert').count(), 0)
    assert(await button('PNG').isEnabled())
  }
  const lesson = (content, extra = {}) =>
    JSON.stringify({
      type: 'lesson',
      title:
        { insertion: '插入排序 · 移动和写回', ns: '循环与分支的嵌套', sine: '正弦函数 · 振幅与角频率' }[
          content.kind
        ] || content.kind,
      content,
      ...extra,
    })
  const sorting = lesson({ kind: 'insertion' }, { numbers: [8, 4, 3, 6] })
  await stream(sorting, false)
  await frame.getByLabel('下一步').click()
  await frame.getByLabel('下一步').click()
  await frame.getByText('key = 4').waitFor()
  assert.deepEqual(await frame.locator('.cell b').allTextContents(), ['8', '8', '3', '6'])
  await naturalHeight()
  await page.mouse.move(1, 1)
  await card.screenshot({ path: '.local/shots/p1.png' })
  const imageDownload = page.waitForEvent('download')
  await button('PNG').click()
  await (await imageDownload).saveAs('.local/shots/p1-export.png')
  assert((await fs.stat('.local/shots/p1-export.png')).size > 1500)
  await button('追问').click()
  const question = await page.getByLabel('追问内容').inputValue()
  assert.match(question, /key = 4/)
  assert.match(question, /8, 8, 3, 6/)
  await button('关闭').click()
  await frame.getByLabel('初始数组').fill('9,3,1')
  await frame.getByText('应用').click()
  await frame.getByLabel('速度').selectOption('2')
  await frame.getByLabel('下一步').click()
  await frame.getByText('key = 3').waitFor()
  await page.evaluate(() => window.switchLocale('en'))
  await button('View source').waitFor({ state: 'attached' })
  await frame.getByLabel('Next step').waitFor()
  assert.equal(await frame.getByLabel('Initial array').inputValue(), '9, 3, 1')
  assert.equal(await frame.getByLabel('Playback progress').inputValue(), '1')
  assert.equal(await frame.getByLabel('Speed').inputValue(), '2')
  assert.equal(await frame.locator('html').getAttribute('lang'), 'en')
  assert.doesNotMatch(await frame.locator('body').innerText(), /\p{Script=Han}/u)
  await page.getByText(JSON.parse(sorting).title, { exact: true }).first().waitFor()
  await page.evaluate(() => window.switchLocale('zh'))
  await frame.getByLabel('下一步').waitFor()
  assert.equal(await frame.getByLabel('播放进度').inputValue(), '1')
  console.log('PASS live language switch preserves author text, step, speed and edits')
  await page.evaluate((raw) => window.stream(raw, false, 'beta'), sorting)
  assert.equal(await frame.getByLabel('初始数组').inputValue(), '8, 4, 3, 6')
  await stream(sorting, false)
  await frame.getByText('key = 3').waitFor()
  assert.equal(await frame.getByLabel('初始数组').inputValue(), '9, 3, 1')
  assert.equal(await frame.getByLabel('速度').inputValue(), '2')
  assert.equal(await frame.getByLabel('播放进度').inputValue(), '1')
  await frame.getByText('播放', { exact: true }).waitFor()
  await button('重置').click()
  assert.equal(await frame.getByLabel('初始数组').inputValue(), '8, 4, 3, 6')
  const quiz = lesson({ kind: 'quiz', question: '2 + 3', options: ['4', '5'], answer: 1, why: '等于五' })
  await stream(quiz, false)
  await frame.getByText('2 + 3', { exact: true }).waitFor()
  await naturalHeight()
  await frame.getByRole('button', { name: '5', exact: true }).click()
  await frame.getByText(/答对了/).waitFor()
  for (const data of [
    { kind: 'bubble' },
    { kind: 'trace', steps: [{ values: [4, 3], note: 'Compare', focus: 0 }] },
    { kind: 'sine', a: 2, w: 1 },
    {
      kind: 'ns',
      blocks: [
        '初始化',
        { while: 'i < 10', body: [{ if: 'x > 0', then: ['输出 x'], else: ['跳过'] }, 'i = i + 1'] },
      ],
    },
    {
      kind: 'matrix',
      rows: [
        [1, 2],
        [3, 4],
      ],
    },
  ]) {
    await stream(lesson(data, data.kind === 'bubble' ? { numbers: [2, 1] } : {}), false)
    await frame.locator('#root > *').first().waitFor()
    await naturalHeight()
    assert.equal(await page.locator('.vr-alert').count(), 0)
    await card.screenshot({ path: '.local/shots/p1-' + data.kind + '.png' })
  }
  await stream(quiz, false)
  await frame.getByText(/答对了/).waitFor()
  console.log('PASS lessons, step snapshot, scoped progress, pause, quiz and reset')
  console.log('PASS inline engines, streaming series, invalid fence isolation, continuity and reset')
  await systemLessons({ page, frame, card, stream, button, naturalHeight })
  await software({ page, frame, card, stream, button, naturalHeight })
  await textbook({ page, frame, card, stream, button, naturalHeight })
  await nsLayout({ page, frame, card, stream, button, naturalHeight })
  await figureWidths({ page, frame, card, stream, button, naturalHeight })
  await coaching({ page, frame, card, stream, naturalHeight, button })
  await englishCards({ page, frame, card, stream, lesson, naturalHeight, button })
  await paletteTests({ page, frame, card, stream, naturalHeight, button })
  await board({ page, frame, stream, naturalHeight, card })
  await table({ page, frame, stream, naturalHeight, card })
  await schedule({ page, frame, stream, naturalHeight, card })
  await geographyTest({ page, frame, stream, naturalHeight, card })
  await quizSet({ page, frame, stream, naturalHeight, card })
  await drawing({ page, frame, stream, naturalHeight, card })
  await wrapping({ page, frame, stream, naturalHeight, card })
  await freeSvg({ page, frame, card, stream, button, naturalHeight })
  await labs({ page, frame, card, stream, button, naturalHeight })
  await mathDetail({ page, frame, card, stream, button, naturalHeight })
  await inspectMath({ page, frame, card, stream, button, naturalHeight })
  // Reproduce a freshly mounted frame returning zero SVG metrics for two frames.
  await page.addInitScript(() => {
    if (window === window.parent) return
    const measure = SVGGraphicsElement.prototype.getBBox
    window.missedMeasurements = 0
    SVGGraphicsElement.prototype.getBBox = function (...args) {
      if (this.localName === 'text' && window.missedMeasurements < 2) {
        window.missedMeasurements++
        return new DOMRect()
      }
      return measure.apply(this, args)
    }
  })
  await stream(
    JSON.stringify({
      title: '初次测量',
      type: 'drawing',
      content: { nodes: [{ id: 'a', label: '首次测量' }] },
    }),
    false,
  )
  await frame.locator('.drawing .shape').waitFor()
  assert.equal(await frame.locator('.drawing').evaluate(() => window.missedMeasurements), 2)
  await naturalHeight()
  const diagrams = [
    {
      title: '换行与分支',
      content:
        'flowchart TD\nA["调用 P(S)<br/>申请资源"] --> B{"S < 0 ?"}\nB -->|是| C["进程阻塞"]\nB -->|否| D["申请成功"]',
    },
    {
      title: '参与者和注释',
      content:
        'sequenceDiagram\nparticipant A as 进程 A\nparticipant S as 互斥量\nNote over A,S: 两个角色之间的长注释，含有中文与英文标识符（seq=x），需要完整显示在注释框内\nA->>S: P(S)\nNote over S: 进程阻塞\nS-->>A: 唤醒',
    },
    { title: '括号兼容', content: 'flowchart TD\nA[调用 P(S)] --> B[继续执行]' },
  ]
  async function diagramCheck(i) {
    const spec = { type: 'diagram', ...diagrams[i] }
    await show(records.push(spec) - 1)
    await frame.locator('main > svg').waitFor()
    await naturalHeight()
    const graph = frame.locator('main > svg')
    assert.equal(await graph.evaluate(() => window.missedMeasurements), 2)
    const styles = async (selector) =>
      graph.locator(selector).evaluateAll((els) => els.map((e) => getComputedStyle(e).fill))
    if (i === 0) {
      assert.equal(await graph.locator('foreignObject').count(), 0)
      assert.equal(await graph.locator('g.node .row').count(), 5)
      assert.equal(new Set(await styles('g.node .label-container')).size, 4)
      assert.deepEqual(
        (await graph.locator('.edgeLabel text').allTextContents()).filter(Boolean).sort(),
        ['否', '是'],
      )
      assert.equal(
        await graph
          .locator('.edgeLabel rect.background')
          .evaluateAll(
            (els) =>
              els.filter(
                (e) => getComputedStyle(e).opacity === '1' && getComputedStyle(e).fill !== 'none',
              ).length,
          ),
        2,
      )
      assert.match(await graph.textContent(), /S < 0/)
    } else if (i === 1) {
      assert.equal(new Set(await styles('rect.actor')).size, 2)
      assert.equal(await graph.locator('line.actor-line').count(), 2)
      assert.equal(await graph.locator('rect.note').count(), 2)
      assert.ok(
        await graph.locator('text.noteText').evaluateAll(
          (labels) =>
            labels.length >= 2 &&
            labels.every((label) => {
              const text = label.getBBox()
              const note = label.parentNode.querySelector('rect.note').getBBox()
              const view = label.ownerSVGElement.viewBox.baseVal
              return (
                text.x >= note.x + 8 &&
                text.x + text.width <= note.x + note.width - 8 &&
                note.x >= view.x &&
                note.x + note.width <= view.x + view.width
              )
            }),
        ),
      )
    } else {
      assert.equal(await graph.locator('g.node').count(), 2)
      assert.match(await graph.textContent(), /调用 P\(S\)/)
    }
    assert.equal(await page.locator('.vr-alert').count(), 0)
  }
  for (const i of [0, 1, 2]) await diagramCheck(i)
  console.log('PASS native multiline SVG, decision colors, backed labels, actors, notes and parentheses')
  await page.setViewportSize({ width: 370, height: 650 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.evaluate(() => {
    document.body.style = 'background:#14171b;color:white;padding:4px'
  })
  await stream(JSON.stringify(figure), false)
  await frame.getByText('切点').waitFor()
  await page.locator('.vr-loading').waitFor({ state: 'hidden' })
  await naturalHeight()
  assert.equal(await card.getAttribute('data-dark'), 'true')
  assert(await page.evaluate(() => document.body.scrollWidth <= innerWidth))
  await show(0)
  await frame.locator('circle').waitFor()
  await page.waitForTimeout(200)
  await card.screenshot({ path: '.local/shots/mobile.png' })
  assert.equal(await card.getAttribute('data-dark'), 'true')
  assert(await page.evaluate(() => document.body.scrollWidth <= innerWidth))
  await button('全屏').click()
  await button('退出全屏').click()
  assert(!(await card.evaluate((e) => e.matches(':modal'))))
  for (const i of [0, 1]) {
    await diagramCheck(i)
    assert.equal(await card.getAttribute('data-dark'), 'true')
  }
  assert.deepEqual(external, [])
  const legacy =
    records.push({ type: 'page', title: '旧对话组合图', content: JSON.stringify([figure, tangent]) }) - 1
  await page.evaluate((id) => window.show(id), String(legacy).padStart(32, '0'))
  await page.getByText('旧对话组合图').waitFor()
  await page.frameLocator('.vr-card iframe').first().locator('circle').waitFor()
  await page.frameLocator('.vr-card iframe').nth(1).getByRole('slider').waitFor()
  assert.equal(await card.count(), 2)
  assert.equal(await card.getByRole('button', { name: '编辑', exact: true }).count(), 0)
  assert.equal(await page.locator('.vr-entry').count(), 0)
  console.log('PASS archived figures render in conversation without editor')
  assert.deepEqual(issues, [])
  console.log('PASS renderer, isolation, interactions, export, mobile, reduced motion')
} finally {
  await browser.close()
}
