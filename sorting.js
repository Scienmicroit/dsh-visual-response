import { cardinal } from './timeline.js'
import { sortNames, sorts } from './lessons.js'
import { sortMetrics, sortRun, sortTotal, validSortInput, verifiedSort } from './engine/steps.js'

// A hint may contain counts and indices calculated by the plugin, never
// user text, element values, titles or code. Do not reuse it on follow-ups.
const aliases = { quick: /快排/, bubble: /冒泡/, heap: /堆排|大(?:根|顶)堆.{0,64}排序/ }
function namedSorts(text) {
  return sorts.filter(
    (kind) =>
      text.includes(sortNames[kind]) ||
      aliases[kind]?.test(text) ||
      new RegExp('\\b' + kind + '[ -]?sort(?:ing)?\\b', 'i').test(text),
  )
}
// Direction, preparation and partition rules are algorithm-specific. For
// example, scanning left is normal for insertion, but changes bubble sort.
const variants = {
  insertion: /二分插入|折半插入|binary insertion/i,
  bubble:
    /从右向左|右往左|(?:不|禁用|去掉|关闭|取消).{0,4}提前|双向冒泡|right to left|no early (?:exit|stop)/i,
  quick:
    /首(?:位|元|项)|(?:第一个|最左).{0,6}(?:枢|基准)|三路|随机|双指针|挖坑|严格小于|first (?:element|pivot)|random pivot|three.way|\bHoare\b/i,
  heap: /小[根顶]堆|min.heap/i,
  merge:
    /自底向上|非递归|右(?:半|侧|边|段)?(?:多|较长)|左(?:半|侧|边|段)?(?:少|较短)|向下取整.{0,6}左|bottom.up|extra (?:item|element) (?:on|to) the right|right (?:side |half )?(?:larger|longer)/i,
  shell: /增量序列|自定义增量/,
  radix: /(?:二|八|十六)进制|\bMSD\b/i,
}
function variant(text, kind) {
  return /降序|从大到小|倒序排|自定义|\bdescending\b/i.test(text) || variants[kind]?.test(text)
}

export function differentSort(text, kind) {
  return variant(text, kind) || namedSorts(text).some((name) => name !== kind)
}

// Quantify properties over completed operations, never over animation frames.
// The same counts inform generation and verify explicit universal statements.
const pivotLanding =
  /(?:枢轴|基准)(?:元素|值)?(?:总是|始终|每次都|均)(?:落在|归位到|停在)(?:当前|本|子|的|区间|数组|序列){0,5}/
