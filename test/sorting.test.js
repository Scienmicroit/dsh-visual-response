import assert from 'node:assert/strict'
import test from 'node:test'
import { sorts, sortNames } from '../lessons.js'
import { sortRun, sortOverview, sortStage } from '../engine/steps.js'
import { sortGuide } from '../sorting.js'
import { sceneFor, sceneText } from '../scenes.js'
import { inlineSpec } from '../ui/inline.js'
import { problems } from '../repair.js'

const ascending = (a) => a.slice().sort((x, y) => x - y)
const sortCard = (kind, numbers, title = sortNames[kind], fixed = true) => ({
  type: 'lesson',
  title,
  numbers,
  static: fixed,
  content: { kind },
})
const fence = (card) => '\n\x60\x60\x60dsh-visual\n' + JSON.stringify(card) + '\n\x60\x60\x60\n'

// Independent checks: assert invariants on complete array states, not the
// implementation's exact number of playback frames or its displayed text.
function checkRun(kind, input) {
  const n = input.length,
    sorted = ascending(input)
  const { frames, stages, count, unit } = sortRun(kind, input)
  assert.deepEqual(frames[0].values, input)
  assert.deepEqual(frames.at(-1).values, sorted)
  const rows = sortOverview(kind, input)
  assert.equal(rows.length, 1 + count + Number(kind === 'heap' && n > 1))
  assert.equal(rows[0].badge, '初始')
  assert.equal(stages[0].phase, 'initial')
  assert.equal(stages.at(-1).phase, n === 1 ? 'initial' : 'complete')
  const intervals = n > 1 ? [[0, n - 1]] : []
  let next = 0,
    seen = 0
  for (const [index, s] of stages.entries()) {
    const { phase, pass, from, to, values } = s
    assert.equal(from, next)
    assert(from <= to)
    next = to + 1
    if (phase === 'pass') seen++
    assert.equal(pass, seen)
    assert.deepEqual(values, frames[to].values)
    for (let i = from; i <= to; i++) {
      assert.equal(frames[i].phase, phase)
      assert.equal(frames[i].pass, seen)
    }
    assert.deepEqual(ascending(values), sorted)
    if (phase !== 'complete') {
      assert.deepEqual(rows[index].values, values)
      if (phase !== 'initial') assert.equal(rows[index].badge, sortStage(kind, frames, from))
    }
    if (phase === 'build' || (phase === 'pass' && kind === 'heap')) {
      const size = n - seen
      for (let i = 1; i < size; i++) assert(values[(i - 1) >> 1] >= values[i])
      assert.deepEqual(values.slice(size), sorted.slice(size))
    }
    if (phase !== 'pass') continue
    const prev = stages[index - 1].values
    switch (kind) {
      case 'insertion':
        assert.deepEqual(values, [...ascending(input.slice(0, pass + 1)), ...input.slice(pass + 1)])
        assert.equal(s.shifts, input.slice(0, pass).filter((x) => x > input[pass]).length)
        break
      case 'selection':
        assert.deepEqual(values.slice(0, pass), sorted.slice(0, pass))
        assert.equal(s.comparisons, n - pass)
        break
      case 'bubble':
        assert.equal(s.comparisons, n - pass)
        assert.deepEqual(values.slice(n - pass), sorted.slice(n - pass))
        if (!s.swaps) assert.equal(pass, count)
        break
      case 'shell':
        assert.equal(s.gap, Math.floor(n / 2 ** pass))
        for (let j = s.gap; j < n; j++) assert(values[j - s.gap] <= values[j])
        break
      case 'quick': {
        const [lo, hi] = intervals.pop(),
          k = s.destination
        assert.deepEqual([s.lo, s.hi], [lo, hi])
        assert.equal(values[k], prev[hi])
        assert(values.slice(lo, k).every((x) => x <= values[k]))
        assert(values.slice(k + 1, hi + 1).every((x) => x > values[k]))
        if (k + 1 < hi) intervals.push([k + 1, hi])
        if (lo < k - 1) intervals.push([lo, k - 1])
        break
      }
      case 'merge':
        assert(s.lo <= s.mid && s.mid < s.hi)
        assert.deepEqual(values.slice(s.lo, s.hi + 1), ascending(input.slice(s.lo, s.hi + 1)))
        break
      case 'radix': {
        const mod = 10 ** pass
        assert.deepEqual(
          values,
          input.slice().sort((x, y) => (x % mod) - (y % mod)),
        )
        break
      }
    }
  }
  assert.equal(next, frames.length)
  assert.equal(count, seen)
  if (n === 1) assert.equal(count, 0)
  else {
    assert.equal(sortStage(kind, frames, frames.length - 1), '共 ' + count + ' ' + unit)
    if (kind === 'quick') assert.deepEqual(intervals, [])
    else if (kind === 'shell') assert.equal(count, Math.floor(Math.log2(n)))
    else if (kind === 'radix') assert.equal(count, String(Math.max(...input.map(Math.abs))).length)
    else if (kind === 'bubble') {
      // In a forward scan an element can travel left at most once. A
      // final unchanged scan is needed only if another scan is available.
      const displacement = input
        .map((v, i) => ({ v, i }))
        .sort((a, b) => a.v - b.v)
        .map((x, i) => x.i - i)
      assert.equal(count, Math.min(n - 1, Math.max(...displacement) + 1))
    } else assert.equal(count, n - 1)
  }
}
for (const kind of sorts)
  test(kind + ' validates stage boundaries over all 363 short arrays and large inputs', () => {
    const alphabet = [-12, 0, 3]
    for (let n = 1; n <= 5; n++) {
      for (let mask = 0; mask < 3 ** n; mask++) {
        checkRun(
          kind,
          Array.from({ length: n }, (_, i) => alphabet[Math.floor(mask / 3 ** i) % 3]),
        )
      }
    }
    for (const array of [
      Array(50).fill(0),
      Array.from({ length: 50 }, (_, i) => 50 - i),
      [1e12, 0, -1e12, 999, 2, -2],
    ])
      checkRun(kind, array)
  })

