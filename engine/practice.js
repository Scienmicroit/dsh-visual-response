import { local } from '../locale/language.js'
import { nsView } from './ns.js'
import { box, el } from './view.js'
import { prediction } from './predict.js'

function action(text, run, cls = '') {
  const b = el('button', cls, text)
  b.type = 'button'
  b.onclick = run
  return b
}
export function feedback(correct, wrong, why) {
  const status = el(
    'div',
    'note grade ' + (correct ? 'right' : 'wrong'),
    el('strong', '', correct ? local('答对了。', 'Correct. ') : local('再想一想。', 'Try again. ')),
    !correct && wrong ? wrong + ' ' : '',
    why,
  )
  status.setAttribute('role', 'status')
  return status
}

// Practice is local. Save only the player's step and selected option, never
// a future snapshot. Changing any part of the scenario cancels this question.
export function setupPractice(ctx, restored) {
  const { state } = ctx
  const practice = restored.practice
  if (Number.isInteger(practice?.at) && practice.at >= 0)
    state.practice = { at: practice.at, choice: practice.choice }
  ctx.beforeMove = () => {
    delete state.practice
  }
  const toggle = action(
    local('预测下一步', 'Predict next step'),
    () => {
      ctx.pause()
      if (state.practice) delete state.practice
      else state.practice = { at: ctx.frame }
      ctx.draw()
      if (state.practice) ctx.root.querySelector('.practice button')?.focus({ preventScroll: true })
    },
    'predict',
  )
  document.getElementById('seek').before(toggle)
  ctx.practiceView = (view) => {
    const sheet = state.practice
    const last = ctx.frame + 1 >= Number(view.dataset.frames)
    if (last || sheet?.at !== ctx.frame) delete state.practice
    toggle.disabled = last
    toggle.textContent = state.practice
      ? local('收起预测', 'Hide prediction')
      : local('预测下一步', 'Predict next step')
    toggle.setAttribute('aria-expanded', !!state.practice)
    if (!state.practice) return
    const { prompt, options, answer, why } = prediction(ctx)
    const choice = Number.isInteger(sheet.choice) ? options[sheet.choice] : undefined
    const area = box(
      'practice',
      box(
        'operation',
        el('small', '', local('预测下一步', 'Predict next step')),
        el(
          'span',
          'muted',
          choice
            ? local('已作答', 'Answered')
            : local('作答后显示解析', 'Answer to see the explanation'),
        ),
      ),
      el('strong', '', prompt),
    )
    const buttons = box('answers')
    for (const [i, option] of options.entries()) {
      const picked = i === sheet.choice
      const b = action(option.label, () => {
        if (sheet.choice !== i) ctx.grade(i === answer)
        sheet.choice = i
        ctx.draw()
        ctx.root.querySelector('.answers [aria-pressed=true]')?.focus({ preventScroll: true })
      })
      b.setAttribute('aria-pressed', picked)
      if (picked) b.className = i === answer ? 'right' : 'wrong'
      buttons.append(b)
    }
    area.append(buttons)
    ctx.summary += local('。预测题：', '. Predict: ') + prompt
    if (choice) {
      const correct = sheet.choice === answer
      const grade = feedback(
        correct,
        choice.feedback,
        local('结果为「', 'Result “') + options[answer].label + local('」。', '”. ') + why,
      )
      area.append(
        grade,
        box(
          'check',
          el(
            'span',
            'muted',
            correct
              ? local('可前进验证预测。', 'Step forward to check your prediction.')
              : local(
                  '可改选其他答案，或前进查看实际变化。',
                  'Choose another answer or step forward to see what happens.',
                ),
          ),
          action(local('查看下一步', 'Show next step'), () => {
            ctx.jump(ctx.frame + 1)
            toggle.focus({ preventScroll: true })
          }),
        ),
      )
      ctx.summary +=
        local(' 我的选择：', ' My answer: ') + choice.label + local('。', '. ') + grade.textContent
    }
    view.append(area)
  }
}

// Keep only the current selection and local disclosure state. Neither a
// hint request nor a replay is a grade or a request to the model.
export function setupQuiz({ lesson: p, state }, restored) {
  if (Number.isInteger(restored.choice) && restored.choice >= 0 && restored.choice < p.options.length)
    state.choice = restored.choice
  if (p.hint && restored.hintOpen === true) state.hintOpen = true
  if (state.choice !== undefined && restored.reveal === true) state.reveal = true
  if (Number.isSafeInteger(restored.tries) && restored.tries > 0) state.tries = restored.tries
}

export function quiz(ctx) {
  const { lesson: p, state } = ctx
  const chosen = state.choice !== undefined
  const correct = state.choice === p.answer
  const sheet = box('quiz-sheet')
  const choices = box('quiz', el('strong', '', p.question))
  function update(focus) {
    ctx.draw()
    ctx.root.querySelector(focus)?.focus({ preventScroll: true })
  }
  if (p.diagram) sheet.append(nsView(p.diagram))
  p.options.forEach((item, i) => {
    const button = action(item, () => {
      if (i === state.choice) return
      state.choice = i
      state.tries = (state.tries || 0) + 1
      delete state.reveal
      ctx.grade(i === p.answer)
      update('.quiz [aria-pressed=true]')
    })
    button.setAttribute('aria-pressed', state.choice === i)
    if (state.choice === i) button.className = correct ? 'right' : 'wrong'
    choices.append(button)
  })
  sheet.append(choices)
  const controls = box('quiz-actions')
  if (p.hint && !correct) {
    const toggle = action(
      state.hintOpen ? local('收起提示', 'Hide hint') : local('给我提示', 'Hint'),
      () => {
        state.hintOpen = !state.hintOpen
        update('.quiz-hint')
      },
      'quiz-hint',
    )
    toggle.setAttribute('aria-expanded', !!state.hintOpen)
    controls.append(toggle)
    if (state.hintOpen) sheet.append(box('note hint', p.hint))
  }
  if (chosen) {
    // Optional scaffolding can point out the mistake without giving away
    // the answer. Legacy questions with no guidance still explain immediately.
    const wrong = p.feedback?.[state.choice]
    const guided = !correct && (wrong || p.hint)
    const show = correct || !guided || state.reveal
    const why = show
      ? (correct
          ? ''
          : local('正确选项为「', 'Correct answer “') + p.options[p.answer] + local('」。', '”. ')) +
        p.why
      : ''
    sheet.append(
      feedback(
        correct,
        wrong ||
          (!state.hintOpen && p.hint) ||
          (!show ? local('参照提示再试一次。', 'Use the hint to try again.') : ''),
        why,
      ),
    )
    if (guided && !show)
      controls.append(
        action(local('查看解析', 'Show explanation'), () => {
          state.reveal = true
          update('.quiz-retry')
        }),
      )
    controls.append(
      action(
        correct ? local('再做一次', 'Try again') : local('重新作答', 'Retry'),
        () => {
          delete state.choice
          delete state.reveal
          delete state.hintOpen
          if (correct) delete state.tries
          update('.quiz button')
        },
        'quiz-retry',
      ),
    )
  }
  if (state.tries)
    controls.append(
      el(
        'small',
        'muted',
        local('已作答 ', 'Answered ') +
          state.tries +
          local(' 次', state.tries === 1 ? ' time' : ' times'),
      ),
    )
  if (controls.childElementCount) sheet.append(controls)
  ctx.summary =
    p.question +
    (chosen
      ? correct
        ? local('。已答对。', '. Correct.')
        : local('。所选答案有误。', '. Incorrect.')
      : local('。尚未作答。', '. Not answered yet.'))
  return sheet
}
