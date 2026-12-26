import { numberLabel } from '../locale/format.js'
import { colorsFor, seriesMark } from './palette.js'
import { pieNotice } from './range.js'
import * as ec from 'echarts/core'
import { LineChart, BarChart, ScatterChart, PieChart, RadarChart } from 'echarts/charts'
import {
  TooltipComponent,
  LegendComponent,
  GridComponent,
  DataZoomComponent,
  RadarComponent,
  TitleComponent,
} from 'echarts/components'
import { LabelLayout } from 'echarts/features'
import { CanvasRenderer, SVGRenderer } from 'echarts/renderers'
import { rasterize } from './snapshot.js'
ec.use([
  LineChart,
  BarChart,
  ScatterChart,
  PieChart,
  RadarChart,
  TooltipComponent,
  LegendComponent,
  GridComponent,
  DataZoomComponent,
  RadarComponent,
  TitleComponent,
  CanvasRenderer,
  SVGRenderer,
  LabelLayout,
])
let chart, fitBars, syncView

// Count across series. Dense lines share a path, bars and slices also carry labels.
function renderer(spec, draft, p) {
  if (draft || (spec.type === 'function' && !spec.static)) return 'canvas'
  const points = p.series.reduce((sum, line) => sum + line.data.length, 0)
  const limit = p.kind === 'line' ? 2000 : ['bar', 'pie'].includes(p.kind) ? 500 : 1000
  return points <= limit ? 'svg' : 'canvas'
}

// Keep the chart, axes and input coordinates intact. Only resize the backing
// buffers after a gesture settles, with a 4-megapixel budget per enlarged layer.
function sharpenCanvas(viewport) {
  const painter = chart.getZr().painter
  const base = painter.dpr
  let pending
  function redraw() {
    const w = chart.getWidth()
    const h = chart.getHeight()
    const ratio = Math.max(
      base,
      Math.min(base * viewport.scale, 4096 / Math.max(w, h), Math.sqrt(4194304 / (w * h))),
    )
    if (ratio === painter.dpr || !w || !h) return
    painter.dpr = ratio
    painter.eachBuiltinLayer((layer) => {
      layer.dpr = ratio
      layer.resize(w, h)
      layer.initContext()
    })
    painter.refresh({ paintAll: true, refreshHover: true })
  }
  viewport.onScale = () => {
    clearTimeout(pending)
    if (viewport.active) pending = setTimeout(redraw, 120)
    else redraw()
  }
}

