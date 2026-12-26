// Render a self-contained SVG image. The sandbox has an opaque origin, so
// cloning the document into a second frame is neither needed nor permitted.
export async function png(chartImage) {
  await document.fonts.ready
  const root = document.querySelector('#root')
  const width = Math.min(3000, root.scrollWidth),
    // A checklist can be taller than a graph. Fit its full logical
    // height in the bounded bitmap so the last stages are still present.
    height = root.querySelector('.board, .drawing, .everyday, .trace-overview, .math-details')
      ? root.scrollHeight
      : Math.min(3000, root.scrollHeight)
  const fit = Math.min(1, 4096 / width, 4096 / height)
  const css = Array.from(document.head.querySelectorAll('style'), (el) => el.textContent).join('\n')
  const wrapper = document.createElement('div')
  wrapper.style.cssText =
    'width:' +
    width +
    'px;height:' +
    height +
    'px;color:' +
    getComputedStyle(root).color +
    ';font:14px/1.5 system-ui;display:grid;align-content:center'
  if (document.documentElement.classList.contains('dark')) wrapper.className = 'dark'
  wrapper.dataset.appearance = document.documentElement.dataset.appearance
  wrapper.style.fontFamily = getComputedStyle(root).fontFamily
  const style = document.createElement('style')
  style.textContent = css
  const copy = root.cloneNode(true)
  copy.querySelector('.inspect-drag')?.remove()
  const bar = copy.querySelector('.inspect-toolbar')
  if (bar) bar.style.visibility = 'hidden'
  copy.style.cssText =
    'display:grid;align-content:center;justify-items:stretch;overflow:visible;padding:12px;height:' +
    height +
    'px'
  // A cloned canvas loses its pixels. Reserve its original space above
  // the local panels and composite the ECharts bitmap under the translucent range marker.
  if (chartImage) {
    copy.querySelector('.function-canvas').replaceChildren()
    copy.style.display = 'block'
    copy.style.padding = '0'
  }
  wrapper.append(style, copy)
  const serialized = new XMLSerializer().serializeToString(wrapper)
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="' +
    width * fit +
    '" height="' +
    height * fit +
    '" viewBox="0 0 ' +
    width +
    ' ' +
    height +
    '"><foreignObject width="100%" height="100%">' +
    serialized +
    '</foreignObject></svg>'
  return rasterize(svg, width, height, chartImage)
}

export async function rasterize(svg, width, height, chartImage) {
  const img = new Image()
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
  await img.decode()
  const canvas = document.createElement('canvas')
  const scale = Math.min(2, 4096 / width, 4096 / height)
  canvas.width = width * scale
  canvas.height = height * scale
  const context = canvas.getContext('2d')
  context.fillStyle = getComputedStyle(document.body).backgroundColor
  context.fillRect(0, 0, canvas.width, canvas.height)
  if (chartImage) {
    const primary = new Image()
    primary.src = chartImage
    await primary.decode()
    context.drawImage(
      primary,
      0,
      0,
      canvas.width,
      document.querySelector('#root .function-primary').offsetHeight * scale,
    )
  }
  context.drawImage(img, 0, 0, canvas.width, canvas.height)
  return canvas.toDataURL()
}
