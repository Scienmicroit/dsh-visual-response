import { local } from '../locale/language.js'
import { waitForText } from './measure.js'
import { quoteLabels, diagramBudget } from '../ui/mermaid.js'
import { captureComparisons, comparisonsMatch } from './diagram-check.js'
import { plainDiagramLabel } from '../ui/diagram-labels.js'
import { decisionTree, wantsDecisionTree } from './decision-tree.js'
import { finishJunctions, sharedLinks } from './flow-routing.js'
export { png } from './snapshot.js'

// Background, outline and text. Keep the shape and label as independent cues.
const light = {
  blue: ['#eef5ff', '#75a2eb', '#204e90'],
  teal: ['#e3f7f1', '#47ac96', '#086556'],
  gold: ['#fff4d9', '#dfa23e', '#84490a'],
  rose: ['#ffefef', '#e58183', '#9d333e'],
  violet: ['#f2efff', '#9b8ce0', '#58439e'],
}
const night = {
  blue: ['#1c314d', '#648fcd', '#bedaff'],
  teal: ['#123933', '#47ae98', '#a2eedb'],
  gold: ['#40321b', '#cb9845', '#ffdb95'],
  rose: ['#43252e', '#db7984', '#ffbec2'],
  violet: ['#322b50', '#9686db', '#d7ccff'],
}
const series = ['blue', 'violet', 'teal', 'gold', 'rose']
function paint(el, fill, stroke) {
  if (!el) return
  el.style.setProperty('fill', fill, 'important')
  if (stroke) {
    el.style.setProperty('stroke', stroke, 'important')
    el.style.setProperty('stroke-width', '1.4px', 'important')
  }
}
function round(rect, radius) {
  if (rect?.localName !== 'rect' || Number(rect.getAttribute('rx')) > 0) return
  rect.setAttribute('rx', radius)
  rect.setAttribute('ry', radius)
}
function tone(text) {
  if (/没有|无需|不阻塞|无异常|无错误|未完成/.test(text)) return
  if (/死锁|失败|异常|错误|拒绝|\b(error|fail(?:ed)?|denied)\b/i.test(text)) return 'rose'
  if (/成功|唤醒|继续执行|完成|获得许可|\bsuccess\b/i.test(text)) return 'teal'
  if (/阻塞|进入等待|\bblocked\b/i.test(text)) return 'rose'
}
function keyed(color, bg, defaults) {
  return color ? ['color-mix(in srgb, ' + color + ' 10%, ' + bg + ')', color, color] : defaults
}
function flow(svg, colors, colorFor, bg) {
  const nodes = svg.querySelectorAll('g.node')
  let cardIndex = 0
  const cards = ['blue', 'teal', 'violet', 'gold']
  const compare = !svg.querySelector('path.flowchart-link')
  for (const [i, group] of svg.querySelectorAll('g.cluster').entries()) {
    const [fill, stroke, ink] = colors[series[i % series.length]]
    const rect = group.querySelector(':scope > rect')
    paint(rect, fill, stroke)
    round(rect, 14)
    if (rect) rect.style.fillOpacity = '.42'
    paint(group.querySelector('text'), ink)
  }
  for (const [i, node] of nodes.entries()) {
    const shape = node.querySelector('.label-container')
    const label = node.querySelector('text')
    if (!shape || !label || shape.style.fill || !node.classList.contains('default')) continue
    const text = label.textContent.trim()
    const rows = label.querySelectorAll('.row')
    const first = rows[0]?.textContent || text
    const decision =
      shape.localName === 'polygon' &&
      shape.points.length === 4 &&
      shape.points[0].y === 0 &&
      shape.points[1].y < 0
    // Automatic wrapping can move a status word onto a later line.
    let kind = tone(/若|如果|条件/.test(text) ? first : text)
    if (decision) kind = 'gold'
    else if (/^(开始|结束|调用|start\b|end\b)/i.test(first)) kind = 'violet'
    else if (!kind && (compare || rows.length > 1)) kind = cards[cardIndex++ % cards.length]
    else if (!kind && shape.localName !== 'rect') kind = 'teal'
    else if (!kind) kind = i === 0 ? 'violet' : 'blue'
    const [fill, stroke, ink] = keyed(colorFor(text) ?? colorFor(first), bg, colors[kind])
    paint(shape, fill, stroke)
    round(shape, 9)
    paint(label, ink)
    for (const part of rows[0]?.querySelectorAll('.text-inner-tspan') || [])
      part.style.fontWeight = '600'
  }
  // Mermaid places edge text on top of the path. Give it an opaque backing
  // so lines cannot strike through short branch labels or Chinese text.
  for (const label of svg.querySelectorAll('.edgeLabel')) {
    const rect = label.querySelector('rect.background')
    const text = label.querySelector('text')
    if (!rect || !text?.textContent.trim()) continue
    const [fill, stroke, ink] =
      colors[/^(是|yes|true)$/i.test(text.textContent.trim()) ? 'violet' : 'blue']
    paint(rect, fill, stroke)
    rect.style.opacity = '1'
    rect.style.fillOpacity = '1'
    const x = Number(rect.getAttribute('x'))
    rect.setAttribute('x', x - 6)
    rect.setAttribute('width', Number(rect.getAttribute('width')) + 12)
    round(rect, 10)
    paint(text, ink)
  }
}
function sequence(svg, colors, background, colorFor) {
  const participants = [...svg.querySelectorAll('[data-et="participant"]')].sort(
    (a, b) =>
      Number(a.querySelector('rect')?.getAttribute('x')) -
      Number(b.querySelector('rect')?.getAttribute('x')),
  )
  const actors = new Map()
  for (const group of participants) {
    const id = group.dataset.id
    if (!actors.has(id)) {
      const name = group.querySelector('text.actor')?.textContent.trim()
      actors.set(
        id,
        keyed(colorFor(name) ?? colorFor(id), background, colors[series[actors.size % series.length]]),
      )
    }
    const [fill, stroke, ink] = actors.get(id)
    const rect = group.querySelector('rect.actor')
    if (rect) {
      paint(rect, fill, stroke)
      rect.setAttribute('rx', 9)
      rect.setAttribute('ry', 9)
    }
    for (const text of group.querySelectorAll('text.actor, text.actor tspan')) {
      paint(text, ink)
      text.style.fontWeight = '600'
    }
  }
  for (const line of svg.querySelectorAll('line.actor-line')) {
    const color = actors.get(line.dataset.id)
    if (color) paint(line, 'none', color[1])
    line.style.strokeDasharray = '4 5'
    line.style.opacity = '.62'
  }
  // Multi-participant notes can be sized by the distance between actors,
  // even when the final CJK label is wider. Measure in mounted SVG units.
  const view = svg.viewBox.baseVal
  let left = view.x
  let right = view.x + view.width
  for (const group of svg.querySelectorAll('[data-et="note"]')) {
    const [fill, stroke, ink] = colors[tone(group.textContent) || 'gold']
    const rect = group.querySelector('rect.note')
    paint(rect, fill, stroke)
    round(rect, 7)
    for (const text of group.querySelectorAll('text.noteText, text.noteText tspan')) paint(text, ink)
    if (!rect) continue
    let x = rect.x.baseVal.value
    let end = x + rect.width.baseVal.value
    const rows = [...group.querySelectorAll('text.noteText')].map((label) => ({
      label,
      box: label.getBBox(),
    }))
    for (const { box } of rows) {
      if (!box.width) continue
      x = Math.min(x, box.x - 12)
      end = Math.max(end, box.x + box.width + 12)
    }
    // Mermaid stacks <br/> lines with no leading. Share the spare vertical
    // padding between the rows without moving any arrows or changing the text.
    if (rows.length > 1) {
      const spare = rect.height.baseVal.value - rows.reduce((sum, r) => sum + r.box.height, 0)
      const gap = Math.max(0, Math.min(4, (spare - 16) / (rows.length - 1)))
      let top = rect.y.baseVal.value + (spare - gap * (rows.length - 1)) / 2
      for (const { label, box } of rows) {
        label.setAttribute('y', Number(label.getAttribute('y')) + top - box.y)
        top += box.height + gap
      }
    }
    rect.setAttribute('x', x)
    rect.setAttribute('width', end - x)
    left = Math.min(left, x - 10)
    right = Math.max(right, end + 10)
  }
  if (view.width && right - left > view.width) {
    svg.setAttribute('viewBox', [left, view.y, right - left, view.height].join(' '))
    svg.style.maxWidth = right - left + 'px'
  }
  // Each line is a sibling; only the last is immediately followed by the arrow.
  let color
  for (const text of [...svg.querySelectorAll('.messageText')].reverse()) {
    const next = text.nextElementSibling
    if (!next?.classList.contains('messageText')) color = actors.get(next?.dataset.from)
    if (color) paint(text, color[2])
    text.style.paintOrder = 'stroke'
    text.style.stroke = background
    text.style.strokeWidth = '5px'
    text.style.strokeLinejoin = 'round'
  }
}
function mermaidTree(ctx, db) {
  const links = db.getEdges()
  if (db.getSubGraphs().length || links.defaultStyle || links.defaultInterpolate) return
  // Only take plain labels and links. Let Mermaid handle authored markup,
  // special arrowheads, styled routes and group boundaries as before.
  const label = (text) => plainDiagramLabel(text.replace(/<br\s*\/?>/gi, '\n')).replaceAll('&amp;', '&')
  const nodes = [],
    edges = []
  for (const n of db.getVertices().values()) {
    if (n.labelType === 'markdown' || !n.text || n.icon || n.img) return
    const styles = [...n.classes.flatMap((c) => db.getClasses().get(c)?.styles || []), ...n.styles]
    const stroke = styles.findLast((s) => /^stroke:\s*#[0-9a-f]{6}$/i.test(s))
    nodes.push({ id: n.id, domId: n.domId, label: label(n.text), ink: stroke?.slice(-7) })
  }
  for (const e of links) {
    if (
      !['arrow_point', 'arrow_open'].includes(e.type) ||
      e.stroke !== 'normal' ||
      e.labelType === 'markdown' ||
      e.style ||
      e.classes?.length ||
      e.animate ||
      e.interpolate
    )
      return
    edges.push({ id: e.id, from: e.start, to: e.end, label: label(e.text || '') })
  }
  return decisionTree(ctx, { direction: db.getDirection(), nodes, edges })
}

export async function render(ctx) {
  // A timer cannot interrupt synchronous DOM layout. Guard the parsed graph
  // first, then stop between stages and never install a late result.
  const deadline = performance.now() + 6000
  let timer,
    expired = false
  const timeout = () =>
    Error(local('关系图布局超时，请拆成较小的图。', 'Diagram layout timed out. Split the diagram.'))
  function check() {
    if (expired || performance.now() >= deadline) throw timeout()
  }
  try {
    await Promise.race([
      drawDiagram(ctx, check),
      new Promise((_, reject) => {
        timer = setTimeout(() => {
          expired = true
          reject(timeout())
        }, 6000)
      }),
    ])
  } finally {
    clearTimeout(timer)
  }
}
async function drawDiagram(ctx, check) {
  const { root, spec, dark, colorFor } = ctx
  await waitForText()
  const colors = dark ? night : light
  const bg = dark ? '#161b22' : '#ffffff'
  const line = dark ? '#a2afc4' : '#61748b'
  const font = 'system-ui, sans-serif'
  const flowchart = /^\s*(?:graph|flowchart)\s/.test(spec.content)
  const isSequence = /^\s*sequenceDiagram\b/.test(spec.content)
  const options = {
    startOnLoad: false,
    securityLevel: 'strict',
    // Mermaid's root setting takes precedence over the flowchart option.
    // Native SVG tspans keep multiline labels valid XML and work in PNG.
    htmlLabels: false,
    theme: dark ? 'dark' : flowchart || isSequence ? 'base' : 'neutral',
    ...(flowchart || isSequence
      ? {
          look: 'classic',
          fontFamily: font,
          themeVariables: {
            fontFamily: font,
            fontSize: '15px',
            background: bg,
            lineColor: line,
            signalColor: line,
            primaryColor: colors.blue[0],
            primaryTextColor: colors.blue[2],
            primaryBorderColor: colors.blue[1],
            edgeLabelBackground: bg,
          },
          flowchart: {
            minNodeWidth: 48,
            nodeSpacing: 36,
            rankSpacing: 42,
            padding: 12,
            diagramPadding: 14,
            wrappingWidth: 260,
          },
          layered: { lineHops: 'gap' },
          sequence: {
            mirrorActors: false,
            width: 130,
            height: 44,
            actorMargin: 50,
            messageMargin: 30,
            noteMargin: 14,
            diagramMarginX: 18,
            diagramMarginY: 14,
            actorFontSize: 15,
            noteFontSize: 14,
            messageFontSize: 15,
          },
        }
      : {}),
    maxEdges: 250,
    maxTextSize: 12000,
    suppressErrorRendering: true,
  }
  let source = spec.content
  // Mermaid stacks disconnected LR nodes vertically. For plain comparisons,
  // use a single horizontal row in the order supplied, without adding edges.
  if (
    root.clientWidth >= 600 &&
    source.trim().split('\n').length <= 5 &&
    /^\s*(?:graph|flowchart) +LR\s*$/m.test(source) &&
    source
      .trim()
      .split('\n')
      .slice(1)
      .every((line) => /^\s*\w+\["[^"]+"\]\s*;?\s*$/.test(line))
  )
    source = source.replace(/^(\s*(?:graph|flowchart) +)LR/, '$1TB')
  async function layout(text) {
    check()
    const complex = () =>
      Error(local('关系图过于复杂，请分图展示。', 'Diagram too complex. Split into smaller diagrams.'))
    if (!diagramBudget(text)) throw complex()
    window.mermaid.initialize(options)
    const parsed = await window.mermaid.mermaidAPI.getDiagramFromText(text)
    check()
    if (!diagramBudget(text, parsed.db)) throw complex()
    // render() parses again and can reset the diagram database.
    const expected = flowchart ? captureComparisons(parsed.db) : null
    if (flowchart && wantsDecisionTree(spec)) {
      const tree = mermaidTree(ctx, parsed.db)
      if (tree) return { tree, expected, links: [] }
    }
    const links = flowchart ? sharedLinks(parsed.db) : []
    if (links.length) {
      // Preserve branch declaration order when it doesn't add crossings.
      window.mermaid.initialize({
        ...options,
        elk: { mergeEdges: true, considerModelOrder: 'PREFER_EDGES' },
      })
    }
    const result = await window.mermaid.render('visualDiagram', text)
    check()
    if (result.svg.length > 2000000) throw complex()
    return { svg: result.svg, expected, links }
  }
  const { svg, tree, expected, links } = await layout(source).catch((error) => {
    // Only retry unquoted rectangular labels containing function calls.
    // Leave shape syntax such as A[(db)] and all links untouched.
    if (!flowchart || !/parse error/i.test(error.message)) throw error
    const quoted = quoteLabels(source)
    if (quoted === source) throw error
    return layout(quoted)
  })
  const chart = tree || importDiagram(svg)
  if (chart.classList.contains('flowchart')) flow(chart, colors, colorFor, bg)
  if (expected?.size && !comparisonsMatch(expected, chart)) {
    throw Error(
      local(
        '流程图中的比较符号与原文不一致，已停止显示。请查看源码核对条件。',
        'Comparison operators changed during rendering. Diagram hidden. Check the source for the original conditions.',
      ),
    )
  }
  check()
  root.replaceChildren(chart)
  if (links.length) finishJunctions(chart, links)
  if (chart.getAttribute('aria-roledescription') === 'sequence') sequence(chart, colors, bg, colorFor)
  // Use the final SVG after note expansion. A percentage width would simply
  // report the chat column and a narrow viewport must not become a permanent cap.
  const width = chart.viewBox.baseVal.width
  if (tree) chart.style.maxWidth = width + 'px'
  if (width > 0) ctx.preferredWidth = width + 24
}

function importDiagram(svg) {
  const doc = new DOMParser().parseFromString(svg, 'image/svg+xml')
  if (doc.querySelector('parsererror')) throw Error(local('图形解析失败', 'Could not parse diagram'))
  if (doc.querySelectorAll('*').length > 8000)
    throw Error(local('关系图元素过多。', 'Too many diagram elements.'))
  for (const el of doc.querySelectorAll(
    'script,iframe,object,embed,image,a,animate,set,animateMotion,animateColor,animateTransform,foreignObject',
  ))
    el.remove()
  for (const el of doc.querySelectorAll('*'))
    for (const attr of el.getAttributeNames()) if (/^on|href$/i.test(attr)) el.removeAttribute(attr)
  return document.importNode(doc.documentElement, true)
}
