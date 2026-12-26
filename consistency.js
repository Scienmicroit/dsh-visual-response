import { cardinal } from './timeline.js'
import { differentSort } from './sorting.js'
import { seriesStats } from './table.js'

// Match only explicit claims with one scope. Never send labels or source text
// from the reply back through the plugin notice.
const uncertain =
  /[?？“”「」"|]|若|假[如设]|如果|例如|比如|可能|预计|预测|至少|至多|最多|最少|并非|不是|不一定|错误|误以为|仅看|只看|另一(?:个|组|种)?(?:方案|情况|例|情景|算法|数据|口径)|换成|调整后|改为|\b(if|not|might|suppose|example|could|would|instead|forecast)\b/i
const count = '(\\d{1,5}|[零一二两三四五六七八九十]{1,3})'
const pass = new RegExp('第' + count + '[趟轮]|\\bpass\\s*#?(\\d+)', 'ig')
const operations = [
  [
    'comparisons',
    '比较',
    new RegExp(
      '(?:比较(?:了|次数为?)?' + count + '次|' + count + '次比较|([0-9]+) (?:key )?comparisons?\\b)',
      'i',
    ),
  ],
  [
    'shifts',
    '后移',
    new RegExp('(?:后移(?:了|次数为?)?' + count + '次|' + count + '次后移|([0-9]+) shifts?\\b)', 'i'),
  ],
  [
    'swaps',
    '交换',
    new RegExp('(?:交换(?:了|次数为?)?' + count + '次|' + count + '次交换|([0-9]+) swaps?\\b)', 'i'),
  ],
]

const localCount =
  /趟|轮|这次|本次|该次|这一步|本步|其中|此时|这时|截至|累计|阶段|本段|插入\d|前\d+次|\b(pass|round|step|stage|so far)\b/i
const wholeRun =
  /全程|整个(?:过程|排序)|总(?:比较|交换|后移)次数|\b(?:overall|entire run|grand total)\b/i

function sortClaim(line, record, en, continuedStep) {
  const { side, passes, totals } = record
  if (
    !side ||
    !passes.length ||
    /局部|子数组|前\d+[趟轮]|从第|每次|边界检查|循环条件|自交换|下标比较/.test(line)
  )
    return
  const wrong =
    side === 'left'
      ? /右(?:端|侧)的?有序区|有序区(?:在|位于|从)右(?:端|侧)|sorted (?:suffix|region on the right)/i
      : /左(?:端|侧)的?有序区|有序区(?:在|位于|从)左(?:端|侧)|sorted (?:prefix|region on the left)/i
  if (wrong.test(line) && !/不|无|未|从[左右](?:端|侧)?向/.test(line))
    return en
      ? 'Sorted region grows from the ' + side
      : '有序区从' + (side === 'left' ? '左' : '右') + '端扩大'
  const refs = [...line.matchAll(pass)]
  if (refs.length > 1) return
  if (
    record.kind === 'insertion' &&
    /唯一(?:一次)?(?:到达|抵达|移到|插到|插入到)最?左(?:端|边界)/.test(line) &&
    !/不|未|没/.test(line)
  ) {
    const atLeft = passes.filter((p) => p.destination === 0)
    if (atLeft.length !== 1)
      return (
        (en ? 'Passes landing at index 0: ' : '落到下标 0 的趟数为 ') +
        atLeft.length +
        (atLeft.length > 0 && atLeft.length <= 12
          ? ' (' + atLeft.map((p) => p.pass).join(', ') + ')'
          : '')
      )
  }
  // A local subtotal is never evidence about the whole run.
  if (!refs.length && (localCount.test(line) || continuedStep)) return
  const n = refs.length ? cardinal(refs[0][1] || refs[0][2]) : undefined
  if (
    refs.length
      ? !passes[n - 1]
      : !/总共|一共|总计|合计|共(?:比较|交换|后移)|总(?:比较|交换|后移)次数|\btotal\b/i.test(line)
  )
    return
  const values = n ? passes[n - 1] : totals
  for (const [key, zh, pattern] of operations) {
    const match = pattern.exec(line)
    if (!match || values[key] === undefined) continue
    const claimed = cardinal(match.slice(1).find(Boolean))
    if (claimed === undefined || claimed === values[key]) continue
    if (
      /分别|每[趟轮]|逐[轮趟]|前[零一二三四五六七八九十]|(?:与|和|跟|对).{1,16}比较/.test(line) &&
      !/只(?:与|跟|和).{1,12}比较.{1,5}次后(?:停|结束)/.test(line)
    )
      continue
    if (/不|没|未/.test(line.slice(0, match.index))) continue
    return en
      ? (n ? 'Pass ' + n : 'Total') + ' ' + key + ' = ' + values[key]
      : (n ? '第 ' + n + ' 趟' : '全程') + zh + ' ' + values[key] + ' 次'
  }
}

const number = '([+-]?\\d{1,12}(?:\\.\\d{1,8})?)'
const range = new RegExp(number + '(?:至|到|~|～|–|—|-)' + number + '([^，,。；;]*)$')
const trend = new RegExp(
  '(?:首尾|全程|整体|总体|overall)(?:净)?(增长|上涨|增加|下降|减少|下跌|grewby|fellby)(?:了|约)?' +
    number +
    '(%?)(.*)$',
  'i',
)
const extreme = new RegExp(
  '(最高值|最低值|最大值|最小值|maximum|minimum)(?:是|为|is|=|约为)?' + number + '(.*)$',
  'i',
)
const share = new RegExp('(?:占比?|份额|share)(?:为|是|约|约为|is|=)?' + number + '%$', 'i')
function differs(raw, actual) {
  // Allow rounding to the precision shown, including half-way values.
  const tolerance = 0.5 * 10 ** -(raw.split('.')[1]?.length || 0)
  return (
    Number.isFinite(actual) &&
    Math.abs(Number(raw) - actual) > tolerance + Number.EPSILON * Math.max(1, Math.abs(actual)) * 4
  )
}
const fmt = (x) => Number(x.toPrecision(12))
function matchesUnit(suffix, unit) {
  return !suffix || (unit && suffix === unit)
}
// A comparison may have multiple right-hand operands. Require a named
// category and a matching measurement for each before comparing them.
const point = new RegExp('[（(]' + number + '([^()（）]{0,12})[）)]', 'g')
function pointOrder(tail, labels, data, unit, en) {
  if (/不|未|没|并非|除|或|非|可能|预计/.test(tail)) return
  const points = [...tail.matchAll(point)]
  if (points.length < 2) return
  let previous = 0,
    first,
    up
  for (const [i, m] of points.entries()) {
    const lead = tail.slice(previous, m.index)
    const ids = labels.flatMap((label, j) =>
      lead.endsWith(String(label).replace(/\s/g, '')) ? [j] : [],
    )
    if (ids.length !== 1 || !matchesUnit(m[2], unit)) return
    const j = ids[0],
      value = data[j]
    if (Number(m[1]) !== value) return
    previous = m.index + m[0].length
    if (!i) {
      first = j
      continue
    }
    const op = lead.slice(0, -String(labels[j]).replace(/\s/g, '').length)
    if (i === 1) {
      up =
        /^(?:短暂|明显|仍|略|显著|均|都|远|is|was)*(?:高于|大于|超过|多于|>|higherthan|greaterthan)$/i.test(
          op,
        )
      if (
        !up &&
        !/^(?:短暂|明显|仍|略|显著|均|都|远|is|was)*(?:低于|小于|少于|<|lowerthan|lessthan)$/i.test(op)
      )
        return
    } else if (!/^(?:和|及|与|、|and)$/i.test(op)) return
    const a = data[first]
    if (up ? a <= value : a >= value)
      return (
        (en ? 'points ' : '第 ') +
        (first + 1) +
        (en ? ' and ' : '、') +
        (j + 1) +
        (en ? ' values ' : ' 项数值 ') +
        a +
        (a === value ? ' = ' : a < value ? ' < ' : ' > ') +
        value
      )
  }
}
function reversal(data, growing) {
  return data.findIndex(
    (x, i) => i > 0 && (growing ? x < data[i - 1] : x > data[i - 1]) && fmt(x) !== fmt(data[i - 1]),
  )
}
function gapClaim(line, { series, labels }, en) {
  if (series.length !== 2 || labels.length < 3 || /部分|其中|期间|平均|不|未|累计|仅|前\d/.test(line))
    return
  const m = /(?:差距|差值|相差|差额)(逐日|逐天|逐期|逐月|逐年)(扩大|缩小|增加|减少|拉大|收窄)/.exec(line)
  if (!m || !samePeriod(m[1], labels)) return
  const [a, b] = series
  const gap = a.data.map((v, i) => Math.abs(v - b.data[i]))
  const growing = /扩大|增加|拉大/.test(m[2])
  const i = reversal(gap, growing)
  if (i < 1) return
  const rates = series.map((s) => s.rate)
  return (
    (en ? 'Absolute gap, points ' : '绝对差距，第 ') +
    i +
    ' → ' +
    (i + 1) +
    (en ? ' values ' : ' 项为 ') +
    fmt(gap[i - 1]) +
    ' → ' +
    fmt(gap[i]) +
    (rates.every(Number.isFinite)
      ? (en ? '. First-to-last changes by series ' : '。两组首尾变化率依次为 ') +
        rates.map((x) => fmt(x) + '%').join(', ')
      : '')
  )
}
function samePeriod(period, labels) {
  const unit = period[1]
  if (unit === '期') return true
  const days = /周[一二三四五六日天]|星期|日|号|^\d{4}-\d\d-\d\d$/
  const pattern = { 天: days, 日: days, 周: /^第?\d+周$/, 月: /月$/, 年: /年$|^\d{4}$/ }[unit]
  return labels.every((l) => pattern.test(l))
}
function directionClaim(line, series, labels, en) {
  const m =
    /(逐日|逐天|逐月|逐年|逐期)(?:稳定|稳步|持续|不断)?(上升|攀升|增长|增加|下降|下滑|减少)/.exec(line)
  if (
    !m ||
    !samePeriod(m[1], labels) ||
    /不|未|其中|阶段|期间|部分|同比|环比|增速|增长率|增幅|平均|累计|预计|回落|大致|基本|总体|整体|趋势/.test(
      line,
    )
  )
    return
  const subject = line
    .slice(0, m.index)
    .replace(/(?:的增长|的变化)?(?:则|一直在|一直|呈现|呈|保持|在|都|均|还)?$/, '')
  if (!subject || labels.some((l) => subject.includes(String(l)))) return
  // Accept a shortened name only when all names have the same suffix.
  const matches = series.filter(
    ({ name }) =>
      subject === name ||
      (subject.length >= 2 &&
        name.startsWith(subject) &&
        series.every((s) => s.name.endsWith(name.slice(subject.length)))),
  )
  if (matches.length !== 1) return
  const [s] = matches
  const i = reversal(s.data, /上升|攀升|增长|增加/.test(m[2]))
  if (i > 0)
    return (
      (en ? 'Series ' : '第 ') +
      (series.indexOf(s) + 1) +
      (en ? ', points ' : ' 组第 ') +
      i +
      ' → ' +
      (i + 1) +
      (en ? ' values ' : ' 项为 ') +
      s.data[i - 1] +
      ' → ' +
      s.data[i]
    )
}
function chartClaim(line, record, en, onlyPair) {
  const { series, unit, kind, labels } = record
  if (kind !== 'pie') {
    const gap = gapClaim(line, record, en) || (!onlyPair && directionClaim(line, series, labels, en))
    if (gap) return gap
  }
  const matches = series.filter((s) => s.name && line.includes(s.name.replace(/\s/g, '')))
  if (matches.length !== 1) return
  const [s] = matches
  const index = series.indexOf(s) + 1
  const prefix = en ? 'Series ' + index + ' ' : '第 ' + index + ' 组'
  const tail = line.slice(line.indexOf(s.name.replace(/\s/g, '')) + s.name.replace(/\s/g, '').length)
  if (kind === 'pie') {
    const m = share.exec(tail)
    if (m && !m.index && differs(m[1], s.share))
      return (en ? 'Slice ' + index + ' share ' : '第 ' + index + ' 项占比 ') + fmt(s.share) + '%'
    return
  }
  if (!onlyPair) {
    const order = pointOrder(tail, labels, s.data, unit, en)
    if (order) return prefix + order
  }
  if (
    labels.some((l) => String(l) && line.slice(0, line.length - tail.length).includes(String(l))) ||
    /其中|部分|期间|环比|同比|平均|累计|预计|贡献|增幅|涨幅|差额|单日/.test(line)
  )
    return
  const span = range.exec(tail)
  if (span && matchesUnit(span[3], unit)) {
    const heading = tail.slice(0, span.index)
    const pair =
      series.length === 2 &&
      /^(?:每天|每日|每周|每月|每年|每期|各期)(?:本来|都|就|均|还)*(?:多|高出|少|低于)约?$/.test(heading)
    if (pair && !samePeriod(heading, labels)) return
    if (!pair && (onlyPair || !/^(?:的)?(?:范围|取值范围|波动范围)(?:在|为|是|约为|约)?$/.test(heading)))
      return
    let stats = s,
      prefixIndex = index
    if (pair) {
      const other = series[2 - index]
      const sign = /少|低于/.test(heading) ? -1 : 1
      if (sign < 0) prefixIndex = 3 - index
      stats = seriesStats(s.data.map((v, i) => (v - other.data[i]) * sign))
    }
    if (
      [stats.min, stats.max].every(Number.isFinite) &&
      (differs(span[1], stats.min) || differs(span[2], stats.max))
    )
      return (
        (pair
          ? (en ? 'Pointwise difference ' : '逐项差值 ') + prefixIndex + '−' + (3 - prefixIndex) + ' '
          : prefix) +
        (en ? 'range ' : '范围 ') +
        fmt(stats.min) +
        ' … ' +
        fmt(stats.max)
      )
  }
  if (onlyPair) return
  const m = extreme.exec(tail)
  if (m && /^的?$/.test(tail.slice(0, m.index)) && matchesUnit(m[3], unit)) {
    const max = /高|大|max/i.test(m[1]),
      value = max ? s.max : s.min
    if (differs(m[2], value))
      return prefix + (max ? (en ? 'maximum ' : '最大值 ') : en ? 'minimum ' : '最小值 ') + fmt(value)
  }
  const change = trend.exec(tail)
  if (!change || change.index || !matchesUnit(change[4], change[3] ? '' : unit)) return
  const percent = Boolean(change[3])
  const delta = percent ? s.rate : s.delta
  const down = /下降|减少|下跌|fell/i.test(change[1])
  if (differs(change[2], down ? -delta : delta))
    return prefix + (en ? 'last vs first ' : '首尾变化 ') + fmt(delta) + (percent ? '%' : '')
}

const amount = new RegExp('(?:总支出|支出合计|总收入|最终结余|预算结余)(?:为|是|=)?' + number + '(.*)$')
export function factConflict(prose, records, en = false) {
  if (!records.length || records.some((r) => !r)) return
  let record = records[0]
  const multi = records.length > 1
  if (multi) {
    // Only one chart may support a pointwise comparison. Never join records.
    if (records.some((r) => !r.series)) return
    const pairs = records.filter((r) => r.kind !== 'pie' && r.series.length > 1)
    if (pairs.length !== 1) return
    record = pairs[0]
  }
  if (record.passes && differentSort(prose, record.kind)) return
  let stepScope = false
  for (const part of prose.split(/(?<=[。！？!?；;\n])|\.(?=\s|$)/)) {
    const sentence = part.replace(/[；;]$/, '')
    // A subtotal after a semicolon can still refer to the preceding step.
    const continuedStep = stepScope && !wholeRun.test(sentence)
    stepScope = !!record.passes && part !== sentence && (continuedStep || localCount.test(sentence))
    if (
      sentence.length > 400 ||
      uncertain.test(sentence) ||
      /\d,\d{3}|前.{1,5}名|截至|单独看|按年|取整/.test(sentence)
    )
      continue
    const line = sentence
      .replace(/[*_。！!]/g, '')
      .replaceAll('−', '-')
      .trim()
    if (!line) continue
    const compact = line.replace(/\s/g, '')
    if (record.passes) {
      const error = sortClaim(
        /[趟轮]|总计|共|有序区/.test(line) ? compact : line,
        record,
        en,
        continuedStep,
      )
      if (error) return error
    } else if (record.series) {
      for (const clause of compact.split(/[，,]/)) {
        const error = chartClaim(clause, record, en, multi)
        if (error) return error
      }
    } else if (record.kind === 'budget') {
      const m = amount.exec(compact)
      if (!m || !matchesUnit(m[2], record.unit ?? '元') || /每|第|部分|其中/.test(compact)) continue
      const key = /支出/.test(m[0]) ? 'spent' : /收入/.test(m[0]) ? 'income' : 'left'
      if (differs(m[1], record.totals[key]))
        return (
          (en ? key : { income: '总收入', spent: '总支出', left: '结余' }[key]) +
          ' ' +
          record.totals[key]
        )
    } else if (record.kind === 'plan') {
      const m = /(?:总共|合计|共有|总计)(\d+)项任务$/.exec(compact)
      if (m && !/阶段|其中|剩余|已完成/.test(compact) && Number(m[1]) !== record.totals.tasks)
        return (en ? 'Total tasks ' : '任务总数 ') + record.totals.tasks
    }
  }
}
