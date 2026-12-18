import { local } from '../locale/language.js'
// Only for allocating space before layout. Treat a CJK glyph as two narrow
// characters. The browser measures the rendered text for overflow separately.
export const textSpan = (text, unit = 8) =>
  String(text ?? '').replace(/[^\x00-\x7f]/gu, 'xx').length * unit

// The compact graph layout changes gaps and may even change direction.
// Take one measurement from the regular layout. Never feed the smaller
// result of a responsive redraw back into its own width.
export function sizeGraph(ctx, image, width) {
  const natural = Math.ceil(width)
  image.style.width = natural + 'px'
  if (ctx.root.clientWidth - 24 >= 520) ctx.preferredWidth ??= natural + 24
}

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
    throw Error(
      local(
        '图形区域暂时无法测量，请在窗口可见时重试。',
        'Could not measure the diagram. Try again when the window is visible.',
      ),
    )
  } finally {
    probe.remove()
  }
}
