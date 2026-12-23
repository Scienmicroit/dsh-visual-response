const $ = (selector) => document.querySelector(selector)
const lang = document.documentElement.lang
const t = (zh, en) => (lang === 'zh' ? zh : en)
const stage = $('#stage')
const examples = [...document.querySelectorAll('nav a')]
const statusBox = $('#status')
let frame, timeout

function show() {
  const current = examples.find((a) => a.hash === location.hash) || examples[0]
  for (const a of examples) {
    if (a === current) a.setAttribute('aria-current', 'true')
    else a.removeAttribute('aria-current')
  }
  $('#language').hash = current.hash
  $('#title').textContent = current.dataset.title
  $('#prompt').textContent = current.dataset.prompt
  statusBox.textContent = t('图卡加载中…', 'Loading example…')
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
  if (event === 'size' && Number.isInteger(data) && data > 0 && data <= 4096) frame.height = data
  if (event === 'ready' || event === 'failure') {
    clearTimeout(timeout)
    statusBox.textContent = ''
    frame.classList.add('ready')
  }
})
window.addEventListener('hashchange', show)
$('#reset').onclick = show
if (document.fullscreenEnabled) {
  $('#expand').onclick = () =>
    document.fullscreenElement ? document.exitFullscreen() : stage.requestFullscreen()
  document.addEventListener('fullscreenchange', () => {
    const label = document.fullscreenElement
      ? t('退出全屏', 'Exit full screen')
      : t('全屏', 'Full screen')
    $('#expand').title = label
    $('#expand').setAttribute('aria-label', label)
  })
} else $('#expand').hidden = true

const dialog = $('dialog')
$('#install').onclick = () => dialog.showModal()
$('#close').onclick = () => dialog.close()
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