// Keep labels horizontal at the signed end of each bar. Derive both axes
// from the original options on every resize, including after a hidden frame.
function barLayout(option, fg, orientation, fixed, apply) {
  const pen = document.createElement('canvas').getContext('2d')
  pen.font = '12px system-ui'
  const width = (text) => Math.ceil(pen.measureText(String(text)).width)
  const { xAxis: categories, yAxis: values, series } = option
  const numbers = series.flatMap((s) => s.data)
  const widest = numbers.reduce((max, n) => Math.max(max, width(numberLabel(n))), 0)
  const glyph = pen.measureText('09')
  const pitch = Math.max(
    13,
    Math.ceil(glyph.actualBoundingBoxAscent + glyph.actualBoundingBoxDescent) + 4,
  )
  const negative = numbers.some((n) => n < 0)
  const positive = numbers.some((n) => n >= 0)
  const name = values.name
  const categoryWidth = Math.max(...categories.data.map(width)) + 2
  const verticalZoom = option.dataZoom.map((z) => ({
    ...z,
    yAxisIndex: 0,
    orient: 'vertical',
    ...(z.type === 'slider'
      ? { right: 6, width: 16, height: '72%', top: 'middle', bottom: undefined }
      : {}),
  }))
  const originalZoom = option.dataZoom
  let size
  return () => {
    const w = chart.getWidth()
    const h = chart.getHeight()
    if (!w || !h || size === w + ',' + h) return
    size = w + ',' + h
    const legend = option.legend.show !== false
    let rows = legend ? 1 : 0,
      x = 0
    if (legend && fixed)
      for (const s of series) {
        const span = width(s.name) + 40
        if (x && x + span > w - 12) {
          rows++
          x = 0
        }
        x += span
      }

    // When columns are too close, use rows instead of rotating the values.
    // An explicit direction takes priority over the automatic layout.
    const slot = (w - 76) / numbers.length
    const rowCount = Math.floor((h - rows * 25 - (name ? 56 : 40)) / pitch)
    const columnCount = Math.floor(((w - 76) * 0.8) / (widest + 5))
    const horizontal =
      orientation === 'horizontal' ||
      (orientation !== 'vertical' && widest + 5 > slot * 0.8 && rowCount > columnCount)
    const capacity = horizontal ? rowCount : columnCount
    const labels =
      capacity > 0 &&
      (!horizontal ||
        w > Math.min(categoryWidth, w * 0.32) + widest * (Number(negative) + Number(positive)) + 30)
    const grid = option.grid
    if (horizontal) {
      const category = Math.min(categoryWidth, Math.floor(w * 0.32))
      const margin = 8 + (labels && negative ? widest + 6 : 0)
      grid.left = category + 6 + margin
      grid.right = Math.max(24, labels && positive ? widest + 10 : 0) + (fixed ? 0 : 28)
      grid.top = rows * 25 + 10
      grid.bottom = name ? 46 : 30
      option.xAxis = {
        ...values,
        nameLocation: 'middle',
        nameGap: 30,
        nameTextStyle: { align: 'center', color: fg },
        axisLabel: { ...values.axisLabel, showMinLabel: true, showMaxLabel: true },
      }
      option.yAxis = {
        ...categories,
        inverse: true,
        axisLine: { ...categories.axisLine, onZero: false },
        axisLabel: { ...categories.axisLabel, width: category, margin, overflow: 'truncate' },
      }
    } else {
      const above = labels && positive ? 24 : 0
      const below = labels && negative ? 24 : 0
      grid.left = 52
      grid.right = 24
      grid.top = Math.max(55, rows * 25 + (name ? 26 : 12) + above)
      grid.bottom = Math.max(36, below + 24) + (fixed ? 0 : 24)
      option.xAxis = {
        ...categories,
        axisLabel: { ...categories.axisLabel, margin: Math.max(8, below) },
      }
      option.yAxis = {
        ...values,
        nameGap: Math.max(15, above),
        nameTextStyle: { align: 'left', color: fg },
      }
    }
    for (const s of series) {
      s.barCategoryGap =
        horizontal && labels && (h - grid.top - grid.bottom) / numbers.length < 19 ? '8%' : undefined
      s.itemStyle.borderRadius = s.stack ? 0 : horizontal ? [0, 4, 4, 0] : [4, 4, 0, 0]
      // Let the renderer cull actual collisions, not entire data sets.
      s.labelLayout = s.stack || numbers.length > capacity ? { hideOverlap: true } : undefined
      s.label = {
        show: labels,
        position: s.stack ? 'inside' : 'outside',
        rotate: 0,
        ...(!s.stack && { color: fg }),
        formatter: ({ value }) => numberLabel(value),
      }
    }
    option.dataZoom = horizontal ? verticalZoom : originalZoom
    apply()
  }
}
export function plot(
  { root, dark, spec, draft, view, changed, resized, viewport, colorFor = () => undefined },
  p,
) {
  const fixed = spec.static === true
  if (!chart) {
    chart = ec.init(root, null, {
      renderer: renderer(spec, draft, p),
      devicePixelRatio: Math.min(2, window.devicePixelRatio || 1),
    })
    if (viewport && chart.getZr().painter.getType() === 'canvas') sharpenCanvas(viewport)
    if (!fixed) {
      chart.on('datazoom', () => {
        const { start, end } = chart.getOption().dataZoom[0]
        view.zoom = [start, end]
        syncView()
        changed()
      })
      chart.on('legendselectchanged', ({ selected }) => {
        view.hidden = Object.keys(selected).filter((k) => !selected[k])
        syncView()
        changed()
      })
    }
    new ResizeObserver(() => {
      chart.resize()
      if (viewport?.active) viewport.onScale?.()
      const previous = view.visibleX
      syncView?.()
      if (previous && view.visibleX && view.visibleX.some((x, i) => x !== previous[i])) changed()
      resized?.()
      fitBars?.()
    }).observe(root)
  }
  const fg = dark ? '#ccd6e2' : '#465264',
    line =
      document.documentElement.dataset.appearance === 'textbook'
        ? dark
          ? '#524f46'
          : '#dedacf'
        : dark
          ? '#37404b'
          : '#e7ebf0'
  const colors = colorsFor(dark)
  const categories =
    p.kind === 'pie' || (p.kind === 'bar' && p.series.length === 1 && p.labels.length <= colors.length)
  const keys = categories ? p.labels.map(String) : p.series.map((s) => s.name)
  const shared = keys.some((k) => colorFor(k))
  const polar = ['pie', 'radar'].includes(p.kind)
  const axis = {
    axisLabel: { color: fg, hideOverlap: true, formatter: (value) => numberLabel(value) },
    splitLine: { lineStyle: { color: line } },
    axisLine: { lineStyle: { color: fg } },
  }
  const option = {
    animation: false,
    color: shared ? keys.map((k, i) => colorFor(k) || colors[i % colors.length]) : colors,
    textStyle: { fontFamily: getComputedStyle(root).fontFamily, color: fg },
    tooltip: {
      show: !fixed,
      trigger: polar || p.kind === 'scatter' ? 'item' : 'axis',
      renderMode: 'richText',
      valueFormatter: (value) => numberLabel(value),
      confine: true,
    },
    legend: {
      type: fixed ? 'plain' : 'scroll',
      selectedMode: !fixed,
      top: 6,
      textStyle: { color: fg },
      pageTextStyle: { color: fg },
    },
    ...(polar
      ? {}
      : {
          grid: { top: 55, bottom: fixed ? 36 : 58, left: 52, right: 24 },
          xAxis: {
            ...axis,
            ...(p.labels && p.kind !== 'scatter'
              ? { type: 'category', data: p.labels }
              : { type: 'value', min: p.x?.[0], max: p.x?.[1] }),
          },
          yAxis: { ...axis, type: 'value', name: p.unit || '', min: p.y?.[0], max: p.y?.[1] },
          dataZoom: fixed
            ? []
            : [
                { type: 'inside', zoomOnMouseWheel: 'ctrl', moveOnMouseMove: true, filterMode: 'none' },
                { type: 'slider', height: 16, bottom: 6, showDetail: false, borderColor: line },
              ],
        }),
    series: p.series.map((l, i) => ({
      ...(p.kind !== 'bar' && seriesMark(p.kind, i, p.series.length, spec.type === 'function')),
      name: l.name,
      type: p.kind,
      ...(p.kind === 'bar' && p.stacked === true && p.series.length > 1 ? { stack: 'total' } : {}),
      data: l.data,
      ...(spec.type === 'function' ? { lineStyle: { width: 1.5 } } : {}),
      showSymbol: l.data.length < 32,
      symbolSize: p.kind === 'scatter' ? 9 : 6,
      barMaxWidth: 60,
      itemStyle:
        p.kind === 'bar' ? { borderRadius: [4, 4, 0, 0], ...seriesMark('bar', i, p.series.length) } : {},
    })),
  }
  if (p.kind === 'pie') {
    const notice = pieNotice(p, fixed ? [] : view.hidden)
    option.title = {
      text: notice,
      left: 'center',
      top: '51%',
      textStyle: { color: fg, fontSize: 14, fontWeight: 'normal' },
    }
    option.series = [
      {
        name: p.series[0].name,
        type: 'pie',
        center: ['50%', '55%'],
        radius: ['36%', '65%'],
        stillShowZeroSum: false,
        showEmptyCircle: false,
        label: { show: !notice, color: fg, formatter: '{b}  {d}%' },
        data: p.labels.map((name, i) => ({ name: String(name), value: p.series[0].data[i] })),
      },
    ]
  }
  if (p.kind === 'radar') {
    option.radar = {
      center: ['50%', '56%'],
      radius: '60%',
      axisName: { color: fg },
      indicator: p.labels.map((name, i) => ({
        name: String(name),
        max: Math.max(1, ...p.series.map((l) => l.data[i])) * 1.15,
      })),
    }
    option.series = [
      {
        type: 'radar',
        areaStyle: { opacity: 0.12 },
        data: p.series.map((l, i) => ({
          name: l.name,
          value: l.data,
          ...seriesMark(p.kind, i, p.series.length),
        })),
      },
    ]
  }
  // One series of categories has no competing series legend. Give bars
  // separate colors while retaining their category and value labels.
  if (
    p.kind === 'bar' &&
    fixed &&
    p.series.length === 1 &&
    p.labels.length <= colors.length &&
    p.series[0].name.length + (p.unit?.length || 0) <= 16
  ) {
    option.legend.show = false
    option.series[0].colorBy = 'data'
    option.yAxis.name = [p.series[0].name, p.unit].filter(Boolean).join(' · ')
    option.yAxis.nameLocation = 'end'
    option.yAxis.nameTextStyle = { align: 'left', color: fg }
  }
  if (shared && categories && p.kind === 'bar') {
    option.series[0].colorBy = 'data'
  }
  if (fixed) {
    root.style.pointerEvents = 'none'
    root.setAttribute('role', 'img')
    root.setAttribute('aria-label', spec.description || spec.title)
    for (const series of option.series) {
      series.silent = true
      series.emphasis = { disabled: true }
    }
  }
  const apply = () => {
    if (!fixed) {
      for (const z of option.dataZoom || []) {
        if (z.type === 'inside') z.disabled = !!viewport?.active
        if (view.zoom) [z.start, z.end] = view.zoom
      }
      if (view.hidden) option.legend.selected = Object.fromEntries(view.hidden.map((k) => [k, false]))
    }
    chart.setOption(option, { notMerge: true })
  }
  fitBars = p.kind === 'bar' ? barLayout(option, fg, p.orientation, fixed, apply) : null
  if (fitBars) fitBars()
  else apply()
  // In fullscreen the outer viewport owns pan and zoom. Keep the explicit
  // data-range slider and legend, and restore inline gestures on exit.
  if (viewport && !fixed && !polar)
    viewport.onChange = (disabled) => chart.setOption({ dataZoom: [{ disabled }] })
  syncView = () => {
    // The value axis may include zero, round its end points, or rescale
    // after a series is hidden. Raw sample bounds cannot reconstruct it.
    if (!fixed && p.kind === 'scatter') view.visibleX = plotBox().x
    else delete view.visibleX
    if (!fixed && p.kind === 'pie') {
      const text = pieNotice(p, view.hidden)
      if (text !== option.title.text) {
        option.title.text = text
        chart.setOption({ title: { text }, series: [{ label: { show: !text } }] })
      }
    }
  }
  syncView()
}
export function png() {
  if (chart.getZr().painter.getType() === 'svg') {
    return rasterize(chart.renderToSVGString({ useViewBox: true }), chart.getWidth(), chart.getHeight())
  }
  return chart.getDataURL({
    pixelRatio: Math.min(2, 4096 / chart.getWidth(), 4096 / chart.getHeight()),
    backgroundColor: getComputedStyle(document.body).backgroundColor,
  })
}

// Read the actual grid after ECharts has rounded the scale and applied dataZoom.
export function plotBox() {
  const grid = chart.getModel().getComponent('grid').coordinateSystem
  const { x: left, y: top, width, height } = grid.getRect()
  return {
    left,
    top,
    width,
    height,
    x: grid.getAxis('x').scale.getExtent(),
    y: grid.getAxis('y').scale.getExtent(),
  }
}