const eachPass = /每一?[趟轮](?:都|均)(?:要|需|需要|会|有|发生|进行了)?(?:元素)?/
const properties = {
  insertion: [['发生后移', (s) => s.shifts > 0, new RegExp(eachPass.source + '后移')]],
  bubble: [['发生交换', (s) => s.swaps > 0, new RegExp(eachPass.source + '交换')]],
  quick: [
    [
      '枢轴归位到区间右端',
      (s) => s.destination === s.hi,
      new RegExp(pivotLanding.source + '(?:最右端?|末尾|最后一位)'),
    ],
    [
      '枢轴归位到区间左端',
      (s) => s.destination === s.lo,
      new RegExp(pivotLanding.source + '(?:最左端?|开头|第一位)'),
    ],
  ],
}
function frequencies(kind, passes) {
  return (properties[kind] || []).map(([name, applies, pattern]) => ({
    pattern,
    count: passes.filter(applies).length,
    name,
  }))
}
function facts(run, en = false) {
  const { passes, side } = sortMetrics(run)
  const details = []
  if (passes.length && passes.length <= 12) {
    for (const [key, name, english] of [
      ['shifts', '后移次数', 'shifts'],
      ['comparisons', '比较次数', 'comparisons'],
      ['swaps', '实际交换次数', 'swaps'],
      ['gap', '增量', 'gaps'],
      ['place', '位权', 'place values'],
      ['heapSize', '剩余堆大小', 'remaining heap sizes'],
      ['destination', '落点下标（从 0 起）', 'destination indices (zero based)'],
    ])
      if (passes.every((s) => Number.isInteger(s[key])))
        details.push(
          (en ? english + ' in order: ' : name + '依次为 ') +
            passes.map((s) => s[key]).join(en ? ', ' : '、'),
        )
  }
  if (side && passes.length)
    details.push(
      en
        ? 'Sorted region grows from the ' + side
        : '有序区从' + (side === 'left' ? '左' : '右') + '端扩大',
    )
  if (run.kind === 'insertion' && passes.length)
    details.push(
      en
        ? 'Count the stopping key comparison unless at the left boundary'
        : '未到左边界时，比较次数含停止后移的那一次',
    )
  if (passes.length && (run.kind === 'merge' || run.kind === 'quick')) {
    const merge = run.kind === 'merge'
    const root = merge ? passes.at(-1) : passes[0]
    const left = merge ? root.mid + 1 : root.destination
    const right = root.hi - (merge ? root.mid : root.destination)
    details.push(
      merge
        ? (en ? 'First split, left/right lengths ' : '首次拆分左右长度 ') + left + ' + ' + right
        : (en ? 'First partition, left/pivot/right lengths ' : '首次分区左/枢轴/右长度 ') +
            left +
            ' + 1 + ' +
            right,
    )
    if (passes.length <= 12)
      details.push(
        (merge
          ? en
            ? 'Merge order (zero-based inclusive, left | right) '
            : '归并顺序（下标从 0 起，闭区间，左段 | 右段）'
          : en
            ? 'Partitions (zero-based inclusive, range → pivot index) '
            : '分区顺序（下标从 0 起，闭区间 → 枢轴落点）') +
          passes
            .map((s) =>
              merge
                ? s.lo + '..' + s.mid + '|' + (s.mid + 1) + '..' + s.hi
                : s.lo + '..' + s.hi + '→' + s.destination,
            )
            .join(', '),
      )
  }
  if (en) {
    const unit = { quick: 'partition', merge: 'merge', heap: 'extraction' }[run.kind] || 'pass'
    const suffix = run.count === 1 ? '' : unit === 'pass' ? 'es' : 's'
    return [run.kind + ' sort, ' + run.count + ' ' + unit + suffix, ...details].join('. ')
  }
  if (passes.length) {
    for (const { name, count } of frequencies(run.kind, passes))
      details.push('其中有 ' + count + ' ' + (run.unit === '趟' ? '趟' : '次') + name)
  }
  return [sortNames[run.kind] + sortTotal(run), ...details].join('。')
}

// A bare list is usable only if all the numbers belong to that one list.
// Ignore units, multiple examples, alternate algorithms and ambiguous fragments.
const numeric = /[+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:e[+-]?\d+)?/gi
function singleArray(text) {
  const arrays = [...text.matchAll(/[\[［]([^\[\]［］]+)[\]］]/g)]
  if (/[\[\]［］]/.test(text)) {
    if (arrays.length !== 1 || text.match(/[\[\]［］]/g).length !== 2) return
    return arrays[0][1].trim().split(/\s*[,，、]\s*|\s+/)
  }
  const matches = [...text.matchAll(numeric)]
  if (matches.length < 2 || matches.length > 50) return
  const first = matches[0].index,
    end = matches.at(-1).index + matches.at(-1)[0].length
  if (/[\w.+\-−、]$/.test(text.slice(0, first)) || /^[\w%+、]|^\.\d/.test(text.slice(end))) return
  const parts = text.slice(first, end).split(/\s*[,，、]\s*|\s+/)
  if (parts.length === matches.length && parts.every((v, i) => matches[i][0] === v)) return parts
}

