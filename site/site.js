import { installDialog } from './install.js'

const $ = (selector) => document.querySelector(selector)
const lang = document.documentElement.lang
const t = (zh, en) => (lang === 'zh' ? zh : en)
const modes = document.querySelectorAll('.modes a')
const examples = [...document.querySelectorAll('nav a')]
const online = $('#open-card')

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
  if (online) online.hash = current.hash
}
window.addEventListener('hashchange', show)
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
