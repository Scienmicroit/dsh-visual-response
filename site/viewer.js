import { attachMotion } from '../ui/motion.js'

const $ = (selector) => document.querySelector(selector)
const lang = document.documentElement.lang
const t = (zh, en) => (lang === 'zh' ? zh : en)
const stage = $('#stage')
const statusBox = $('#status')
let frame, timeout, token, current

// Chrome can suspend offscreen frames. Start the renderer and its timeout together on first view.
const visible = new IntersectionObserver((entries) => {
  if (!entries.some((entry) => entry.target === frame && entry.isIntersecting)) return
  visible.disconnect()
  frame.src = './' + current.hash.slice(1) + '-' + lang + '.html'
  timeout = setTimeout(() => {
    statusBox.textContent = t(
      '加载超时，请点击右上方的重置按钮重试。',
      'Loading timed out. Use the reset button to retry.',
    )
  }, 15000)
})

function showCard() {
  current = document.querySelector('nav a[aria-current]')
  clearTimeout(timeout)
  visible.disconnect()
  statusBox.textContent = t('图卡加载中…', 'Loading example…')
  token = undefined
  frame?.remove()
  frame = document.createElement('iframe')
  frame.title = current.dataset.title
  frame.sandbox = 'allow-scripts'
  $('.viewer').append(frame)
  visible.observe(frame)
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
window.addEventListener('hashchange', () => {
  if (!current.hasAttribute('aria-current')) showCard()
})
$('#reset').onclick = () => {
  if (token && frame.getAttribute('src').startsWith('./sine-'))
    frame.contentWindow.postMessage({ token, event: 'reset-angle' }, '*')
  else showCard()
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
showCard()
