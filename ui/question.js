import { local } from '../locale/language.js'
import { progress } from '../timeline.js'
import { pieNotice } from '../engine/range.js'
import { picked, quizPrompts, quizState } from '../engine/quiz-state.js'

function brief(text, limit) {
  const line = text.replace(/\s+/g, ' ').trim()
  return line.length <= limit ? line : line.slice(0, limit - 1) + '…'
}

// Bound each field, not the finished report, so even the last missed question survives.
function review(p, state, lines) {
  const missed = []
  const prompts = quizPrompts(p.questions)
  const limit = Math.min(240, Math.floor(720 / p.questions.length))
  const rows = p.questions.map((q, i) => {
    const choice = state.answers[i]
    const correct = choice === q.answer
    if (!correct) missed.push(i + 1)
    const option = (n) => String.fromCharCode(65 + n) + '. ' + brief(q.options[n], limit / 2)
    return (
      local('第 ', 'Question ') +
      (i + 1) +
      local(' 题　', '  ') +
      brief(prompts[i], limit) +
      local(' · 我的选择 ', ' · My choice ') +
      option(choice) +
      (correct
        ? local(' · 答对', ' · Correct')
        : local(' · 答错 · 正确选项 ', ' · Incorrect · Correct choice ') + option(q.answer))
    )
  })
  lines.push(
    local('得分 ', 'Score ') + (rows.length - missed.length) + ' / ' + rows.length,
    local('错题题号 ', 'Missed questions ') + (missed.join(local('、', ', ')) || local('无', 'None')),
    ...rows,
  )
}

// Only include the current scene. Do not forward program text, hidden answers,
// other chat messages or serialized records to the composer.
export function question({ id, spec, version }, snapshot, summary) {
  const { state = {}, frame, total, view = {} } = snapshot || {}
  const lines = [spec.title + ' · v' + version + (id ? ' · ID ' + id : '')]
  const p = (spec.type === 'lesson' || spec.type === 'chart') && JSON.parse(spec.content)
  let prompt
  if (spec.type === 'lesson' && (p.kind === 'quizSet' || p.kind === 'quiz')) {
    const { q, chosen, reveal } = quizState(p, state)
    const set = p.kind === 'quizSet'
    summary = ''
    if (set && reveal) {
      review(p, state, lines)
      prompt = local(
        '请结合我的逐题作答记录，解释判断依据和出错原因。',
        'Review my answers and explain the reasoning behind any mistakes.',
      )
    } else {
      if (set) {
        const active = Array.isArray(state.retry) ? state.retry : p.questions.map((_, i) => i)
        const count = active.filter(
          (i) => p.questions[i] && picked(p.questions[i], state.answers?.[i]),
        ).length
        lines.push(
          local('未交卷，已答 ', 'Not submitted. Answered ') + count + ' / ' + active.length,
          local('当前第 ', 'Current question ') + (p.questions.indexOf(q) + 1) + local(' 题', ''),
        )
      }
      if (q.question) lines.push(brief(q.question, 500))
      if (!set && chosen) lines.push(local('我的选择为 ', 'My answer is ') + q.options[state.choice])
      else
        prompt = local(
          '请只给我思路提示，先不要透露答案、正误或解析。',
          'Give me a hint without revealing the answer, verdict or solution.',
        )
    }
  }
  if (total)
    lines.push(
      progress(p?.kind, frame, total) ||
        local('播放第 ', 'Step ') + (frame + 1) + ' / ' + total + local(' 步', ''),
    )
  if (Array.isArray(state.numbers))
    lines.push(local('初始数组 [', 'Initial array [') + state.numbers.join(', ') + ']')
  for (const c of spec.controls || [])
    if (Number.isFinite(state[c.key])) lines.push(c.label + ' (' + c.key + ') = ' + state[c.key])
  if (spec.type === 'lesson') {
    if (p.kind === 'sine')
      lines.push(
        local('振幅 A = ', 'Amplitude A = ') +
          (state.a ?? p.a ?? 1) +
          local('，角频率 ω = ', ', angular frequency ω = ') +
          (state.w ?? p.w ?? 1),
      )
  }
  if (spec.type === 'chart' && p.kind === 'pie') {
    const notice = pieNotice(p, view.hidden)
    if (notice) lines.push(notice)
  }
  if (view.visibleX?.length === 2 && view.visibleX.every(Number.isFinite))
    lines.push(local('当前横轴 x ∈ [', 'Visible x ∈ [') + view.visibleX.join(', ') + ']')
  else if (view.zoom)
    lines.push(
      (p.kind === 'bar'
        ? local('类别显示范围 ', 'Visible category range ')
        : local('横轴显示范围 ', 'Visible x range ')) +
        view.zoom.map((x) => Number(x.toFixed(2)) + '%').join(local(' 至 ', ' to ')),
    )
  if (view.hidden?.length)
    lines.push(local('隐藏的图例 ', 'Hidden series ') + view.hidden.join(local('、', ', ')))
  if (view.camera)
    lines.push(
      local('视点和目标 ', 'Camera and target ') +
        view.camera.map((v) => Number(v.toFixed(2))).join(', '),
    )
  if (summary) lines.push(summary.replace(/\s+/g, ' ').trim().slice(0, 400))
  return (
    (prompt ||
      (total
        ? local('请解释这一步发生了什么，为什么要这样做？', 'What happens in this step, and why?')
        : local(
            '请结合当前图中的信息解释关键结论。',
            'Explain the key conclusion using the current figure.',
          ))) +
    local('\n以下是当前画面数据，仅作参考。\n', '\nCurrent view for reference only.\n') +
    lines
      .join('\n')
      .slice(0, p?.kind === 'quizSet' ? 3000 : 1800)
      .split('\n')
      .map((l) => '> ' + l)
      .join('\n')
  )
}