test('a one-turn hint uses only derived facts from one bounded array and one supported variant', () => {
  const hint = sceneFor('冒泡排序 [1031，1007，1029，1050] 一共要比较几次？ {{SECRET}}')
  const guide = sceneText(hint, true, true)
  assert.match(guide, /冒泡排序共 2 趟。比较次数依次为 3、2。实际交换次数依次为 2、0/)
  assert.doesNotMatch(guide + JSON.stringify(hint), /1031|1007|1029|1050|SECRET/)
  assert.doesNotMatch(sceneText(sceneFor('那为什么呢？', hint), true, true), /本轮原数组/)
  assert.match(sortGuide('直接插入排序［-8，-9，-9］'), /共 2 趟。后移次数依次为 1、1/)
  assert.match(sortGuide('quick sort [2,2,1,2]'), /3 次分区。落点下标（从 0 起）依次为 3、0、2/)
  assert.match(sortGuide('十进制基数排序 [10,899,-6]'), /3 趟。位权依次为 1、10、100/)
  assert.match(sortGuide('堆排序 [1]'), /共 0 次取顶/)
  for (const q of [
    '降序插入排序 [2,3,1]',
    '用选择排序和冒泡排序比较 [3,4,2]',
    '冒泡排序 [7,8] 和 [8,7]',
    '冒泡排序 [7,8] 不提前结束',
    '基数排序 [1,0.5]',
    '希尔排序 [3,eval(x)]',
    '插入排序 [0,1e999]',
    '快速排序 [3,4,2] 以第一个元素为枢轴',
    '快排 [[1,2]]',
    '堆排序 [' + Array(51).fill(2) + ']',
  ])
    assert.equal(sortGuide(q), '', q)
})
test('title checks use the unit and computed total, never the number of rows', () => {
  for (const [kind, title, result] of [
    ['bubble', '冒泡排序的十二轮演示', '冒泡排序的 1 趟演示'],
    ['heap', '堆排序共 8 次取顶', '堆排序的 2 次取顶'],
    ['quick', '快速排序的 5 次分区', '快速排序的 2 次分区'],
    ['merge', '归并排序的九次归并', '归并排序的 2 次归并'],
    ['radix', '基数排序的五轮结果', '基数排序的 1 趟结果'],
  ])
    assert.equal(inlineSpec(sortCard(kind, [1, 2, 3], title)).title, result)
  for (const title of [
    '归并排序需要 2 趟',
    '归并排序第九次归并',
    '归并排序最多 5 次归并',
    '归并排序前 3 次归并',
    '归并排序的 3 次归并',
  ]) {
    assert.equal(inlineSpec(sortCard('merge', [1, 2, 3, 4], title)).title, title)
  }
  assert.equal(
    inlineSpec(sortCard('insertion', [3, 2, 1], '插入排序的两轮结果', false)).title,
    '插入排序结果',
  )
})
test('one bounded semantic issue for contradictory totals, including mixed static/player answers', async () => {
  for (const kind of sorts) {
    const card = sortCard(kind, [3, 1, 2])
    const { unit, count } = sortRun(kind, card.numbers)
    const answer = fence(card) + fence({ ...card, static: false })
    const items = await problems('一共需要 **九' + unit + '**。' + answer)
    assert.equal(items.length, 1, kind)
    assert(items[0].includes('共 ' + count + ' ' + unit))
    assert.deepEqual(await problems('一共需要 ' + count + ' ' + unit + '。' + answer), [])
  }
  const a = fence(sortCard('insertion', [3, 2, 1]))
  for (const intro of [
    '需要 3 趟吗？',
    '这里最多需要 4 趟。',
    '第 4 趟',
    '若改成另一组数，可能需要 3 趟。',
    '不需要 3 趟。',
    '共 3 步',
    '共 3 次归并',
    '> 需要 3 趟',
    '\x60共 3 趟\x60',
    '\x60\x60\x60js\n需要 3 趟。\n\x60\x60\x60',
    '需要 3 趟。' + fence(sortCard('insertion', [3, 1, 4, 2])),
    '选择排序共 4 趟。',
  ])
    assert.deepEqual(await problems(intro + a), [], intro)
})

