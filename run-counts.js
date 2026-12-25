import { linear } from './lessons.js'
import { systems, replacement, schedulers } from './systems.js'
import { systemFrames, systemState } from './engine/systems.js'
import { graphTrace, linearSteps, structureState, treeTrace } from './engine/traversal.js'
import { cardinal } from './timeline.js'
import { verifiedSort, sortMetrics } from './engine/steps.js'
import { budgetBalance, everydayState } from './everyday.js'
import { chartFacts } from './table.js'

// Input here is a single, already validated lesson. Derive facts from the
// same simulation as the player. Never infer a count from a list of pictures.
function operationTotals(p) {
  if (p.kind === 'tree' || p.kind === 'graph') {
    const { order, start } = structureState(p)
    const visits = p.kind === 'tree' ? treeTrace(p.nodes, order).visits : graphTrace(p, order, start)
    return { visits: visits.length }
  }
  if (!linear.includes(p.kind) && !systems.includes(p.kind)) return
  const state = linear.includes(p.kind) ? structureState(p) : systemState(p)
  const end = linear.includes(p.kind) ? linearSteps(p, state.ops).at(-1) : systemFrames(p, state).at(-1)
  switch (p.kind) {
    case 'paging':
      return {
        visits: end.hits + end.faults,
        faults: end.faults,
        hits: end.hits,
        evictions: end.replacements,
      }
    case 'schedule':
      return { finish: end.time, busy: end.busy, idle: end.idle }
    case 'pipeline':
      return { cycles: end.cycle, stalls: end.stalls }
    default:
      if (!state.ops.length) return
      return {
        records: state.ops.length,
        executed: end.executed,
        ...(p.kind === 'pv' ? { semaphore: end.value } : { size: end.values.length }),
      }
  }
}

// Audit only validated inputs in their original state, never subsequent edits.
export function figureFacts(spec) {
  if (!['chart', 'lesson'].includes(spec.type)) return
  const p = JSON.parse(spec.content)
  let result
  if (spec.type === 'chart') result = chartFacts(p)
  else if (p.kind === 'budget') {
    const { amounts } = everydayState(p, {})
    result = { totals: { income: amounts[0], ...budgetBalance(amounts) } }
  } else if (p.kind === 'plan') {
    result = { totals: { stages: p.stages.length, tasks: everydayState(p, {}).done.length } }
  } else {
    const run = verifiedSort(spec, p)
    if (run) return { kind: run.kind, ...sortMetrics(run) }
    const totals = operationTotals(p)
    if (totals) result = { totals }
  }
  if (result) return { kind: p.kind, unit: p.unit, labels: p.labels, ...result }
}

// Require an explicit whole-run statement. In particular "第 3 次" and
// "前 3 次" are not totals. Skip comparisons or hypothetical alternatives.
const rules = {
  visits: ['访问', '次', /共N次访问|共访问了?N(?:次|个(?:不同的?)?[顶结节]点)/],
  faults: ['缺页', '次', /共(?:发生了?)?N次缺页|共缺页了?N次|缺页总(?:次)?数为?N次?/],
  hits: ['命中', '次', /共N次命中|共命中了?N次|命中总(?:次)?数为?N次?/],
  evictions: ['置换', '次', /共N次(?:页面)?置换|共(?:置换|淘汰)了?N次/],
  finish: ['全部完成时刻', '', /(?:全部|最后)完成时刻为?[tT]?=?N/],
  busy: ['CPU 运行', '', /CPU共(?:实际)?(?:运行|工作|忙碌)了?N(?:个)?时间单位/i],
  idle: ['CPU 空闲', '', /CPU共空闲了?N(?:个)?时间单位/i],
  cycles: ['总周期', '拍', /共(?:需要|用时|耗时|需|用)?N(?:拍|个?(?:时钟)?周期)/],
  stalls: ['停顿', '拍', /共停顿了?N(?:拍|个?(?:时钟)?周期)/],
  records: ['操作记录', '次', /共(?:(?:记录|尝试)了?)?N次操作/],
  executed: ['实际执行', '次', /共(?:实际)?执行了?N次操作|实际执行了?N次操作/],
  size: ['最终长度', '', /最终(?:队列|栈|链表)(?:长度为N|中?(?:有|剩下?)N个(?:元素|结点|节点))/],
  semaphore: ['最终 S =', '', /最终(?:信号量)?S(?:的值)?(?:为|=)N/],
}
const number = '(\\d{1,4}|[零一二两三四五六七八九十]{1,3})'
const patterns = Object.fromEntries(
  Object.entries(rules).map(([key, [, , pattern]]) => [
    key,
    new RegExp(
      '(?:' +
        pattern.source.replaceAll('N', key === 'semaphore' ? '(-?\\d{1,4})' : number) +
        ')(?=[。！,，、：:；;]|$)',
      pattern.flags + 'g',
    ),
  ]),
)

export function runConflict(prose, spec, record) {
  if (!/共|合计|总计|总数|总次数|完成时刻|实际执行|最终/.test(prose + '\n' + spec.title)) return
  const p = JSON.parse(spec.content)
  const totals = (record ?? figureFacts(spec))?.totals
  if (!totals || !Object.keys(totals).every((key) => Object.hasOwn(rules, key))) return
  const policies = p.kind === 'paging' ? replacement : p.kind === 'schedule' ? schedulers : []
  if (
    policies.some(
      (name) => name !== (p.policy ?? policies[0]) && new RegExp('\\b' + name + '\\b', 'i').test(prose),
    )
  )
    return
  if (
    /对比|相比|另一|如果|假设|若改|换成|切换|不同策略|有无转发|启用和禁用|多种|变体|假如|后续假想|另行执行|再执行一次/.test(
      prose,
    )
  )
    return
  if (
    p.kind === 'pipeline' &&
    ((p.forwarding ?? true) ? /无转发|不转发|没有转发|关闭转发/ : /有转发|开启转发/).test(prose)
  )
    return
  const sentences = [prose, spec.title]
    .flatMap((text) => text.split(/(?<=[。！？!?])|\n/))
    .filter(
      (s) =>
        s.length <= 512 &&
        !/[?？“”「」]|不共|不一定|并非|不是|错误|误[认以]|若|假如|只看|至少|至多|最多|最少|例如|比如|可能|理想|理论|第.{0,6}(?:次|拍|步)|前.{0,5}(?:次|拍|步)|到目前|截至|此时|其中/.test(
          s,
        ),
    )
    .map((s) =>
      s
        .replace(/[\s*_]/g, '')
        .replace(/合计|总计/g, '共')
        .replaceAll('−', '-'),
    )
  for (const [key, actual] of Object.entries(totals)) {
    const found = new Set()
    for (const text of sentences) {
      for (const m of text.matchAll(patterns[key])) {
        const raw = m.slice(1).find(Boolean)
        const count = key === 'semaphore' ? Number(raw) : cardinal(raw)
        if (count !== undefined) found.add(count)
      }
    }
    if (found.size !== 1 || found.has(actual)) continue
    const values = Object.entries(totals)
      .map(([k, n]) => [rules[k][0], n, rules[k][1]].join(' ').trim())
      .join('，')
    return (
      '正文或图题与图卡的计数不一致。按图卡初始设置复算，' +
      values +
      '。初始画面不额外计数，请核对原题与图文。'
    )
  }
}
