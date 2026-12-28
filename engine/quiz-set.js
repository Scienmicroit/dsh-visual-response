import { controlIcon } from './control-icon.js'
import { local } from '../locale/language.js'
import { box, el } from './view.js'
import { nsView } from './ns.js'
import { picked, quizPrompts, quizState } from './quiz-state.js'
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
export function setupSet({ lesson, state }, restored = {}) {
  const { questions } = lesson
  const all = questions.map((_, i) => i)
  state.answers = questions.map((q, i) => {
    const pick = restored.answers?.[i]
    return picked(q, pick) ? pick : null
  })
  state.submitted = quizState(lesson, restored).reveal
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
    lesson: { questions, layout },
  } = ctx
  const { current, answers, submitted } = state
  const prompts = quizPrompts(questions)
  const all = questions.map((_, i) => i)
  const active = state.retry || all
  const together = layout === 'vertical' || layout === 'horizontal'
  const position = active.indexOf(current)
  const correct = (i) => answers[i] === questions[i].answer
  const missing = active.filter((i) => answers[i] === null)
  const errors = submitted ? all.filter((i) => !correct(i)) : []
  const score = all.length - errors.length
  const progress = submitted
    ? local('得分 ', 'Score ') + score + ' / ' + all.length
    : local('已答 ', 'Answered ') + (active.length - missing.length) + ' / ' + active.length
  const title = submitted
    ? local('答题结果', 'Results')
    : state.retry
      ? local('错题重练', 'Retry missed questions')
      : local('单选测验', 'Single choice')
  ctx.summary =
    title +
    local('，', ', ') +
    progress +
    local('。当前第 ', '. Question ') +
    (current + 1) +
    local(' 题。', '. ') +
    prompts[current]

  const sheet = box('qset')
  function update(selector) {
    ctx.draw()
    ctx.root.querySelector(selector)?.focus({ preventScroll: true })
  }
  function visit(index, warning = false) {
    state.current = index
    state.hintOpen = false
    ctx.incomplete = warning
    update(warning ? '[name="choice-' + index + '"]' : '#question-' + index)
    ctx.root.querySelector('#item-' + index)?.scrollIntoView({ block: 'nearest' })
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
    head.append(
      el('b', '', local('正确率 ', 'Accuracy ') + Number(((score * 100) / all.length).toFixed(1)) + '%'),
    )
  const nav = el('nav', 'qset-numbers')
  nav.setAttribute('aria-label', local('按题号跳转', 'Jump to question'))
  for (const i of active) {
    const done = answers[i] !== null
    const status = submitted
      ? correct(i)
        ? local('答对', 'Correct')
        : local('答错', 'Incorrect')
      : done
        ? local('已答', 'Answered ')
        : local('未答', 'Unanswered')
    const b = button(i + 1, () => visit(i))
    if (submitted) b.append(controlIcon(correct(i) ? 'check' : 'cross'))
    b.setAttribute('aria-label', local('第 ', 'Question ') + (i + 1) + local(' 题，', ', ') + status)
    if (done) b.className = submitted && !correct(i) ? 'qset-error' : 'qset-done'
    if (current === i) b.setAttribute('aria-current', 'step')
    nav.append(b)
  }
  sheet.append(head, nav)
  if (ctx.incomplete) {
    const notice = box(
      'qset-error qset-warning',
      local('还有 ', 'Remaining: ') +
        missing.length +
        local(' 题未答，请先完成第 ', ' unanswered. Complete question ') +
        (current + 1) +
        local(' 题。', '. '),
    )
    notice.setAttribute('role', 'alert')
    sheet.append(notice)
  }
  const groupList = box('qset-list' + (together ? ' ' + layout : ''))
  for (const current of together ? active : [state.current]) {
    const q = questions[current]
    const group = box('qset-item')
    group.id = 'item-' + current
    const heading = el(
      'h3',
      'qset-title',
      local('第 ', 'Question ') + (current + 1) + local(' 题　', '. ') + prompts[current],
    )
    heading.id = 'question-' + current
    heading.tabIndex = -1
    group.append(heading)
    if (q.diagram) group.append(nsView(q.diagram))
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
        input.name = 'choice-' + current
        input.checked = selected
        input.onchange = () => {
          if (!input.checked || state.submitted) return
          if (state.current !== current) state.hintOpen = false
          state.current = current
          answers[current] = i
          ctx.incomplete = false
          update('[name="choice-' + current + '"]:checked')
        }
        row.append(input)
        if (selected) row.classList.add('qset-picked')
      }
      row.append(el('span', '', letter + '. ' + text))
      if (submitted && (selected || i === q.answer)) {
        row.classList.add(i === q.answer ? 'qset-done' : 'qset-error')
        const badge = el(
          'strong',
          '',
          selected ? local('你的选择', 'Your answer') : local('正确答案', 'Correct answer'),
        )
        if (selected) badge.append(controlIcon(i === q.answer ? 'check' : 'cross'))
        row.append(badge)
      }
      options.append(row)
    }
    group.append(options)
    if (submitted) {
      const details = box(
        'qset-details',
        el('strong', '', correct(current) ? local('答对了', 'Correct') : local('答错了', 'Incorrect')),
      )
      const feedback = q.feedback?.[answers[current]]
      if (feedback && feedback !== q.why) details.append(box('', feedback))
      details.append(box('', el('b', '', local('解析　', 'Explanation ')), q.why))
      group.append(details)
    } else if (q.hint) {
      const open = state.hintOpen && current === state.current
      const toggle = button(
        open ? local('收起提示', 'Hide hint') : local('查看提示', 'Show hint'),
        () => {
          state.current = current
          state.hintOpen = !open
          update('#question-' + current + ' ~ .qset-hint')
        },
        'qset-hint',
      )
      toggle.setAttribute('aria-expanded', open)
      group.append(toggle)
      if (open) group.append(box('qset-details', q.hint))
    }

    groupList.append(group)
  }
  sheet.append(groupList)
  const actions = box('qset-actions')
  if (!together && active.length > 1) {
    const prev = button(local('上一题', 'Previous'), () => visit(active[position - 1]))
    const next = button(local('下一题', 'Next'), () => visit(active[position + 1]))
    prev.disabled = position === 0
    next.disabled = position === active.length - 1
    actions.append(prev, next)
  }
  const finish = box('qset-actions')
  if (submitted) {
    finish.append(button(local('重新答题', 'Start over'), () => start()))
    if (errors.length)
      finish.append(
        button(local('错题重练', 'Retry missed questions'), () => start(errors), 'qset-primary'),
      )
  } else finish.append(button(local('统一交卷', 'Submit all'), submit, 'qset-primary'))
  actions.append(finish)
  sheet.append(actions)
  return sheet
}
