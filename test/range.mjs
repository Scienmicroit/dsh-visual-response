// Standalone browser regression for the sampled desktop sine plot. Bundle in
// memory to inspect the real chart scales without exposing them to a card.
import { build } from 'esbuild'
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
const bundle = await build({
  stdin: {
    contents: `
      import {render as renderFn,png} from './engine/function.js'
      import {render as renderData} from './engine/chart.js'
      import {getInstanceByDom} from 'echarts/core'
      import {figureText} from './ui/copy-text.js'
      import {question} from './ui/question.js'
      const root=document.getElementById('root'),view={}
      const ctx={root,view,fitPage:()=>{},changed:()=>{},dark:false}
      const chart=()=>getInstanceByDom(ctx.canvas || root)
      window.inspectData=(p,actions=[],fixed=false)=>{
        const spec={type:'chart',title:'Test',content:JSON.stringify(p),static:fixed}
        for(const key of Object.keys(view)) delete view[key]
        renderData({root,state:{},spec,view,changed:()=>{},dark:false})
        const snapshot=()=>{
          const model=chart().getModel(), series=model.getSeriesByIndex(0).getData()
          return {text:figureText(spec,{view}),prompt:question({spec,version:1},{view}),
            extent:model.getComponent('xAxis')?.axis.scale.getExtent(),visible:view.visibleX,
            angle:series.getItemLayout(0)?.angle,notice:model.getComponent('title')?.option.text,
            labels:chart().getOption().series[0].label?.show}
        }
        return [snapshot(),...actions.map(a=>{chart().dispatchAction(a);return snapshot()})]
      }
      window.strokeWidths=()=>chart().getOption().series.map(s=>s.lineStyle?.width)
      window.gaps=()=>chart().getOption().series.map(s=>s.data.filter(d=>d[1]===null).map(d=>d[0]))
      window.graph=async(type,definition,state={},fixed=false)=>{
        const spec={title:'Test',type,content:JSON.stringify(definition),static:fixed}
        await (type==='function'?renderFn:renderData)(Object.assign(ctx,{state,spec}))
        const options=chart().getOption()
        const scale=axis=>chart().getModel().getComponent(axis).axis.scale.getExtent()
        return {y:scale('yAxis'),x:scale('xAxis'),xType:options.xAxis[0].type,view,zoom:options.dataZoom?.map(z=>[z.start,z.end]),selected:options.legend[0].selected}
      }
      window.adjust=()=>{
        chart().dispatchAction({type:'dataZoom',start:15,end:80})
        chart().dispatchAction({type:'legendToggleSelect',name:'sin(x)'})
      }
      window.boxes=()=>chart().getZr().storage.getDisplayList().filter(n=>n.type==='tspan'&&!n.ignore&&!n.invisible)
        .map(n=>{const box=n.getBoundingRect().clone();box.applyTransform(n.getComputedTransform());return [n.style.text,...[box.x,box.y,box.width,box.height].map(Math.round)]})
      window.save=png
    `,
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  platform: 'browser',
  format: 'iife',
  external: ['node:*', 'fs', 'path', 'crypto', 'module'],
})
const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const page = await browser.newPage({ offline: true, viewport: { width: 822, height: 376 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  // Production runs each renderer in a fresh document. The function engine
  // owns a nested ECharts canvas and static cards do not attach zoom handlers.
  async function freshCard() {
    await page.goto('about:blank')
    await page.setContent(
      '<!doctype html><style>.function-canvas{width:100%;height:100%}</style><body style="margin:0;background:white"><div id="root" style="width:822px;height:376px"></div><div id="note"></div></body>',
    )
    await page.addScriptTag({ content: bundle.outputFiles[0].text })
  }
  await freshCard()
  const gaps = await page.evaluate(async () => {
    await window.graph('function', {
      x: [0, 1],
      y: [-2e6, 2e6],
      curves: [
        { name: 'midpoint', expr: '1/((x-0.501)**2)' },
        { name: 'step', expr: 'Math.sign(x-0.25)' },
        { name: 'line', expr: '1000000*x' },
        { name: 'between', expr: '1/((x-0.5005)**2)' },
      ],
    })
    return window.gaps()
  })
  assert(gaps[0].includes(0.501))
  assert(gaps[1].length >= 1)
  assert.deepEqual(gaps[2], [])
  assert(gaps[3].some((x) => Math.abs(x - 0.5005) < 1e-12))
  assert.deepEqual(await page.evaluate(() => window.strokeWidths()), [1.5, 1.5, 1.5, 1.5])
  assert.match(await page.locator('#note').innerText(), /断开连线/)
  await page.evaluate(() =>
    window.graph('function', {
      curves: Array.from({ length: 8 }, (_, i) => ({
        name: 'wave' + i,
        expr: 'Math.sin(x*' + (i + 1) + ')',
      })),
    }),
  )
  assert.equal(await page.locator('#note').innerText(), '')
  console.log('PASS midpoint pole, discrete step, steep line and eight-curve VM budget')
  const definition = {
    x: [-6.5, 6.5],
    y: [-2.6, 2.6],
    curves: [
      { name: 'sin(x)', expr: 'Math.sin(x)' },
      { name: 'A sin(x)', expr: 'A*Math.sin(x)' },
      { name: 'sin(kx)', expr: 'Math.sin(k*x)' },
    ],
  }
  const wave = (A) =>
    page.evaluate(({ definition, A }) => window.graph('function', definition, { A, k: 2 }), {
      definition,
      A,
    })
  assert.deepEqual((await wave(2)).y, definition.y)
  const wide = await wave(3)
  assert(wide.y[0] < -3 && wide.y[1] > 3)
  const png = await page.evaluate(() => window.save())
  assert(png.startsWith('data:image/png;base64,'))
  await fs.mkdir('.local/shots', { recursive: true })
  await fs.writeFile('.local/shots/axis-sine-max.png', Buffer.from(png.split(',')[1], 'base64'))
  await page.evaluate(() => window.adjust())
  const restored = await wave(1)
  assert.deepEqual(restored.y, definition.y)
  assert.deepEqual(restored.zoom, [
    [15, 80],
    [15, 80],
  ])
  assert.equal(restored.selected['sin(x)'], false)
  await freshCard()
  const scatter = await page.evaluate(() =>
    window.graph(
      'chart',
      {
        kind: 'scatter',
        x: [0, 1],
        y: [0, 1],
        labels: ['a', 'b'],
        series: [
          {
            name: 'test',
            data: [
              [-2, 5],
              [20, -11],
            ],
          },
        ],
      },
      {},
      true,
    ),
  )
  assert.equal(scatter.xType, 'value')
  assert(scatter.x[0] < -2 && scatter.x[1] > 20 && scatter.y[0] < -11 && scatter.y[1] > 5)
  const bars = {
    kind: 'bar',
    unit: '万元',
    labels: ['周一', '周二', '周三', '周四', '周五'],
    series: [
      { name: '预算', data: [1234.56, -982.11, 840.357, -1934.89, 56.272] },
      { name: '支出', data: [1189.07, -1067.75, -1994.22, 1680.32, 1551.13] },
    ],
  }
  const layout = async (width, height = 376, data = bars) =>
    page.evaluate(
      async ({ bars, width, height }) => {
        Object.assign(document.getElementById('root').style, {
          width: width + 'px',
          height: height + 'px',
        })
        await new Promise((r) => setTimeout(r, 80))
        await window.graph('chart', bars, {}, true)
        return window.boxes()
      },
      { bars: data, width, height },
    )
  const { format } = new Intl.NumberFormat('zh-CN', { maximumSignificantDigits: 17 })
  const assertLabels = (boxes, width, height, data) => {
    for (const value of data.series.flatMap((s) => s.data))
      assert.equal(
        boxes.filter(([label]) => label === format(value)).length,
        1,
        'Missing label ' + value,
      )
    for (const [i, [text, x, y, w, h]] of boxes.entries()) {
      assert(x >= 0 && y >= 0 && x + w <= width + 1 && y + h <= height + 1, 'Clipped ' + text)
      for (const [other, a, b, c, d] of boxes.slice(i + 1))
        assert(x + w <= a || a + c <= x || y + h <= b || b + d <= y, 'Collision ' + text + ' / ' + other)
    }
  }
  for (const [width, height] of [
    [1100, 376],
    [822, 376],
    [320, 376],
    [320, 220],
  ]) {
    const boxes = await layout(width, height)
    assertLabels(boxes, width, height, bars)
    if (height > 220) {
      const zero = boxes.find((b) => b[0] === '0')[2]
      for (const n of bars.series.flatMap((s) => s.data)) {
        const [, x, y, w, h] = boxes.find((b) => b[0] === format(n))
        assert(n < 0 ? y > zero : y + h < zero + 6, 'Label on wrong side ' + n)
        // Group separators and system font metrics can change the rotation threshold.
        if (width === 320) assert(w < h)
        if (width === 1100) assert(w > h)
      }
    }
  }
  const single = { ...bars, series: [{ name: '实际金额', data: [-2.5, 5.25, 1.25, 6.75, 4.5] }] }
  assertLabels(await layout(320, 376, single), 320, 376, single)
  const resized = await page.evaluate(async () => {
    document.getElementById('root').style.width = '822px'
    await new Promise((r) => setTimeout(r, 80))
    return window.boxes()
  })
  assertLabels(resized, 822, 376, single)
  assert((await page.evaluate(() => window.save())).startsWith('data:image/png;base64,'))
  console.log('PASS static bar labels, signed values, 320 × 220 and 320 × 376, resize and PNG')

  await freshCard()
  const [empty, fixed, toggled, zoomed] = await page.evaluate(() => {
    const pie = (data) => ({ kind: 'pie', labels: ['A', 'B'], series: [{ name: '份额', data }] })
    const toggle = (name) => ({ type: 'legendToggleSelect', name })
    const points = {
      kind: 'scatter',
      series: [
        {
          name: '点',
          data: [
            [42, 2],
            [55, 3],
            [61, 1],
          ],
        },
      ],
    }
    return [
      window.inspectData(pie([0, 0]))[0],
      window.inspectData(pie([0, 0]), [], true)[0],
      window.inspectData(pie([0, 1]), [toggle('B'), toggle('A'), toggle('A'), toggle('B')]),
      window.inspectData(points, [
        { type: 'dataZoom', start: 0, end: 50 },
        { type: 'dataZoom', start: 50, end: 100 },
      ]),
    ]
  })
  for (const s of [empty, fixed, toggled[1], toggled[3]]) {
    assert.equal(s.angle, 0)
    assert.equal(s.labels, false)
    assert.match(s.notice, /总量为 0/)
    assert(s.text.includes(s.notice) && s.prompt.includes(s.notice))
  }
  assert.equal(toggled[2].notice, '没有显示的数据')
  assert.equal(toggled[4].notice, '')
  assert.equal(toggled[4].labels, true)
  for (const s of zoomed) assert.deepEqual(s.visible, s.extent)
  assert.match(zoomed[1].text, /没有显示的数据/)
  assert.doesNotMatch(zoomed[1].text, /\(42, 2\)/)
  assert.match(zoomed[2].text, /\(42, 2\).*?\(61, 1\)/)
  assert(zoomed[2].prompt.includes(zoomed[2].extent.join(', ')))
  console.log('PASS empty denominators, legend toggles and scatter viewport in copy and follow-up')

  await assert.rejects(
    page.evaluate(() => window.graph('function', { curves: [{ name: 'none', expr: 'Math.sqrt(-1)' }] })),
    /没有有效函数值/,
  )
  assert.deepEqual(errors, [])
  console.log('PASS ECharts function/QuickJS, PNG, legend, zoom and scatter. A=3', wide.y)
} finally {
  await browser.close()
}
