import { controlIcon } from './control-icon.js'
import { inlineHeight, maxFrameWidth, maxInlineHeight } from './budget.js'
import { local } from '../locale/language.js'
import './language.js'
import { viewport } from './viewport.js'
import { auditLayout } from './svg-audit.js'
import { fitSvgBounds } from './svg-bounds.js'
import { namedColors } from './palette.js'
import { layoutGuard } from './layout.js'
import { vectorRoot, vectorSnapshot, maxVectorLength } from './vector.js'
import { render, png } from 'renderer'
import { ExpressionError, restoreDetail } from '../math.js'
import { progress } from '../timeline.js'
const { spec, dark, token, draft, initial, bindings, standalone } = JSON.parse(
  document.querySelector('#payload').textContent,
)
const $ = (s) => document.querySelector(s)
const root = $('#root'),
  controls = $('#controls')
document.documentElement.classList.toggle('dark', dark)
document.body.dataset.kind = spec.type
const autoStyle = ['function', 'formula', 'table'].includes(spec.type)
  ? 'academic'
  : ['board', 'chart'].includes(spec.type)
    ? 'infographic'
    : 'textbook'
document.documentElement.dataset.appearance =
  spec.appearance === 'auto' ? autoStyle : spec.appearance || 'default'
// Only chart content can differ from the language of the player.
if (spec.language) root.lang = spec.language
const lesson = spec.type === 'lesson' ? JSON.parse(spec.content) : null
const ctx = {
  spec,
  draft,
  root,
  dark,
  colorFor: namedColors(spec, dark, bindings),
  fitPage,
  state: {},
  frame: 0,
  update,
  lesson,
  draw,
  pause,
}
const restored = initial?.state || {}
const validVector = (v, n) =>
  Array.isArray(v) && v.length === n && v.every((x) => Number.isFinite(x) && Math.abs(x) < 1e6)
ctx.view = {}
if (!spec.static && initial?.view?.detail) {
  const p = lesson ?? (spec.type === 'function' ? JSON.parse(spec.content) : null)
  const detail = restoreDetail(p, initial.view.detail)
  if (detail) ctx.view.detail = detail
}
if (validVector(initial?.view?.camera, 6)) ctx.view.camera = initial.view.camera
const zoom = initial?.view?.zoom
if (validVector(zoom, 2) && zoom[0] >= 0 && zoom[1] <= 100 && zoom[0] < zoom[1]) ctx.view.zoom = zoom
if (
  Array.isArray(initial?.view?.hidden) &&
  initial.view.hidden.length <= 3000 &&
  initial.view.hidden.every((x) => typeof x === 'string' && x.length <= 100)
)
  ctx.view.hidden = initial.view.hidden
ctx.changed = publish
const inputs = new Map()
const send = (event, data, request) => parent.postMessage({ token, event, data, request }, '*')
if (spec.type === 'board' && !draft && !standalone && !spec.static && parent !== window)
  ctx.exportCSV = (csv) => send('csv', csv)
if (
  lesson?.kind === 'quiz' &&
  lesson.grading === 'chat' &&
  !draft &&
  !spec.static &&
  !standalone &&
  parent !== window
) {
  ctx.group = { waiting: true }
  ctx.sendChoice = (i) => send(ctx.group.batch ? 'quizPick' : 'quizChoice', i)
  ctx.submitQuiz = () => send('quizSubmit')
}
ctx.grade = (correct, frame = ctx.frame) => {
  if (!draft && parent !== window) send('grade', { correct, frame })
}
const stage = $('.stage')
const magnifier = draft ? null : viewport(stage, root, (data) => send('zoom', data))
ctx.viewport = magnifier
const footer = $('body > .panel > footer')
const detailPlot =
  !draft && spec.type === 'function' && (!spec.static || !!JSON.parse(spec.content).detail)
if (detailPlot) root.classList.add('function-detail')
const intrinsic =
  detailPlot ||
  ['board', 'drawing', 'lesson', 'interactive', 'diagram', 'formula', 'svg'].includes(spec.type)
