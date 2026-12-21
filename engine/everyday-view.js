import { controlIcon } from './control-icon.js'
import { numberLabel } from '../locale/format.js'
import { narrative as local, local as ui } from '../locale/language.js'
import { amount, budgetBalance, weightedScores } from '../everyday.js'
import { el, box } from './view.js'
import css from './everyday.css'
document.head.appendChild(document.createElement('style')).textContent = css

const row = (...items) => box('ev-row', ...items)
const note = (t) => el('small', 'ev-note', t)
const metric = (name, value) => box('ev-metric', note(name), el('b', '', value))
const live = () => {
  const node = box('ev-live')
  node.setAttribute('aria-live', 'polite')
  return node
}
function track(value) {
  const fill = box('ev-fill')
  fill.style.width = value * 100 + '%'
  return box('ev-track', fill)
}
function plan(ctx) {
  const {
    lesson: p,
    state: { done },
    spec: { static: fixed },
  } = ctx
  const head = live(),
    phases = box('ev-phases'),
    captions = []
  let pos = 0
  p.stages.forEach((stage, i) => {
    const count = note(''),
      start = pos
    const list = box('ev-stage', row(el('strong', '', stage.name), count))
    captions.push(() => {
      count.textContent = fixed
        ? stage.tasks.length + local(' 项', stage.tasks.length === 1 ? ' item' : ' items')
        : done.slice(start, start + stage.tasks.length).filter(Boolean).length +
          ' / ' +
          stage.tasks.length
    })
    for (const task of stage.tasks) {
      const j = pos++
      const mark = el('span', 'ev-mark')
      mark.setAttribute('aria-hidden', 'true')
      const item = el(fixed ? 'div' : 'button', 'ev-task', mark, el('span', '', task))
      mark.append(controlIcon(fixed ? 'dot' : 'check'))
      if (!fixed) {
        const paint = () => {
          item.setAttribute('aria-pressed', done[j])
        }
        paint()
        item.onclick = () => {
          done[j] = !done[j]
          paint()
          update()
          ctx.changed()
        }
      }
      list.append(item)
    }
    phases.append(box('ev-step', el('strong', 'ev-index', String(i + 1).padStart(2, '0')), list))
  })
  function update() {
    captions.forEach((paint) => paint())
    const n = done.filter(Boolean).length
    const pct = Math.round((100 * n) / done.length) + '%'
    if (fixed)
      head.replaceChildren(
        row(
          el('strong', '', local('行动计划', 'Action plan')),
          note(
            p.stages.length +
              local(' 阶段 · ', p.stages.length === 1 ? ' phase · ' : ' phases · ') +
              done.length +
              local(' 项', done.length === 1 ? ' item' : ' items'),
          ),
        ),
      )
    else
      head.replaceChildren(
        row(
          el(
            'strong',
            '',
            n === done.length
              ? local('全部完成', 'All done')
              : local('已完成 ', 'Done ') + n + ' / ' + done.length,
          ),
          el('strong', '', pct),
        ),
        track(n / done.length),
      )
    let j = 0
    ctx.summary =
      (fixed
        ? local('行动计划，共 ', 'Plan with ') + done.length + local(' 项。', ' items.')
        : local('计划进度 ', 'Plan progress ') + n + '/' + done.length + local('。', '. ')) +
      p.stages
        .map(
          (s) =>
            s.name +
            ' ' +
            s.tasks.map((t) => (fixed ? t : (done[j++] ? '✓ ' : '□ ') + t)).join(local('、', ', ')),
        )
        .join(local('。', '. '))
  }
  update()
  return box('everyday', head, phases)
}
function decision(ctx) {
  const {
    lesson: p,
    state: { weights },
    spec: { static: fixed },
  } = ctx
  const head = live(),
    ranges = box('ev-weights'),
    results = box('ev-options')
  p.criteria.forEach((key, i) => {
    const value = el('strong', '', weights[i])
    const field = box('ev-weight', row(el('span', '', key), value))
    if (!fixed) {
      const input = el('input', '')
      Object.assign(input, { type: 'range', min: 0, max: 100, value: weights[i] })
      input.setAttribute('aria-label', key + ui('权重', ' weight'))
      input.defaultValue = input.value
      input.oninput = () => {
        weights[i] = input.valueAsNumber
        input.defaultValue = input.value
        value.textContent = input.value
        update()
        ctx.changed()
      }
      field.append(input)
    }
    ranges.append(field)
  })
  function update() {
    const scores = weightedScores(p.options, weights)
    const winners = p.options.filter((_, i) => scores?.[i].best).map((o) => o.name)
    const label = !scores
      ? local('请至少设定一项正权重', 'Set at least one positive weight')
      : (winners.length > 1 ? local('并列最高 · ', 'Tied · ') : local('当前最高 · ', 'Top score · ')) +
        winners.join(local('、', ', '))
    head.replaceChildren(el('strong', '', label))
    const details = []
    results.replaceChildren(
      ...p.options.map((o, i) => {
        const entry = scores?.[i]
        const score = entry
          ? Number(entry.score.toFixed(5)) + ' / 10'
          : local('未计算', 'Not calculated')
        const parts = p.criteria.map((c, j) => c + ' ' + o.scores[j]).join('　·　')
        details.push(o.name + ' ' + score + local('（', ' (') + parts + local('）', ')'))
        return box(
          'ev-option' + (entry?.best ? ' ev-best' : ''),
          row(el('strong', '', o.name), el('b', '', score)),
          track((entry?.score ?? 0) / 10),
          note(parts),
        )
      }),
    )
    ctx.summary =
      label +
      local('。权重 ', '. Weights ') +
      p.criteria.map((c, i) => c + ' ' + weights[i]).join(local('、', ', ')) +
      local('。', '. ') +
      details.join(local('。', '. '))
  }
  update()
  return box(
    'everyday',
    head,
    results,
    row(
      el('strong', '', local('指标权重', 'Weights')),
      note(local('各项满分 10，越高越好', 'Scores out of 10. Higher is better.')),
    ),
    ranges,
    note(
      local(
        '综合分 = Σ（单项分 × 权重）÷ 权重总和。结果取决于所给分数与权重。',
        'Score = Σ(score × weight) / total weight. Results depend on your scores and weights.',
      ),
    ),
  )
}
const money = (n) => numberLabel(n, true)
function budget(ctx) {
  const {
    lesson: p,
    state: { amounts },
    spec: { static: fixed },
  } = ctx
  const head = live(),
    segments = box('ev-strip'),
    items = box('ev-amounts'),
    shares = []
  const unit = p.unit ?? local('元', 'CNY')
  const names = [local('收入', 'Income'), ...p.items.map(([k]) => k)]
  names.forEach((name, i) => {
    const ratio = note('')
    shares.push(ratio)
    const key = box('ev-name', el('span', '', name), ratio)
    let value
    if (fixed) value = el('strong', '', money(amounts[i]))
    else {
      const input = (value = el('input', ''))
      Object.assign(input, {
        type: 'number',
        min: 0,
        max: 1e8,
        step: 0.01,
        required: true,
        value: amounts[i],
      })
      input.setAttribute('aria-label', name + ui('金额', ' amount'))
      input.defaultValue = input.value
      input.oninput = () => {
        if (!amount(input.valueAsNumber) || !input.validity.valid) {
          input.setAttribute('aria-invalid', 'true')
          return
        }
        input.removeAttribute('aria-invalid')
        amounts[i] = input.valueAsNumber
        input.defaultValue = input.value
        update()
        ctx.changed()
      }
      input.onblur = () => {
        input.value = amounts[i]
        input.removeAttribute('aria-invalid')
      }
    }
    const line = box('ev-amount', key, value)
    if (i) {
      const color = 'var(--ev-' + ((i - 1) % 6) + ')'
      const dot = el('i', 'ev-dot'),
        seg = el('i', '')
      dot.style.background = seg.style.background = color
      key.prepend(dot)
      segments.append(seg)
    }
    items.append(line)
  })
  function update() {
    const { spent, left } = budgetBalance(amounts)
    const label = left < 0 ? local('超支', 'Over budget') : local('结余', 'Balance')
    const balance = metric(label, money(Math.abs(left)))
    balance.classList.add(left < 0 ? 'ev-over' : 'ev-positive')
    head.replaceChildren(
      box(
        'ev-totals',
        metric(local('收入', 'Income'), money(amounts[0])),
        metric(local('支出', 'Expenses'), money(spent)),
        balance,
      ),
    )
    for (let i = 1; i < amounts.length; i++) {
      const part = spent ? amounts[i] / spent : 0
      shares[i].textContent = spent ? (part * 100).toFixed(1) + '%' : '—'
      segments.children[i - 1].style.width = part * 100 + '%'
    }
    ctx.summary =
      label +
      ' ' +
      money(Math.abs(left)) +
      unit +
      local('，总支出 ', ', total expenses ') +
      money(spent) +
      unit +
      local('。', '. ') +
      names.map((n, i) => n + ' ' + money(amounts[i])).join(local('、', ', '))
  }
  update()
  return box(
    'everyday',
    head,
    row(
      el('strong', '', local('支出构成', 'Expense breakdown')),
      note(local('单位 · ', 'Unit · ') + unit),
    ),
    segments,
    items,
    ...(fixed
      ? []
      : [
          note(
            local(
              '百分比为各项占总支出的比例。可填 0 到 1 亿，最多两位小数。',
              'Percentages show shares of total spending. Enter 0 to 100 million with up to two decimal places.',
            ),
          ),
        ]),
  )
}
export function everydayView(ctx) {
  return ctx.lesson.kind === 'plan'
    ? plan(ctx)
    : ctx.lesson.kind === 'decision'
      ? decision(ctx)
      : budget(ctx)
}
