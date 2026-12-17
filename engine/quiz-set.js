import { box, el } from './view.js'
import { nsView } from './ns.js'
import css from './quiz-set.css'

document.head.appendChild(document.createElement('style')).textContent = css

function button(label, run, cls = '') {
  const b = el('button', cls, label)
  b.type = 'button'
  b.onclick = run
  return b
}

// Keep original question indices even when practising a subset. Recompute
// every score from the lesson and selections, never trust a saved grade.
export function setupSet({ lesson: { questions }, state }, restored = {}) {
  const all = questions.map((_, i) => i)
  state.answers = questions.map(({ options }, i) => {
    const pick = restored.answers?.[i]
    return Number.isInteger(pick) && pick >= 0 && pick < options.length ? pick : null
  })
  state.submitted = restored.submitted === true && !state.answers.includes(null)
  const retry = restored.retry
  if (
    !state.submitted &&
    Array.isArray(retry) &&
    retry.length > 0 &&
    retry.length <= all.length &&
    retry.every((i, n) => all.includes(i) && (!n || i > retry[n - 1])) &&
    all.every((i) => retry.includes(i) || state.answers[i] === questions[i].answer)
  )
    state.retry = retry
  const active = state.retry || all
  state.current = active.includes(restored.current) ? restored.current : active[0]
  state.hintOpen = !state.submitted && restored.hintOpen === true
}

export function setView(ctx) {
  const {
    state,
    lesson: { questions },
  } = ctx
  const { current, answers, submitted } = state
  const q = questions[current]
  const all = questions.map((_, i) => i)
  const active = state.retry || all
  const position = active.indexOf(current)
  const correct = (i) => answers[i] === questions[i].answer
  const missing = active.filter((i) => answers[i] === null)
  const errors = submitted ? all.filter((i) => !correct(i)) : []
  const score = all.length - errors.length
  const progress = submitted
    ? '得分 ' + score + ' / ' + all.length
    : '已答 ' + (active.length - missing.length) + ' / ' + active.length
  const title = submitted ? '答题结果' : state.retry ? '错题重练' : '单选测验'
  ctx.summary = title + '，' + progress + '。当前第 ' + (current + 1) + ' 题。' + q.question

  const sheet = box('qset')
  function update(selector) {
    ctx.draw()
    ctx.root.querySelector(selector)?.focus({ preventScroll: true })
  }
  function visit(index, warning = false) {
    state.current = index
    state.hintOpen = false
    ctx.incomplete = warning
    update(warning ? '.qset input' : '.qset-title')
  }
  function start(indices) {
    state.submitted = false
    state.retry = indices
    for (const i of indices || all) answers[i] = null
    visit(indices?.[0] ?? 0)
  }
  function submit() {
    if (state.submitted) return
    if (missing.length) return visit(missing[0], true)
    state.submitted = true
    delete state.retry
    // One grading event per newly attempted question. Reopening a review
    // or selecting an option before submitting does not count as an attempt.
    for (const i of active) ctx.grade(correct(i), i)
    visit(active.find((i) => !correct(i)) ?? active[0])
  }

  const head = box('qset-head', el('strong', '', title), el('span', '', progress))
  head.setAttribute('role', 'status')
  if (submitted)
    head.append(el('b', '', '正确率 ' + Number(((score * 100) / all.length).toFixed(1)) + '%'))
  const nav = el('nav', 'qset-numbers')
  nav.setAttribute('aria-label', '按题号跳转')
  for (const i of active) {
    const done = answers[i] !== null
    const mark = submitted ? (correct(i) ? ' ✓' : ' ×') : ''
    const status = submitted ? (correct(i) ? '答对' : '答错') : done ? '已答' : '未答'
    const b = button(i + 1 + mark, () => visit(i))
    b.setAttribute('aria-label', '第 ' + (i + 1) + ' 题，' + status)
    if (done) b.className = submitted && !correct(i) ? 'qset-error' : 'qset-done'
    if (current === i) b.setAttribute('aria-current', 'step')
    nav.append(b)
  }
  sheet.append(head, nav)
  if (ctx.incomplete) {
    const notice = box(
      'qset-error qset-warning',
      '还有 ' + missing.length + ' 题未答，请先完成第 ' + (current + 1) + ' 题。',
    )
    notice.setAttribute('role', 'alert')
    sheet.append(notice)
  }
  const heading = el('h3', 'qset-title', '第 ' + (current + 1) + ' 题　' + q.question)
  heading.id = 'question'
  heading.tabIndex = -1
  sheet.append(heading)
  if (q.diagram) sheet.append(nsView(q.diagram))
  const options = box('qset-options')
  options.setAttribute('role', submitted ? 'group' : 'radiogroup')
  options.setAttribute('aria-labelledby', heading.id)
  for (const [i, text] of q.options.entries()) {
    const selected = i === answers[current]
    const row = el(submitted ? 'div' : 'label', 'qset-option')
    const letter = String.fromCharCode(65 + i)
    if (!submitted) {
      const input = el('input', '')
      input.type = 'radio'
      input.name = 'choice'
      input.checked = selected
      input.onchange = () => {
        if (!input.checked || state.submitted) return
        answers[current] = i
        ctx.incomplete = false
        update('.qset input:checked')
      }
      row.append(input)
      if (selected) row.classList.add('qset-picked')
    }
    row.append(el('span', '', letter + '. ' + text))
    if (submitted && (selected || i === q.answer)) {
      row.classList.add(i === q.answer ? 'qset-done' : 'qset-error')
      row.append(
        el('strong', '', selected ? (i === q.answer ? '你的选择 ✓' : '你的选择 ×') : '正确答案'),
      )
    }
    options.append(row)
  }
  sheet.append(options)
  if (submitted) {
    const details = box('qset-details', el('strong', '', correct(current) ? '答对了' : '答错了'))
    const feedback = q.feedback?.[answers[current]]
    if (feedback && feedback !== q.why) details.append(box('', feedback))
    details.append(box('', el('b', '', '解析　'), q.why))
    sheet.append(details)
  } else if (q.hint) {
    const toggle = button(
      state.hintOpen ? '收起提示' : '查看提示',
      () => {
        state.hintOpen = !state.hintOpen
        update('.qset-hint')
      },
      'qset-hint',
    )
    toggle.setAttribute('aria-expanded', state.hintOpen)
    sheet.append(toggle)
    if (state.hintOpen) sheet.append(box('qset-details', q.hint))
  }

  const actions = box('qset-actions')
  if (active.length > 1) {
    const prev = button('上一题', () => visit(active[position - 1]))
    const next = button('下一题', () => visit(active[position + 1]))
    prev.disabled = position === 0
    next.disabled = position === active.length - 1
    actions.append(prev, next)
  }
  const finish = box('qset-actions')
  if (submitted) {
    finish.append(button('重新答题', () => start()))
    if (errors.length) finish.append(button('错题重练', () => start(errors), 'qset-primary'))
  } else finish.append(button('统一交卷', submit, 'qset-primary'))
  actions.append(finish)
  sheet.append(actions)
  return sheet
}
