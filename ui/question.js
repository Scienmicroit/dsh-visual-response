import { progress } from '../timeline.js'
import { pieNotice } from '../engine/range.js'

// Only include the current scene. Do not forward program text, hidden answers,
// other chat messages or serialized records to the composer.
export function question({ id, spec, version }, snapshot, summary) {
  const { state = {}, frame, total, view = {} } = snapshot || {}
  const lines = [spec.title + ' · v' + version + (id ? ' · ID ' + id : '')]
  const p = spec.type === 'lesson' && JSON.parse(spec.content)
  if (total)
    lines.push(progress(p?.kind, frame, total) || '播放第 ' + (frame + 1) + ' / ' + total + ' 步')
  if (Array.isArray(state.numbers)) lines.push('初始数组 [' + state.numbers.join(', ') + ']')
  for (const c of spec.controls || [])
    if (Number.isFinite(state[c.key])) lines.push(c.label + ' (' + c.key + ') = ' + state[c.key])
  if (spec.type === 'lesson') {
    if (p.kind === 'quiz' && Number.isInteger(state.choice))
      lines.push('我的选择为 ' + p.options[state.choice])
    if (p.kind === 'sine')
      lines.push('振幅 A = ' + (state.a ?? p.a ?? 1) + '，角频率 ω = ' + (state.w ?? p.w ?? 1))
  }
  if (spec.type === 'chart') {
    const chart = JSON.parse(spec.content)
    if (chart.kind === 'pie') {
      const notice = pieNotice(chart, view.hidden)
      if (notice) lines.push(notice)
    }
  }
  if (view.visibleX?.length === 2 && view.visibleX.every(Number.isFinite))
    lines.push('当前横轴 x ∈ [' + view.visibleX.join(', ') + ']')
  else if (view.zoom)
    lines.push('横轴显示范围 ' + view.zoom.map((x) => Number(x.toFixed(2)) + '%').join(' 至 '))
  if (view.hidden?.length) lines.push('隐藏的图例 ' + view.hidden.join('、'))
  if (view.camera) lines.push('视点和目标 ' + view.camera.map((v) => Number(v.toFixed(2))).join(', '))
  if (summary) lines.push(summary.replace(/\s+/g, ' ').trim().slice(0, 400))
  return (
    (total ? '请解释这一步发生了什么，为什么要这样做？' : '请结合当前图中的信息解释关键结论。') +
    '\n以下是当前画面数据，仅作参考。\n' +
    lines
      .join('\n')
      .slice(0, 1800)
      .split('\n')
      .map((l) => '> ' + l)
      .join('\n')
  )
}