// Standalone exports and fullscreen have a bounded viewport. In the conversation
// the host can grow, so never feed its old height back into the measurement.
// A synchronous lesson can finish before the host's iframe load event. Use
// the embedded layout from the first draw, even before the first mode sync.
let inline = standalone === false && parent !== window
let zoomWidth = 0
let requestedHeight = 0
let requestedWidth = 0
let readyPending = false

const guard = layoutGuard(root, footer, spec.type)
let dirty = true,
  measuredWidth = -1
function fitPage() {
  if (!stage.clientWidth || !innerHeight) return
  if (stage.clientWidth !== measuredWidth) {
    measuredWidth = stage.clientWidth
    dirty = true
  }
  if (dirty && ['svg', 'interactive', 'diagram', 'drawing'].includes(spec.type)) {
    fitSvgBounds(root)
    if (!draft && !recovered && root.hasChildNodes()) {
      // An optional audit must never invalidate a usable figure.
      try {
        send('layoutWarning', auditLayout(root, spec.type, dark))
      } catch {
        send('layoutWarning', false)
      }
    }
  }
  guard(dirty)
  dirty = false
  const width = stage.clientWidth
  // Some renderers only know their intrinsic width after fonts or graph
  // layout are ready. Never infer it from the current (possibly narrow) frame.
  if (inline && !draft && ctx.preferredWidth && ctx.preferredWidth !== requestedWidth) {
    requestedWidth = ctx.preferredWidth
    send('width', Math.ceil(requestedWidth))
  }
  const controlsHeight = footer.offsetHeight
  const errorHeight = $('#error').offsetHeight
  const available = Math.max(0, innerHeight - errorHeight)
  const panelScale = Math.min(
    1,
    width / footer.scrollWidth,
    inline ? 1 : (available * 0.5) / controlsHeight,
  )
  const panelHeight = Math.ceil(controlsHeight * panelScale)
  footer.parentElement.style.height = panelHeight + 'px'
  footer.style.transform = fitTransform(
    footer.scrollWidth,
    controlsHeight,
    width,
    panelHeight,
    panelScale,
  )

  // Fixed-height plots need room for controls, including wrapped labels.
  let contentHeight = spec.height || 376
  if (intrinsic || zoomWidth) {
    // Use the layout box while a plot is waiting for its resize callback.
    const w = Math.max(1, intrinsic ? root.scrollWidth : root.clientWidth)
    const h = Math.max(1, intrinsic ? root.scrollHeight : root.clientHeight)
    const naturalScale = Math.min(1, width / w)
    const fitHeight = stage.clientHeight / h
    // Fullscreen opens with the entire figure visible, even for very tall
    // diagrams. Only inline and standalone views need the height budget.
    const scroll =
      !zoomWidth && Math.ceil(h * naturalScale) + panelHeight + errorHeight > maxInlineHeight
    stage.classList.toggle('scrollable', scroll)
    if (zoomWidth && magnifier) magnifier.layout(w, h)
    else {
      // A vertical scrollbar may have changed the available width.
      const scale = inline || scroll ? naturalScale : Math.min(naturalScale, fitHeight)
      contentHeight = Math.ceil(h * scale)
      root.style.transform = fitTransform(
        w,
        h,
        stage.clientWidth,
        inline || scroll ? contentHeight : stage.clientHeight,
        scale,
      )
    }
  }
  // Fixed-height plots skip intrinsic sizing when returning to the conversation.
  const region = zoomWidth
    ? spec.title
    : stage.classList.contains('scrollable')
      ? local('长图，可上下滚动', 'Long figure, scroll vertically')
      : null
  if (stage.getAttribute('aria-label') !== region) {
    if (region) {
      stage.tabIndex = 0
      stage.setAttribute('role', 'region')
      stage.setAttribute('aria-label', region)
    } else {
      stage.removeAttribute('tabindex')
      stage.removeAttribute('role')
      stage.removeAttribute('aria-label')
    }
  }
  const wanted = inlineHeight(contentHeight + panelHeight + errorHeight)
  if (inline && (root.hasChildNodes() || errorHeight) && wanted !== requestedHeight) {
    requestedHeight = wanted
    send('size', wanted)
  }
  // During srcdoc parsing the stage may still have zero width. In that case
  // keep the loading cover until the first successful sizing pass on resize
  // or host sync. This also handles tabs restored while they are hidden.
  if (readyPending) {
    readyPending = false
    send('ready')
  }
}
function fitTransform(w, h, width, height, scale) {
  if (scale === 1 && width === w && height === h) return 'none'
  const x = (width - w * scale) / 2
  const y = (height - h * scale) / 2
  return 'translate(' + x + 'px,' + y + 'px) scale(' + scale + ')'
}
const layout = new ResizeObserver(fitPage)
layout.observe(document.body)
layout.observe(footer)
if (intrinsic) layout.observe(root)
document.fonts.addEventListener('loadingdone', () => {
  dirty = true
  fitPage()
})
let total = spec.frames || (render.setup?.(ctx, restored, controls) ? 1 : 0),
  syncLength
