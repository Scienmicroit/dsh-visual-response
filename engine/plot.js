import { numberLabel } from '../locale/format.js'
import { colorsFor } from './palette.js'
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
import { CanvasRenderer } from 'echarts/renderers'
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
  LabelLayout,
])
let chart, fitBars, syncView
// Keep the scale intact. Reserve space outside the grid at the signed end
// of every bar. Narrow columns can use their full height for rotated text.
function barLayout(option, fg) {
  const pen = document.createElement('canvas').getContext('2d')
  pen.font = '12px system-ui'
  const width = (text) => Math.ceil(pen.measureText(String(text)).width)
  const numbers = option.series.flatMap((s) => s.data)
  const widest = Math.max(...numbers.map((n) => width(numberLabel(n))))
  const negative = numbers.some((n) => n < 0)
  const positive = numbers.some((n) => n >= 0)
  const name = option.yAxis.name
  let size
  return () => {
    const w = chart.getWidth()
    const h = chart.getHeight()
    if (size === w + ',' + h) return
    size = w + ',' + h
    const slot = (w - option.grid.left - option.grid.right) / numbers.length
    const rotate = widest + 5 > slot * 0.8
    const gap = (rotate ? widest : 14) + 10
    const above = positive ? gap : 0
    const below = negative ? gap : 0
    const legend = option.legend.show !== false
    let rows = legend ? 1 : 0,
      x = 0
    if (legend)
      for (const s of option.series) {
        const span = width(s.name) + 40
        if (x && x + span > w - 12) {
          rows++
          x = 0
        }
        x += span
      }
    option.grid.top = Math.max(55, rows * 25 + (name ? 26 : 12) + above)
    option.grid.bottom = Math.max(36, below + 24)
    // If both signed extremes consume most of a short viewport, align all
    // values in a single strip below the categories, centered on their bars.
    const cramped = rotate && h - option.grid.top - option.grid.bottom < 75
    if (cramped) {
      option.grid.top = Math.max(45, rows * 25 + (name ? 34 : 12))
      option.grid.bottom = Math.max(36, widest + 30)
    }
    option.xAxis.axisLabel = { ...option.xAxis.axisLabel, margin: cramped ? 8 : Math.max(8, below) }
    if (name) {
      option.yAxis.nameGap = cramped ? 15 : Math.max(15, above)
      option.yAxis.nameTextStyle = { align: 'left', color: fg }
    }
    for (const s of option.series) {
      s.barCategoryGap = rotate ? '8%' : undefined
      s.label = {
        show: true,
        position: 'outside',
        color: fg,
        formatter: ({ value }) => numberLabel(value),
      }
      s.labelLayout = rotate
        ? ({ dataIndex, rect }) => ({
            rotate: 90,
            align: cramped || s.data[dataIndex] < 0 ? 'right' : 'left',
            verticalAlign: 'middle',
            ...(cramped ? { x: rect.x + rect.width / 2, y: h - widest - 4 } : {}),
          })
        : undefined
    }
    chart.setOption(option, { notMerge: true })
  }
}
export function plot({ root, dark, spec, view, changed, resized, colorFor = () => undefined }, p) {
  const fixed = spec.static === true
  if (!chart) {
    chart = ec.init(root, null, {
      renderer: 'canvas',
      devicePixelRatio: Math.min(2, window.devicePixelRatio || 1),
    })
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
      const previous = view.visibleX
      syncView?.()
      if (previous && view.visibleX && view.visibleX.some((x, i) => x !== previous[i])) changed()
      resized?.()
      fitBars?.()
    }).observe(root)
  }
  const fg = dark ? '#ccd6e2' : '#465264',
    line = dark ? '#37404b' : '#e7ebf0'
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
    textStyle: { fontFamily: 'system-ui', color: fg },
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
    series: p.series.map((l) => ({
      name: l.name,
      type: p.kind,
      data: l.data,
      ...(spec.type === 'function' ? { lineStyle: { width: 1.5 } } : {}),
      showSymbol: l.data.length < 32,
      symbolSize: p.kind === 'scatter' ? 9 : 6,
      barMaxWidth: 60,
      itemStyle: p.kind === 'bar' ? { borderRadius: [4, 4, 0, 0] } : {},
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
        data: p.series.map((l) => ({ name: l.name, value: l.data })),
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
  if (!fixed) {
    if (view.zoom) for (const z of option.dataZoom || []) [z.start, z.end] = view.zoom
    if (view.hidden) option.legend.selected = Object.fromEntries(view.hidden.map((k) => [k, false]))
  }
  fitBars =
    fixed && p.kind === 'bar' && p.labels.length * p.series.length <= 15 ? barLayout(option, fg) : null
  if (fitBars) fitBars()
  else chart.setOption(option, { notMerge: true })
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