export function sortGuide(text, en = false) {
  if (
    /\b(?:hint(?:s)? only|just a hint|no (?:answer|solution)|(?:do not|don['’]t) (?:give|reveal|show))\b/i.test(
      text,
    )
  )
    return ''
  if (text.length > 2400 || /\x60{3}|~~~|只提示|不要答案|先不.{0,3}(?:结果|答案)/.test(text)) return ''
  const kinds = namedSorts(text)
  if (kinds.length !== 1 || variant(text, kinds[0])) return ''
  const parts = singleArray(text)
  if (!parts) return ''
  if (parts.length > 50 || !parts.every((x) => /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(x)))
    return ''
  const input = parts.map(Number)
  if (!validSortInput(kinds[0], input)) return ''
  if (en)
    return (
      'Check text and figures against the built-in ascending run. ' +
      facts(sortRun(kinds[0], input), true) +
      '.'
    )
  return '本轮原数组按内置升序算法复算，正文与配图据此核对。' + facts(sortRun(kinds[0], input)) + '。'
}

// Only interpret a cardinal explicitly describing the whole run. Neither
// ordinal references nor recursion depth, examples or quoted mistakes qualify.
function claim(text, title = false) {
  if (
    text.length > 512 ||
    /[?？“”「」]|[不没无]需|假设|如果|假如|最多|最少|至少|至多|可能|例如|比如|最坏|最好|错误|误[认以]|并非|不是|仅看|只看|对比|相比|其他|另外|变体|合起来/.test(
      text,
    )
  )
    return
  const matches = [
    ...text.matchAll(/(\d+|[零一二两三四五六七八九十]+)\s*(趟|轮|次分区|次划分|次归并|次取堆?顶)/g),
  ]
  if (matches.length !== 1) return
  const m = matches[0],
    before = text.slice(0, m.index),
    after = text.slice(m.index + m[0].length)
  const total =
    /(?:一共|总共|共|合计|总计|总数|总趟数|趟数|需要|需)(?:为|是|计|需|需要|进行|执行|做|做了|进行了|执行了)?[：:\s]*$/.exec(
      before,
    )
  if (!total && !(title && (!before || /(?:排序|快排|堆排)(?:的|[\s：:·—-])*$/.test(before)))) return
  if (/^\s*(?:比较|交换|移动|以内|以上|以下|左右|或|到|至|[~～+\-])/.test(after)) return
  const count = cardinal(m[1])
  if (count === undefined) return
  return {
    count,
    unit: m[2] === '轮' ? '趟' : m[2].replace('划分', '分区').replace('取堆顶', '取顶'),
    prefix: before.slice(0, total?.index ?? before.length).replace(/的?\s*$/, ''),
    suffix: after,
  }
}

export function sortTitle(spec, p) {
  const c = claim(spec.title, true)
  if (!c) return spec.title
  const run = verifiedSort(spec, p)
  if (!run || c.unit !== run.unit || (spec.static && c.count === run.count)) return spec.title
  if (differentSort(spec.title, run.kind)) return spec.title
  // A playable card can change input after rendering. Its count belongs
  // to the current run, not a fixed heading for the original example.
  const prefix = c.prefix.replace(/[\s：:·—-]+$/, '')
  const total = spec.static ? (prefix ? '的 ' : '') + run.count + ' ' + run.unit : ''
  const title = (prefix + total + c.suffix).trim()
  return title && title.length <= 160 ? title : sortNames[run.kind]
}

export function sortConflict(prose, cards) {
  if (!cards.length) return
  const sentences = prose.replace(/[*_]/g, '').split(/(?<=[。！？!?])|\n/)
  const claims = sentences.map((s) => claim(s)).filter(Boolean)
  const assertions = sentences
    .filter((s) => s.length <= 512 && /总是|始终|每|均/.test(s))
    .map((s) => s.replace(/「[^「」]*」|“[^“”]*”/g, '').replace(/\s/g, ''))
    .filter(
      (s) =>
        !/[?？“”「」否]|如果|假如|假设|例如|比如|若|当.+时|仅当|最坏|最好|错误|误[认以]|并非|不是|不一定|并不|未必|可能|只有|对比|变体/.test(
          s,
        ),
    )
  if (!claims.length && !assertions.length) return
  // A static overview and its player may describe the same run. Two
  // different inputs or algorithms make prose attribution ambiguous.
  const inputs = new Map()
  for (const spec of cards) {
    const p = JSON.parse(spec.content)
    const run = verifiedSort(spec, p)
    if (!run) continue
    inputs.set(JSON.stringify([run.kind, run.frames[0].values]), run)
    if (inputs.size > 1) return
  }
  if (inputs.size !== 1) return
  const [run] = inputs.values()
  if (differentSort(prose, run.kind)) return
  const totals = claims.filter((c) => c.unit === run.unit)
  if (totals.length && totals.every((c) => c.count === totals[0].count) && totals[0].count !== run.count)
    return (
      '正文的排序计数与图卡不一致。按内置规则复算，' +
      facts(run) +
      '。初始、准备和结束均不额外计数，请核对并修正对应的正文和图题'
    )
  if (!run.count || !assertions.length) return
  const passes = run.stages.filter((s) => s.phase === 'pass')
  for (const { pattern, count, name } of frequencies(run.kind, passes)) {
    if (count < run.count && assertions.some((s) => pattern.test(s)))
      return (
        '正文将部分操作概括成了全部。' +
        name +
        '并非每次都成立。' +
        facts(run) +
        '。请按各次的实际情况修正概括'
      )
  }
}

// Only compare explicit completed operations for one unambiguous run.
// Ignore arbitrary examples, mixed algorithms, estimates and partial subarrays.
const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i])
function lists(text) {
  const result = []
  for (const [, body] of text.matchAll(/\[([+\-.\deE,，、\s]{1,720})\]/g)) {
    const fields = body.trim().split(/\s*[,，、]\s*|\s+/)
    if (fields.length <= 50 && fields.every((s) => s && Number.isFinite(Number(s))))
      result.push(fields.map(Number))
  }
  return result
}
function splitDisagrees(input, expected, drawings) {
  for (const spec of drawings) {
    if (!/拆分|划分|分解|递归树|分治|split|recursion|divid/i.test(spec.title)) continue
    const source =
      spec.type === 'diagram'
        ? spec.content
        : JSON.parse(spec.content)
            .nodes.map((n) => n?.label)
            .join('\n')
    const [root, left, right] = lists(source)
    if (right && same(root, input) && same([...left, ...right], input) && left.length !== expected)
      return true
  }
  return false
}
export function stepConflict(prose, cards, drawings, en, scene, onCorrection) {
  const sortsInAnswer = cards.filter((c) => c.numbers)
  if (
    !sortsInAnswer.length ||
    /变体|不同(?:例子|数组|算法)|另一(?:组|种)|对比|alternative|different (?:array|example|variant)/i.test(
      prose,
    )
  )
    return
  const card = sortsInAnswer[0]
  const kind = JSON.parse(card.content).kind
  if (
    sortsInAnswer.some((c) => JSON.parse(c.content).kind !== kind) ||
    namedSorts(prose).some((k) => k !== kind) ||
    (!scene?.sortGuide && variant(prose, kind))
  )
    return
  const input = card.numbers
  if (sortsInAnswer.some((c) => !same(input, c.numbers))) {
    if (scene?.sortGuide && sortsInAnswer.some((c) => c.static) && sortsInAnswer.some((c) => !c.static))
      return en
        ? 'Use the same original numbers in the summary and player.'
        : '排序总览和回放的输入不一致，请统一使用原题数组。'
    return
  }
  const run = sortRun(kind, input)
  if (!run.count) return
  const passes = run.stages.filter((s) => s.phase === 'pass')
  const merge = kind === 'merge'
  const expected = merge ? passes.at(-1).mid + 1 : 0
  const mismatch = () =>
    (en
      ? 'Align prose and figures with the player. '
      : '正文或配图的操作与播放器不一致，请按同一运行修正。') +
    facts(run, en) +
    (merge && input.length <= 12
      ? en
        ? '. Use a static merge lesson with view "tree".'
        : '。拆分树使用静态 merge 组件，content 中加 "view":"tree"。'
      : '')
  if (merge && splitDisagrees(input, expected, drawings)) return mismatch()
  for (const line of prose.replace(/[*_]/g, '').split(/\n|(?<=[。！？!?])/)) {
    if (
      line.length > 760 ||
      /[?？“”「」]|如果|假如|假设|例如|比如|若|错误|并非|不是|不一定|可能|另一|误以为|\b(?:if|could|might|wrong|suppose|example|not)\b/i.test(
        line,
      )
    )
      continue
    if (
      merge &&
      /首(?:次|轮)|第一(?:次|层)|原数组|顶层|根节点|first (?:split|division)|initial split/i.test(line)
    ) {
      const counts =
        /左(?:侧|段|半|边|组|半边|半段)?\s*(\d+)\s*个?\s*[,，、和+，]\s*右(?:侧|段|半|边|组|半边|半段)?\s*(\d+)/.exec(
          line,
        )
      if (counts && +counts[1] + +counts[2] === input.length && +counts[1] !== expected)
        return mismatch()
      const parts = lists(line)
      if (parts.length === 2 && same(parts.flat(), input) && parts[0].length !== expected)
        return mismatch()
    }
    // Only a full, explicitly temporary array in a single numbered pass.
    // Subarrays and alternative representations cannot be compared safely.
    const refs = [...line.matchAll(/第\s*(\d+)\s*[趟轮]|\bpass\s*(\d+)/gi)]
    if (refs.length === 1 && !merge && kind !== 'quick' && kind !== 'heap') {
      const n = Number(refs[0][1] || refs[0][2])
      const stage = passes[n - 1]
      const snapshot =
        /(?:数组暂时(?:变成|为|变为)|临时数组(?:为|是)|temporary array(?: is)?)\s*[:：=]?\s*(\[[+\-.\deE,，、\s]+\])/i.exec(
          line,
        )
      if (stage && snapshot && snapshot.index > refs[0].index) {
        const [values] = lists(snapshot[1])
        if (
          values?.length === input.length &&
          !run.frames.slice(stage.from, stage.to + 1).some((f) => same(f.values, values))
        ) {
          onCorrection?.()
          return en
            ? 'The stated temporary array does not occur in pass ' +
                n +
                '. Only give the verified pass result'
            : '第 ' + n + ' 趟的临时数组与回放不符，撤回该临时状态，仅说明已核对的本趟结果'
        }
      }
    }
    const match =
      /(?:第\s*(\d+)\s*(趟|轮|次归并|次合并|次分区|次划分|次取顶)|\b(pass|merge|partition|extraction)\s*#?(\d+))\s*(?:结束|完成)?(?:后|的结果|后数组|后的数组|后整个数组|后序列|result|results? in|produces|after)?\s*(?:为|是|得到|is|=|→|:|：)+\s*(\[[+\-.\deE,，、\s]+\])/i.exec(
        line,
      )
    if (!match) continue
    const unit = (match[2] || match[3]).toLowerCase()
    const phase = /合并|归并|merge/.test(unit)
      ? 'merge'
      : /分区|划分|partition/.test(unit)
        ? 'quick'
        : /取顶|extraction/.test(unit)
          ? 'heap'
          : 'pass'
    if (phase !== (['merge', 'quick', 'heap'].includes(kind) ? kind : 'pass')) continue
    const stage = passes[Number(match[1] || match[4]) - 1]
    const [values] = lists(match[5])
    if (stage && values?.length === input.length && !same(values, stage.values)) return mismatch()
  }
}
