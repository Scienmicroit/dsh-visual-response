import { performanceChecks } from './performance.mjs'
import { vectorExports } from './vector.mjs'
import { diagramLayout } from './diagramLayout.mjs'
import { decisionTrees } from './decision-tree.mjs'
import { flowRouting } from './flow-routing.mjs'
import { renderExamples } from './renderExamples.mjs'
import { sortTrees } from './sort-tree.mjs'
import { checklist } from './checklist.mjs'
import { budgetCards } from './budget-cards.mjs'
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
import { cardTitle } from './card-title.mjs'
import { svgBraces } from './svg-braces.mjs'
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
// reading() deliberately fails one SVG fetch to exercise fallback and retry.
let expectedSvgFailure = false
page.on('console', (m) => {
  if (
    expectedSvgFailure &&
    /Failed to load resource:.*503/.test(m.text()) &&
    m.location().url.endsWith('/dsh-visual-response/svg')
  ) {
    expectedSvgFailure = false
    return
  }
  if (m.type() === 'error') issues.push(m.text().slice(0, 200))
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
import {watchPractice,watchQuizAnswers} from './ui/quiz-answers.js'
window.watchPractice=watchPractice
window.watchQuizAnswers=watchQuizAnswers
const app=createRoot(document.querySelector('main'))
let active = 'zh', messages
const listeners = new Set()
window.switchLocale = lang => { active = lang; for (const notify of listeners) notify() }
// This isolated renderer has no DSH sprite. The real components and their
// painted bounds are checked in the DSH host suite.
const nativeIcons = Object.fromEntries(['ChevronLeft','ChevronRight','ChevronDown','Ellipsis'].map(name => [
  'Icon' + name + 'OutlineRegular',
  ({className, size = name === 'Ellipsis' ? 16 : 14}) => React.createElement('svg', {
    className, 'data-icon': name, width:size, height:size, 'aria-hidden':true,
  }),
]))
window.__ModuleLoader__={load(o){o.factory(id=>id==='react'?React:nativeIcons).apply({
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
      window.quizBatches=[]
      const submitQuiz=async items=>{
        const choices=items.map(item=>item.choice)
        window.quizBatches.push(choices)
        return choices
      }
      window.repeatQuiz=(code,owner,count)=>app.render(React.createElement('div',{'data-chat-node-key':owner,key:owner},Array.from({length:count},(_,i)=>React.createElement(C,{key:i,code,streaming:false,...options.inject('alpha'),submitQuiz}))))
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
      body: '<!doctype html><meta charset="utf-8"><body style="padding:28px;font:15px system-ui"><main data-chat-node-key="reply"></main></body>',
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
  await cardTitle(page, figure)
  const card = page.locator('.vr-card')
  const frame = page.frameLocator('iframe')
  for (const kind of ['more', 'download']) {
    const opener = card.locator('[data-vr-menu="' + kind + '"]:enabled')
    const early = await opener.evaluate(async (button) => {
      const menu = button.popoverTargetElement
      const misplaced = () => {
        if (!menu.checkVisibility({ visibilityProperty: true })) return false
        const box = menu.getBoundingClientRect()
        const anchor = button.getBoundingClientRect()
        return Math.abs(box.right - anchor.right) > 1 || Math.abs(box.top - anchor.bottom - 4) > 1
      }
      // Sample the native opening before toggle, then the first paint opportunity.
      button.click()
      const initial = misplaced()
      await new Promise(requestAnimationFrame)
      return initial || misplaced()
    })
    assert(!early, kind + ' menu flashed before positioning')
    const menu = card.locator('.vr-popup:popover-open')
    await menu.locator('button:focus').waitFor()
    const anchor = await opener.boundingBox()
    const box = await menu.boundingBox()
    assert(Math.abs(box.x + box.width - anchor.x - anchor.width) <= 1)
    assert(Math.abs(box.y - anchor.y - anchor.height - 4) <= 1)
    await page.keyboard.press('Escape')
    await menu.waitFor({ state: 'hidden' })
    assert(await opener.evaluate((el) => el === document.activeElement))
  }
  console.log('PASS more and download menu first frame, alignment and focus return')
  const show = async (i) => {
    await page.evaluate((id) => window.show(id), String(i).padStart(32, '0'))
    await page.getByText(records[i].title, { exact: true }).first().waitFor()
    await page.locator('.vr-loading').waitFor({ state: 'hidden' })
  }
  const button = (name) => {
    const item = page.getByRole('button', { name, exact: true })
    const kind = ['PNG', 'SVG', 'HTML', 'CSV'].includes(name)
      ? 'download'
      : ['重置', '查看源码', '查看数据', '图卡诊断'].includes(name)
        ? 'more'
        : null
    if (!kind) return item
    const opener = card.locator('[data-vr-menu="' + kind + '"]')
    return {
      click: async () => {
        await opener.click()
        await item.click()
      },
      focus: () => opener.focus(),
      count: () => card.locator('.vr-popup button').filter({ hasText: name }).count(),
      waitFor: () => opener.waitFor(),
      isEnabled: () => opener.isEnabled(),
      isDisabled: () => opener.isDisabled(),
    }
  }
  const checkHeader = async (interactive) => {
    const actions = card.locator('.vr-head .vr-actions')
    const labels = await actions
      .locator(':scope > button')
      .evaluateAll((buttons) => buttons.map((b) => b.getAttribute('aria-label') || b.textContent.trim()))
    assert.deepEqual(labels, ['追问', '复制图表文字', '下载', '全屏', '更多操作'])
    assert.equal(await button('重置').count(), interactive ? 1 : 0)
    assert.equal(await card.locator('.vr-bottom, .vr-tag').count(), 0)
    const layout = await card.evaluate((node) => {
      const outer = node.getBoundingClientRect()
      const inside = [...node.querySelectorAll('.vr-heading, .vr-actions > button')].every((item) => {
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
  await renderExamples({
    page,
    browser,
    records,
    card,
    frame,
    issues,
    checkHeader,
    checkFit,
    naturalHeight,
    button,
    show,
    playback,
    variable,
    insertion,
    figure,
  })
  await vectorExports({ page, frame, show, records, button })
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
  expectedSvgFailure = true
  await reading({ page, frame, stream, naturalHeight, records, show })
  expectedSvgFailure = false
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
  await frame.locator('#root svg').getByText('乙组').waitFor()
  await button('查看数据').click()
  await card.locator('.vr-data tbody tr').first().waitFor()
  assert.equal(await card.locator('.vr-data tfoot tr').count(), 4)
  const rawDownload = page.waitForEvent('download')
  await button('导出 CSV').click()
  const raw = await fs.readFile(await (await rawDownload).path(), 'utf8')
  assert.ok(raw.startsWith('\ufeff') && raw.includes('类别'))
  assert.doesNotMatch(raw,/末项|最小值|变化率/)
  await button('返回图表').click()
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
  await button('More actions').waitFor({ state: 'attached' })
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
  const repeat = (owner, count = 1) =>
    page.evaluate((args) => window.repeatQuiz(...args), [quiz, owner, count])
  await repeat('repeated', 2)
  // Frames can exist while the loading cover still intercepts input.
  const turn = page.locator('[data-chat-node-key="repeated"]')
  const first = turn.frameLocator('iframe').first()
  const second = turn.frameLocator('iframe').nth(1)
  await turn.locator('iframe').nth(1).waitFor()
  await turn.locator('.vr-loading').first().waitFor({ state: 'hidden' })
  for (const quizFrame of [first, second]) {
    await quizFrame.getByText('2 + 3', { exact: true }).waitFor()
    assert.equal(await quizFrame.locator('.grade').count(), 0)
  }
  const correct = first.getByRole('button', { name: '5', exact: true })
  await correct.click()
  assert.equal(await correct.getAttribute('aria-pressed'), 'true', 'first quiz did not register choice')
  await first.getByText(/答对了/).waitFor()
  assert.equal(await second.locator('.grade').count(), 0)
  await second.getByRole('button', { name: '4', exact: true }).click()
  await second.getByText(/答错了/).waitFor()
  assert.equal(await correct.getAttribute('aria-pressed'), 'true')
  await repeat('new-turn')
  const fresh = page.frameLocator('[data-chat-node-key="new-turn"] iframe')
  await fresh.getByText('2 + 3', { exact: true }).waitFor()
  assert.equal(await fresh.locator('.grade').count(), 0)
  await repeat('repeated', 2)
  await first.getByText(/答对了/).waitFor()
  await second.getByText(/答错了/).waitFor()
  await repeat('repeated')
  await turn.locator('iframe').nth(1).waitFor({ state: 'detached' })
  await first.getByText(/答对了/).waitFor()
  const aiQuiz = lesson({ kind: 'quiz', grading: 'chat', question: 'Q?', options: ['One', 'Two'] })
  await page.evaluate((code) => window.repeatQuiz(code, 'repeated', 2), aiQuiz)
  const submitAll = second.getByRole('button', { name: '统一提交 AI 判题' })
  await submitAll.waitFor()
  await first.getByRole('button', { name: 'A. One' }).click()
  await second.getByText(/已完成 1 \/ 2/).waitFor()
  assert(await submitAll.isDisabled())
  await first.getByRole('button', { name: 'B. Two' }).click()
  await second.getByRole('button', { name: 'A. One' }).click()
  await second.getByText(/已完成 2 \/ 2/).waitFor()
  assert.deepEqual(await page.evaluate(() => window.quizBatches), [])
  await submitAll.click()
  await first.getByText(/已发送选项 B/).waitFor()
  await second.getByText(/已发送选项 A/).waitFor()
  assert.deepEqual(await page.evaluate(() => window.quizBatches), [[1, 0]])
  await stream(quiz, false)
  await turn.waitFor({ state: 'detached' })
  await frame.getByText(/答对了/).waitFor()
  console.log('PASS distinct sibling quiz cards, new turn and remount')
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
  await svgBraces({ page, frame, show, records, naturalHeight, button })
  await freeSvg({ page, frame, card, stream, button, naturalHeight })
  await labs({ page, frame, card, stream, button, naturalHeight })
  await mathDetail({ page, frame, card, stream, button, naturalHeight })
  await inspectMath({ page, frame, card, stream, button, naturalHeight })
  await flowRouting({ frame, show, records })
  await decisionTrees({ frame, show, records, naturalHeight })
  const diagramCheck = await diagramLayout({ page, frame, stream, show, naturalHeight, records })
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
  await performanceChecks({ page, frame, show, records, button, stream })
  await sortTrees({ page, frame, records, show })
  await checklist({ page, frame, records, show })
  await budgetCards({ page, frame, records, show })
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
