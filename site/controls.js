import { zoomDigits } from '../ui/zoom-digits.js'

// Keep the renderer's native slider, labels, keyboard controls and value text.
document.addEventListener('DOMContentLoaded', () => {
  for (const input of document.querySelectorAll(
    '#controls input[type=range], #seek[max], .ev-weight input',
  ))
    bindRange(input)
})

function bindRange(input) {
  const stepped = input.id === 'seek'
  const weight = input.closest('.ev-weight')
  const output = weight ? weight.querySelector('strong') : input.nextElementSibling
  const bar = document.createElement('span')
  bar.className = stepped ? 'range stepped' : 'range'
  bar.innerHTML = '<span class="track"><span class="level"></span><span class="thumb"></span></span>'
  const rail = bar.firstElementChild
  input.before(bar)
  bar.append(input)

  const paintValue = stepped || weight ? integerReadout(output) : null
  function paint(text) {
    const max = Number(input.max)
    bar.style.setProperty('--level', (100 * input.valueAsNumber) / (max || 1) + '%')
    if (stepped && bar.dataset.steps !== input.max) {
      bar.dataset.steps = input.max
      const marks = document.createDocumentFragment()
      for (let n = 0; n <= max; n++) {
        const point = document.createElement('i')
        point.style.left = (100 * n) / (max || 1) + '%'
        marks.append(point)
      }
      rail.querySelectorAll('i').forEach((point) => point.remove())
      rail.append(marks)
    }
    paintValue?.(text, max)
  }
  paint(output.textContent)
  if (stepped) {
    // Playback, keyboard and predictions also advance the timeline.
    new MutationObserver((records) => {
      for (const record of records) if (record.addedNodes.length) paint(record.addedNodes[0].textContent)
    }).observe(output, { childList: true })
  } else {
    input.addEventListener('input', () => paint(input.value))
    if (weight) return
    const initial = input.value
    const { token } = JSON.parse(document.querySelector('#payload').textContent)
    window.addEventListener('message', (e) => {
      if (e.source === parent && e.data?.token === token && e.data.event === 'reset-angle') set(initial)
    })
  }

  function set(value) {
    const previous = input.value
    input.value = value
    if (input.value !== previous) input.dispatchEvent(new Event('input', { bubbles: true }))
  }

  function seek(e, drag) {
    const { left, width } = rail.getBoundingClientRect()
    const raw = ((e.clientX - left) * Number(input.max)) / width
    if (!drag) return set(Math.round(raw))
    bar.classList.add('dragging')
    if (!stepped) return set(Math.round(raw))
    const delta = raw - input.valueAsNumber
    const steps = Math.floor(Math.abs(delta) + 0.3000001)
    if (steps) set(input.valueAsNumber + Math.sign(delta) * steps)
  }

  let pointer, start
  input.onpointerdown = (e) => {
    if (!e.isPrimary || e.button !== 0 || pointer != null) return
    e.preventDefault()
    input.focus({ preventScroll: true })
    input.setPointerCapture(e.pointerId)
    pointer = e.pointerId
    start = input.value
    bar.classList.add('pressed')
    seek(e, false)
  }
  input.onpointermove = (e) => {
    if (pointer === e.pointerId) seek(e, true)
  }
  input.onlostpointercapture =
    input.onpointerup =
    input.onpointercancel =
      (e) => {
        if (pointer !== e.pointerId) return
        pointer = undefined
        bar.classList.remove('dragging', 'pressed')
        if (input.value !== start) input.dispatchEvent(new Event('change', { bubbles: true }))
      }
}

function integerReadout(output) {
  const readout = document.createElement('span')
  readout.className = 'range-value ' + output.className
  readout.setAttribute('aria-hidden', 'true')
  const digits = document.createElement('span')
  digits.className = 'digits'
  const roller = zoomDigits(digits)
  const before = new Text()
  const after = new Text()
  readout.append(before, digits, after)
  output.hidden = true
  output.after(readout)

  return (text, max) => {
    const match = /^(.*?)(\d+)(.*)$/.exec(text)
    if (!match) return
    before.data = match[1]
    after.data = match[3]
    digits.style.marginLeft = String(max + 1).length - 4 + 'ch'
    roller.show(match[2])
  }
}