let recovered = false,
  busy = false,
  again = false,
  timer,
  speed = [0.5, 1, 2, 4].includes(initial?.speed) ? initial.speed : 1,
  last = -1
let pendingQuestion = false
function describe() {
  pendingQuestion = false
  publish()
  const text =
    ctx.summary ||
    (['board', 'drawing', 'interactive', 'lesson', 'svg', 'diagram'].includes(spec.type)
      ? root.innerText
      : '')
  send('summary', text.slice(0, 600))
}
function visibleText() {
  // The DOM text walker skips task buttons and editable amounts.
  if ((ctx.taskPlan || ['plan', 'decision', 'budget'].includes(lesson?.kind)) && ctx.summary)
    return ctx.summary.slice(0, 16000)
  if (
    !['interactive', 'svg', 'diagram', 'lesson', 'surface'].includes(spec.type) ||
    ['quiz', 'quizSet'].includes(lesson?.kind)
  )
    return ''
  const result = []
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  let size = 0
  for (let n = walker.nextNode(); n && size < 16000; n = walker.nextNode()) {
    const value = n.textContent.trim()
    const el = n.parentElement
    if (
      !value ||
      el.closest('script,style,button,select,defs,textarea,[hidden],[aria-hidden=true],.katex-html') ||
      !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })
    )
      continue
    result.push(value)
    size += value.length
  }
  return (result.join(' · ') || ctx.summary || '').slice(0, 16000)
}
// A card can change its contents between steps. Ignore SVG control icons.
function renderMode() {
  if (spec.type === 'surface') return 'WebGL'
  if (spec.type === 'formula') return 'KaTeX'
  if (vectorRoot(root)) return 'SVG'
  const canvas = root.querySelector('canvas')
  if (canvas && !root.querySelector('.inspect-toolbar, .math-details')) return 'Canvas'
  const html = root.querySelector('svg:not(.vr-glyph)') ? 'HTML + SVG' : 'HTML'
  return canvas ? 'Canvas + ' + html : html
}

// Drawing stays synchronous. Only skip redundant text walks during autoplay.
let lastPublished = -Infinity,
  scrubbing = false
