import { local } from '../locale/language.js'
import { nsView } from './ns.js'
import { box, el } from './view.js'
import { quizState } from './quiz-state.js'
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
  if (Number.isSafeInteger(restored.tries) && restored.tries > 0) state.tries = restored.tries
}

export function quiz(ctx) {
  const { lesson: p, state } = ctx
  const { chosen, feedback: detail } = quizState(p, state)
  const chat = p.grading === 'chat'
  const correct = state.choice === p.answer
  const sheet = box('quiz-sheet')
  const choices = box('quiz', el('strong', '', p.question))
  function update(focus) {
    ctx.draw()
    ctx.root.querySelector(focus)?.focus({ preventScroll: true })
  }
  if (p.diagram) sheet.append(nsView(p.diagram))
  if (chat) {
    const status = el(
      'div',
      'muted',
      chosen
        ? local('已发送选项 ', 'Sent option ') +
            String.fromCharCode(65 + state.choice) +
            local('，请在对话中查看判定和解析。', '. See the conversation for the explanation.')
        : !ctx.sendChoice
          ? local('请回到原对话作答。', 'Return to the original conversation to answer.')
          : ctx.sending
            ? local('正在发送所选项…', 'Sending your choice…')
            : ctx.sendFailed
              ? local(
                  '未能发送，请检查当前会话后重新选择。',
                  'Could not send. Check this chat and select again.',
                )
              : local(
                  '点击选项会自动发送到当前对话，由 AI 判定并解析。',
                  'Selecting an option sends it to this chat for AI grading and explanation.',
                ),
    )
    status.setAttribute('role', 'status')
    status.tabIndex = -1
    choices.append(status)
  }
  p.options.forEach((item, i) => {
    const letter = String.fromCharCode(65 + i)
    const prefixed = item[0] === letter && /[.、:：)）]/.test(item[1])
    const label = chat && !prefixed ? letter + '. ' + item : item
    const button = action(label, (event) => {
      if (chat) {
        if (!event.isTrusted || chosen || ctx.sending || !ctx.sendChoice) return
        ctx.sending = true
        ctx.sendChoice(i)
        update('.quiz [role=status]')
        return
      }
      if (i === state.choice) return
      state.choice = i
      state.tries = (state.tries || 0) + 1
      ctx.grade(i === p.answer)
      update('.quiz [aria-pressed=true]')
    })
    button.setAttribute('aria-pressed', state.choice === i)
    if (chat) button.disabled = chosen || ctx.sending || !ctx.sendChoice
    else if (state.choice === i) button.className = correct ? 'right' : 'wrong'
    choices.append(button)
  })
  sheet.append(choices)
  const controls = box('quiz-actions')
  if (p.hint && !chosen && !ctx.sending) {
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
  if (chosen && !chat) {
    const verdict = el(
      'div',
      'note grade ' + (correct ? 'right' : 'wrong'),
      el('strong', '', correct ? local('答对了。', 'Correct. ') : local('答错了。', 'Incorrect. ')),
      local('正确选项为「', 'Correct answer “') + p.options[p.answer] + local('」。', '”. '),
      el('div', '', p.why),
    )
    if (detail && detail !== p.why) verdict.append(el('div', '', detail))
    verdict.setAttribute('role', 'status')
    sheet.append(verdict)
    controls.append(
      action(
        correct ? local('再做一次', 'Try again') : local('重新作答', 'Retry'),
        () => {
          delete state.choice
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
      ? chat
        ? local('。已提交。', '. Submitted.')
        : correct
          ? local('。已答对。', '. Correct.')
          : local('。所选答案有误。', '. Incorrect.')
      : local('。尚未作答。', '. Not answered yet.'))
  return sheet
}
