// A newly mounted or temporarily hidden frame can have a document but no
// SVG layout yet. Wait before using these measurements to route edges.
export async function waitForText() {
  await document.fonts.ready
  const ns = 'http://www.w3.org/2000/svg'
  const probe = document.createElementNS(ns, 'svg')
  const text = document.createElementNS(ns, 'text')
  text.textContent = '中A'
  probe.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none'
  probe.append(text)
  document.body.append(probe)
  try {
    for (let attempt = 0; attempt < 60; attempt++) {
      const box = text.getBBox()
      if (box.width && box.height) return
      await new Promise(requestAnimationFrame)
    }
    throw Error('图形区域暂时无法测量，请在窗口可见时重试。')
  } finally {
    probe.remove()
  }
}
