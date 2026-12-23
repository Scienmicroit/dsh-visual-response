import { attachMotion } from '../ui/motion.js'
import { installDialog } from './install.js'

const $ = (selector) => document.querySelector(selector)
const lang = document.documentElement.lang
const t = (zh, en) => (lang === 'zh' ? zh : en)
const stage = $('#stage')
const modes = document.querySelectorAll('.modes a')
const examples = [...document.querySelectorAll('nav a')]
const statusBox = $('#status')
let frame, timeout, token

function show() {
  const current = examples.find((a) => a.hash === location.hash) || examples[0]
  const mode = modes[current.dataset.group]
  mode.setAttribute('href', current.hash)
  for (const link of modes) {
    if (link === mode) link.setAttribute('aria-current', 'true')
    else link.removeAttribute('aria-current')
  }
  for (const a of examples) {
    a.hidden = a.dataset.group !== current.dataset.group
    if (a === current) a.setAttribute('aria-current', 'true')
    else a.removeAttribute('aria-current')
  }
  $('#language').hash = current.hash
  $('#guide').textContent = current.dataset.guide
  $('#guide').hidden = !current.dataset.guide
  $('#title').textContent = current.dataset.title
  $('#prompt').textContent = current.dataset.prompt
  statusBox.textContent = t('图卡加载中…', 'Loading example…')
  token = undefined
  frame?.remove()
  frame = document.createElement('iframe')
  frame.title = current.dataset.title
  frame.sandbox = 'allow-scripts'
  frame.src = './' + current.hash.slice(1) + '-' + lang + '.html'
  $('.viewer').append(frame)
  clearTimeout(timeout)
  timeout = setTimeout(() => {
    statusBox.textContent = t(
      '加载超时，请点击右上方的重置按钮重试。',
      'Loading timed out. Use the reset button to retry.',
    )
  }, 15000)
}

// Each selection gets a fresh sandbox. Ignore messages from frames it replaced.
window.addEventListener('message', (e) => {
  if (!frame || e.source !== frame.contentWindow) return
  const { event, data } = e.data || {}
  if (event === 'escape' && token && e.data.token === token) motion.close()
  if (event === 'size' && Number.isInteger(data) && data > 0 && data <= 4096) frame.height = data
  if (event === 'ready' || event === 'failure') {
    clearTimeout(timeout)
    statusBox.textContent = ''
    frame.classList.add('ready')
    token = e.data.token
    if (stage.dataset.modal === 'open') sizeCard(true)
  }
})
window.addEventListener('hashchange', show)
$('#reset').onclick = () => {
  if (token && frame.getAttribute('src').startsWith('./sine-'))
    frame.contentWindow.postMessage({ token, event: 'reset-angle' }, '*')
  else show()
}
const slot = $('.slot')
const expand = $('#expand')
function sizeCard(full) {
  if (!token) return
  const padding = parseFloat(getComputedStyle(stage).paddingLeft) * 2
  frame.contentWindow.postMessage(
    {
      token,
      event: full ? 'fullscreen' : 'inline',
      data: full ? slot.clientWidth - padding : 0,
    },
    '*',
  )
}
const motion = attachMotion(stage, slot, expand, (phase) => {
  const full = phase === 'open'
  stage.setAttribute('role', phase === 'inline' ? 'region' : 'dialog')
  expand.title = full ? t('退出全屏', 'Exit full screen') : t('全屏', 'Full screen')
  expand.setAttribute('aria-label', expand.title)
  if (phase !== 'inline') sizeCard(full)
})
expand.onclick = motion.toggle
installDialog($('#install'), $('#setup'), $('#close'))

for (const button of document.querySelectorAll('.copy')) {
  const label = button.querySelector('span')
  const original = label.textContent
  let timer
  button.onclick = async () => {
    const source = button.closest('section, dialog').querySelector('.source')
    try {
      await navigator.clipboard.writeText(source.textContent)
      label.textContent = t('已复制', 'Copied')
    } catch {
      const range = document.createRange()
      range.selectNodeContents(source)
      window.getSelection().removeAllRanges()
      window.getSelection().addRange(range)
      label.textContent = t('请手动复制', 'Copy manually')
    }
    clearTimeout(timer)
    timer = setTimeout(() => (label.textContent = original), 2000)
  }
}
show()