test('an absolute statement must hold at every operation boundary, even if the total is correct', async () => {
  for (const [kind, mixed, uniform, claim, fact] of [
    ['quick', [6, 2, 6, 4, 6], [1, 2, 3, 4], '枢轴总是落在当前区间的末尾', '有 2 次枢轴归位到区间右端'],
    ['quick', [3, 2, 4, 5], [3, 1], '基准值每次都归位到最左端', '有 1 次枢轴归位到区间左端'],
    ['bubble', [1, 3, 2, 4], [4, 3, 2, 1], '每趟都会交换', '有 1 趟发生交换'],
    ['insertion', [2, 1, 2], [3, 2, 1], '每一轮都需要后移', '有 1 趟发生后移'],
  ]) {
    const text = '按「题设规则」计算，' + claim
    const card = fence(sortCard(kind, mixed))
    const errors = await problems(text + '。' + card)
    assert.equal(errors.length, 1)
    assert(errors[0].includes(fact), errors[0])
    assert.deepEqual(await problems(text + '。' + fence(sortCard(kind, uniform))), [])
    for (const example of [
      '若输入有序，' + claim,
      claim + '吗？',
      '并非' + claim,
      '有人说“' + claim + '”',
      '原题要求判断「' + claim + '」',
    ])
      assert.deepEqual(await problems(example + card), [])
  }
})

test('variant detection is scoped to the algorithm and respects a specific problem statement', async () => {
  assert.match(sortGuide('插入排序 [2,1,2] 从右向左查找位置'), /共 2 趟/)
  assert.equal(sortGuide('冒泡排序 [2,1,2] 从右向左扫描'), '')
  assert.match(sortGuide('自底向上建堆的堆排序 [2,1,2]'), /2 次取顶/)
  assert.equal(sortGuide('自底向上归并排序 [2,1,2]'), '')
  assert.equal(
    (await problems('从右向左查找插入位置。共 3 趟。' + fence(sortCard('insertion', [2, 1, 2])))).length,
    1,
  )
  for (const title of ['三路快速排序共 3 次分区', '插入排序共 3 次分区'])
    assert.equal(inlineSpec(sortCard('quick', [1, 2, 3], title)).title, title)
})