function publish() {
  if (draft || parent === window) return
  const playing = timer != null && ctx.frame < total - 1
  if (playing && performance.now() - lastPublished < 200) return
  lastPublished = performance.now()
  send('state', {
    renderMode: renderMode(),
    moving: playing || scrubbing,
    state: ctx.state,
    frame: ctx.frame,
    total,
    speed,
    view: ctx.view,
    visible: visibleText(),
  })
}
function pause() {
  const active = timer != null
  clearTimeout(timer)
  timer = null
  if (active && !busy && !recovered) publish()
  if ($('#play')) $('#play').textContent = local('播放', 'Play')
}
function report(error) {
  pause()
  readyPending = false
  pendingQuestion = false
  recovered = true
  const label =
    error instanceof ExpressionError
      ? local('表达式错误', 'Expression error')
      : local('绘制失败', 'Rendering failed')
  const message = label + ' · ' + String(error?.message || error).slice(0, 400)
  $('#error').textContent = message
  send('failure', message)
}
let changedControl, unchangedControl, reportedControl
async function draw() {
  if (busy) {
    again = true
    return
  }
  busy = true
  const control = changedControl
  changedControl = undefined
  try {
    $('#error').textContent = ''
    ctx.layoutUnchanged = false
    const pending = render(ctx)
    // Finish synchronous lessons and send state in the same turn, even on
    // a quick tab switch. Diagram/rendering libraries may return promises.
    if (pending?.then) await pending
    if (spec.type === 'interactive' && !draft && !again) {
      // A conditional program may use a control only on a later step.
      const unchanged = ctx.layoutUnchanged && ctx.frame === last ? control : undefined
      const warning = unchanged === unchangedControl ? unchanged : undefined
      if (warning !== reportedControl) {
        reportedControl = warning
        send('unchangedControl', warning)
      }
      unchangedControl = unchanged
    }
    const length = Number(root.firstElementChild?.dataset.frames)
    if (syncLength && Number.isInteger(length) && length > 0 && length <= 3600 && total !== length)
      syncLength(length)
    if (last < 0 || recovered) readyPending = true
    recovered = false
    last = ctx.frame
    if (!again) {
      if (pendingQuestion) describe()
      else publish()
    }
  } catch (e) {
    report(e)
  } finally {
    dirty ||= !ctx.layoutUnchanged || recovered
    fitPage()
    busy = false
    if (again) {
      again = false
      requestAnimationFrame(draw)
    }
  }
}
function update(key, value) {
  const input = inputs.get(key)
  if (!input || !Number.isFinite(value)) return
  input.value = value
  input.dispatchEvent(new Event('input'))
}
function roll(el, value) {
  const before = el.textContent,
    next = String(value)
  el.textContent = next
  if (before.length !== next.length || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const direction = Number(next) > Number(before) ? 1 : -1
  el.replaceChildren(
    ...Array.from(next, (c, i) => {
      const digit = document.createElement('span')
      digit.textContent = c
      if (c !== before[i])
        digit.animate(
          [
            { transform: 'translateY(' + direction * 65 + '%)', opacity: 0.1, filter: 'blur(2px)' },
            { transform: 'translateY(' + direction * -9 + '%)', offset: 0.8 },
            { transform: 'none', opacity: 1, filter: 'none' },
          ],
          { duration: 210, delay: i * 12, easing: 'ease-out' },
        )
      return digit
    }),
  )
}
for (const c of spec.controls || []) {
  const label = document.createElement('label'),
    range = document.createElement('input'),
    out = document.createElement('output')
  Object.assign(range, {
    type: 'range',
    min: c.min,
    max: c.max,
    step: c.step,
    value: Number.isFinite(restored[c.key]) ? restored[c.key] : c.value,
  })
  range.setAttribute('aria-label', c.label)
  label.append(c.label, range, out)
  inputs.set(c.key, range)
  out.value = range.value
  ctx.state[c.key] = Number(range.value)
  range.oninput = () => {
    if (ctx.state[c.key] !== Number(range.value)) changedControl = c.key
    ctx.state[c.key] = Number(range.value)
    roll(out, range.value)
    draw()
  }
  controls.append(label)
}
if (spec.numbers && !spec.static) {
  const form = document.createElement('div')
  form.innerHTML = local(
    '<label>初始数组<input aria-label="初始数组" type="text" maxlength="500" spellcheck="false"><button>应用</button></label>',
    '<label>Initial array<input aria-label="Initial array" type="text" maxlength="500" spellcheck="false"><button>Apply</button></label>',
  )
  const field = form.querySelector('input')
  const nums = restored.numbers
  ctx.state.numbers =
    Array.isArray(nums) &&
    nums.length >= 1 &&
    nums.length <= 50 &&
    (lesson?.kind !== 'radix' || nums.every(Number.isSafeInteger)) &&
    nums.every((n) => Number.isFinite(n) && Math.abs(n) <= 1e12)
      ? nums
      : spec.numbers
  field.value = ctx.state.numbers.join(', ')
  field.oninput = () => field.setCustomValidity('')
  field.onkeydown = (e) => {
    if (e.key === 'Enter') applyNumbers(e)
  }
  form.querySelector('button').onclick = applyNumbers
  function applyNumbers(e) {
    e.preventDefault()
    const values = field.value
      .trim()
      .split(/[,，\s]+/)
      .filter(Boolean)
      .map(Number)
    if (
      !values.length ||
      values.length > 50 ||
      (lesson?.kind === 'radix' && !values.every(Number.isSafeInteger)) ||
      values.some((n) => !Number.isFinite(n) || Math.abs(n) > 1e12)
    ) {
      field.setCustomValidity(
        lesson?.kind === 'radix'
          ? local('基数排序需要 1 至 50 个整数。', 'Radix sort requires 1 to 50 integers.')
          : local(
              '请输入 1 至 50 个以逗号或空格分隔的数字。',
              'Enter 1 to 50 numbers separated by spaces or commas.',
            ),
      )
      field.reportValidity()
      return
    }
    ctx.state.numbers = values
    if (total) {
      $('#seek').value = 0
      $('#seek').dispatchEvent(new Event('input'))
    } else draw()
  }
  controls.append(form)
}
function finishDrag() {
  if (!scrubbing) return
  scrubbing = false
  if (!busy && !recovered) publish()
}
document.addEventListener(
  'input',
  (e) => {
    if (e.target.type === 'range') scrubbing = true
  },
  true,
)
for (const event of ['change', 'pointercancel', 'focusout']) document.addEventListener(event, finishDrag)
if (total) {
  const seek = $('#seek'),
    play = $('#play')
  if (lesson && spec.numbers) $('#counter').classList.add('sort-counter')
  $('#prev').append(controlIcon('left'))
  $('#next').append(controlIcon('right'))
  $('#prev').setAttribute('aria-label', local('上一步', 'Previous step'))
  $('#next').setAttribute('aria-label', local('下一步', 'Next step'))
  $('#speed').setAttribute('aria-label', local('速度', 'Speed'))
  seek.setAttribute('aria-label', local('播放进度', 'Playback progress'))
  play.textContent = local('播放', 'Play')
  seek.max = total - 1
  const show = (value) => {
    ctx.frame = Math.max(0, Math.min(total - 1, value))
    seek.value = ctx.frame
    const position = progress(lesson?.kind, ctx.frame, total)
    $('#counter').textContent = position || ctx.frame + 1 + ' / ' + total
    seek.setAttribute(
      'aria-valuetext',
      position ||
        local('播放第 ', 'Step ') +
          (ctx.frame + 1) +
          local(' 步，共 ', ' of ') +
          total +
          local(' 步', ''),
    )
  }
  syncLength = (n) => {
    $('#timeline').hidden = n <= 1
    total = n
    seek.max = n - 1
    show(ctx.frame)
  }
  const savedFrame =
    Number.isInteger(initial?.frame) && initial.frame >= 0 && initial.frame < 3600 ? initial.frame : 0
  if (lesson || spec.numbers)
    total =
      Number.isInteger(initial?.total) && initial.total > 0 && initial.total <= 3600
        ? initial.total
        : total
  syncLength(total)
  show(savedFrame)
  $('#speed').value = speed === 0.5 ? '.5' : String(speed)
  const step = (n) => {
    pause()
    ctx.beforeMove?.()
    show(n)
    draw()
  }
  ctx.jump = (n, count) => {
    if (count) syncLength(count)
    step(n)
  }
  $('#prev').onclick = () => step(ctx.frame - 1)
  $('#next').onclick = () => step(ctx.frame + 1)
  seek.oninput = () => step(Number(seek.value))
  $('#speed').onchange = (e) => {
    speed = Number(e.target.value)
    publish()
  }
  const tick = () => {
    if (!busy) {
      show(ctx.frame + 1)
      draw()
    }
    if (ctx.frame >= total - 1) return pause()
    timer = setTimeout(tick, 1000 / (spec.fps || 1) / speed)
  }
  play.onclick = () => {
    if (timer) return pause()
    if (ctx.state.practice) {
      ctx.beforeMove?.()
      draw()
    }
    if (ctx.frame === total - 1) show(-1)
    play.textContent = local('暂停', 'Pause')
    if (ctx.frame === 0) draw()
    timer = setTimeout(tick, 1000 / (spec.fps || 1) / speed)
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pause()
  })
}
window.addEventListener('message', async (e) => {
  if (e.source !== parent || e.data?.token !== token) return
  if (e.data.event === 'viewport') return magnifier?.command(e.data.data)
  if (e.data.event === 'quizStatus' && ctx.sendChoice) {
    const status = e.data.data
    const focused = root.querySelector('.quiz button:focus')
    const index = focused && [...root.querySelectorAll('.quiz button')].indexOf(focused)
    ctx.group = status
    if (!status) ctx.sendChoice = undefined
    if (Number.isInteger(status?.sent) && status.sent >= 0 && status.sent < lesson.options.length) {
      ctx.state.choice = status.sent
      delete ctx.state.hintOpen
    }
    draw()
    if (focused) root.querySelectorAll('.quiz button')[index]?.focus({ preventScroll: true })
    return
  }
  // The initial notification may have been missed while restoring a tab.
  // A pending render will finish naturally when Chromium resumes animation.
  if (e.data.event === 'resume' && !busy && !recovered && last >= 0) {
    readyPending = true
    fitPage()
    publish()
  }
  if (e.data.event === 'inline' || e.data.event === 'fullscreen') {
    inline = e.data.event === 'inline'
    const width = e.data.data
    zoomWidth = !inline && Number.isInteger(width) && width > 0 && width <= maxFrameWidth ? width : 0
    // Keep the original coordinate system, including the canvas plot height.
    // Scale only the drawing. The toolbar, controls and standalone exports
    // keep their normal sizing and the same renderer stays alive.
    magnifier?.show(zoomWidth > 0)
    root.style.width = zoomWidth ? zoomWidth + 'px' : ''
    if (!intrinsic) {
      root.style.height = zoomWidth ? (spec.height || 376) + 'px' : ''
      if (!zoomWidth) root.style.transform = ''
    }
    dirty = true
    requestedHeight = 0
    fitPage()
  }
  if (
    draft &&
    e.data.event === 'preview' &&
    ['svg', 'chart', 'function'].includes(spec.type) &&
    typeof e.data.data === 'string' &&
    e.data.data.length <= 64000 &&
    spec.content !== e.data.data
  ) {
    spec.content = e.data.data
    draw()
  }
  if (e.data.event === 'question' && !draft) {
    pause()
    if (busy || again) {
      pendingQuestion = true
      return
    }
    describe()
  }
  if (
    e.data.event === 'seek' &&
    !draft &&
    Number.isInteger(e.data.data) &&
    e.data.data >= 0 &&
    e.data.data < total
  )
    ctx.jump?.(e.data.data)
  if (e.data.event === 'pause') pause()
  if (['png', 'svg', 'html'].includes(e.data.event)) {
    const { event, data: request } = e.data
    pause()
    const deadline = performance.now() + 8000
    try {
      while (busy || again) {
        if (performance.now() > deadline) throw Error('Render busy')
        await new Promise((resolve) => setTimeout(resolve, 16))
      }
      if (recovered || last < 0) throw Error('Not ready')
      if (event === 'html') {
        const state = { state: ctx.state, frame: ctx.frame, total, speed, view: ctx.view }
        send('html', state, request)
      } else if (event === 'svg') {
        const result = vectorSnapshot(vectorRoot(root))
        if (result.length > maxVectorLength) throw Error('SVG size')
        send('svg', result, request)
      } else {
        const result = await png()
        if (typeof result !== 'string' || result.length > 22369650) throw Error('PNG size')
        send('png', result, request)
      }
    } catch {
      send('exportError', null, request)
    }
  }
})
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') send('escape')
})
// Text and grid measurements need a laid-out document on the first draw.
if (document.readyState === 'loading' && !stage.clientWidth)
  document.addEventListener('DOMContentLoaded', draw, { once: true })
else draw()
