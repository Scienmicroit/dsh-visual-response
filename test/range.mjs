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
      const root=document.getElementById('root'),view={}
      const chart=()=>getInstanceByDom(root)
      window.graph=async(type,definition,state={},fixed=false)=>{
        const spec={title:'Test',type,content:JSON.stringify(definition),static:fixed}
        await (type==='function'?renderFn:renderData)({root,state,spec,view,changed:()=>{},dark:false})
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
  await page.setContent(
    '<!doctype html><body style="margin:0;background:white"><div id="root" style="width:822px;height:376px"></div></body>',
  )
  await page.addScriptTag({ content: bundle.outputFiles[0].text })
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
  const assertLabels = (boxes, width, height, data) => {
    for (const value of data.series.flatMap((s) => s.data))
      assert.equal(
        boxes.filter(([label]) => label === String(value)).length,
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
    [822, 376],
    [320, 376],
    [320, 220],
  ]) {
    const boxes = await layout(width, height)
    assertLabels(boxes, width, height, bars)
    if (height > 220) {
      const zero = boxes.find((b) => b[0] === '0')[2]
      for (const n of bars.series.flatMap((s) => s.data)) {
        const [, x, y, w, h] = boxes.find((b) => b[0] === String(n))
        assert(n < 0 ? y > zero : y + h < zero + 6, 'Label on wrong side ' + n)
        assert.equal(w < h, width === 320)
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

  await assert.rejects(
    page.evaluate(() => window.graph('function', { curves: [{ name: 'none', expr: 'Math.sqrt(-1)' }] })),
    /没有有效函数值/,
  )
  assert.deepEqual(errors, [])
  console.log('PASS ECharts function/QuickJS, PNG, legend, zoom and scatter. A=3', wide.y)
} finally {
  await browser.close()
}