import { sortTree } from '../engine/steps.js'
import { figureText } from '../ui/copy-text.js'
test('recursive trees project the stage boundaries for both algorithms without altering playback', () => {
  for (const kind of ['merge', 'quick']) {
    for (let n = 1; n <= 12; n++) {
      for (const values of [
        Array(n).fill(2),
        Array.from({ length: n }, (_, i) => ((13 * i + 1) % 7) - 3),
        Array.from({ length: n }, (_, i) => n - i),
      ]) {
        const run = sortRun(kind, values)
        const tree = sortTree(run)
        const visited = []
        function visit(node) {
          if (!node.children.length) {
            assert.equal(node.lo, node.hi)
            return
          }
          const stage = run.stages.find((s) => s.phase === 'pass' && s.pass === node.pass)
          assert.deepEqual([node.lo, node.hi], [stage.lo, stage.hi])
          const combined = node.children.flatMap((c) => c.values)
          if (kind === 'merge') {
            assert.deepEqual(combined, node.values)
            assert.equal(node.children[0].values.length, Math.ceil(node.values.length / 2))
          } else {
            assert.deepEqual(combined, stage.values.slice(node.lo, node.hi + 1))
            assert.equal(node.children.find((c) => c.pivot).lo, stage.destination)
            visited.push(node.pass)
          }
          node.children.forEach(visit)
          if (kind === 'merge') visited.push(node.pass)
        }
        visit(tree)
        assert.deepEqual(
          visited,
          Array.from({ length: run.count }, (_, i) => i + 1),
        )
        assert.deepEqual(tree.values, values)
      }
    }
  }
})
test('trees are bounded static projections, copied with the same groups', () => {
  const tree = { ...sortCard('merge', [5, 1, 4, 9, 2]), content: { kind: 'merge', view: 'tree' } }
  assert.match(figureText(inlineSpec(tree)), /\[5, 1, 4\] \| \[9, 2\]/)
  for (const item of [
    { ...tree, static: false },
    { ...tree, numbers: Array(13).fill(2) },
    { ...tree, content: { kind: 'heap', view: 'tree' } },
  ])
    assert.throws(() => inlineSpec(item))
})
test('unbracketed and bracketed sort hints agree across algorithms and skip ambiguous data', () => {
  for (const kind of sorts) {
    const name = sortNames[kind]
    const expected = sortGuide(name + ' [23,-5,0,4,-5]')
    assert(expected)
    for (const sep of ['、', '，', ', ', ' '])
      assert.equal(
        sortGuide(name + '对 23' + sep + '-5' + sep + '0' + sep + '4' + sep + '-5 做演示。'),
        expected,
      )
  }
  assert.match(
    sortGuide('归并排序是怎么工作的？用 8、3、6、1、5 给我一步一步演示一下。'),
    /首次拆分左右长度 3 \+ 2.*0\.\.1\|2\.\.2/,
  )
  assert.match(sortGuide('Show merge-sort for 11, 5, 7, 4, 7.', true), /left\/right lengths 3 \+ 2/)
  for (const q of [
    '归并排序 1,2 和 3,4',
    '插入排序 1,2,3 第2趟',
    '快排 1,2,x,3',
    '快排 1,2 和堆排序',
    '归并排序 1、2、3 右侧多一个',
    'quick sort 1,2,3, first pivot',
    '插入排序 2 3 4 只提示',
  ])
    assert.equal(sortGuide(q), '', q)
})
test('flag wrong split prose, drawings and full pass results, avoid comparisons and alternate inputs', async () => {
  const c = fence(sortCard('merge', [9, 4, 2, 1, 0], '回放', false))
  const d = fence({
    title: '拆分树',
    type: 'diagram',
    content: 'flowchart TD\n A["[9,4,2,1,0]"] --> B["左半 [9,4]"]\n A --> C["右半 [2,1,0]"]',
  })
  for (const answer of [d, '第一次拆成左 2 个、右 3 个。', 'First split: [9, 4] and [2, 1, 0].'])
    assert.match((await problems(answer + c))[0], /3 \+ 2/)
  assert.deepEqual(await problems('第一次拆成左 3 个、右 2 个。' + c), [])
  assert.deepEqual(await problems('如果第一次拆成左 2 个、右 3 个呢？' + c), [])
  const pair = fence(sortCard('merge', [9, 4, 1, 2, 0])) + c
  assert.equal((await problems(pair, undefined, false, sceneFor('归并排序 9、4、2、1、0'))).length, 1)
  assert.deepEqual(await problems(pair), [])
  const input = [4, 2, 5, 1]
  for (const kind of sorts) {
    const answer = fence(sortCard(kind, input))
    const run = sortRun(kind, input)
    const prefix = '第 1 ' + run.unit + '后：'
    assert.equal((await problems(prefix + '[1,2,3,4]' + answer)).length, 1, kind)
    assert.deepEqual(
      await problems(
        prefix + JSON.stringify(run.stages.find((s) => s.phase === 'pass').values) + answer,
      ),
      [],
    )
    assert.deepEqual(await problems('假如' + prefix + '[1,2,3,4]' + answer), [])
  }
})
