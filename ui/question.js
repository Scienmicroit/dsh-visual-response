import { local } from '../locale/language.js'
import { progress } from '../timeline.js'
import { pieNotice } from '../engine/range.js'

// Only include the current scene. Do not forward program text, hidden answers,
// other chat messages or serialized records to the composer.
export function question({ id, spec, version }, snapshot, summary) {
  const { state = {}, frame, total, view = {} } = snapshot || {}
  const lines = [spec.title + ' · v' + version + (id ? ' · ID ' + id : '')]
  const p = (spec.type === 'lesson' || spec.type === 'chart') && JSON.parse(spec.content)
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
    if (p.kind === 'quiz' && Number.isInteger(state.choice))
      lines.push(local('我的选择为 ', 'My answer is ') + p.options[state.choice])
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
    (total
      ? local('请解释这一步发生了什么，为什么要这样做？', 'What happens in this step, and why?')
      : local(
          '请结合当前图中的信息解释关键结论。',
          'Explain the key conclusion using the current figure.',
        )) +
    local('\n以下是当前画面数据，仅作参考。\n', '\nCurrent view for reference only.\n') +
    lines
      .join('\n')
      .slice(0, 1800)
      .split('\n')
      .map((l) => '> ' + l)
      .join('\n')
  )
}
