import assert from 'node:assert/strict'
import test from 'node:test'
import { parseInline } from '../ui/inline.js'
import { problems, registerRepair } from '../repair.js'
import { figureFacts } from '../run-counts.js'
import { sortOverview } from '../engine/steps.js'
import { seriesStats } from '../table.js'

const lesson = (kind, content = {}, numbers) => ({
  title: '演示',
  type: 'lesson',
  static: true,
  numbers,
  content: { kind, ...content },
})
const chart = (kind, series, labels = ['周一', '周二', '周三'], unit = '件') => ({
  title: '分组',
  type: 'chart',
  content: { kind, series, labels, unit },
})
const raw = (card) => JSON.stringify(card)
const facts = (card) => figureFacts(parseInline(raw(card)))
const fence = (card) => '\x60\x60\x60dsh-visual\n' + raw(card) + '\n\x60\x60\x60'
const audit = (card, prose, en = false) => problems(prose + '\n' + fence(card), undefined, en)
const paired = chart('bar', [
  ['甲', [15, 20, 36]],
  ['乙', [10, 12, 24]],
])
const sort = lesson('insertion', {}, [9, 2, 4, 4])
test('sort snapshot, overview and prose share key comparisons, shifts and direction', async () => {
  const r = facts(sort)
  assert.deepEqual(r.totals, { passes: 3, comparisons: 5, shifts: 3 })
  assert.deepEqual(
    r.passes.map((p) => p.comparisons),
    [1, 2, 2],
  )
  assert.match(sortOverview('insertion', sort.numbers)[2].code, /比较 2.*后移 1/)
  assert.match((await audit(sort, '第 2 轮中，4 只与 9 比较一次后停住。'))[0], /第 2 趟比较 2 次/)
  assert.match((await audit(sort, '观察每趟右端有序区如何扩大。'))[0], /左端/)
  assert.match((await audit(sort, '总共后移四次。'))[0], /后移 3/)
  assert.match((await audit(sort, 'Pass 3 requires 1 comparison.', true))[0], /comparisons = 2/)
  assert.match((await audit(lesson('selection', {}, [1, 2, 3]), '第1趟交换1次。'))[0], /交换 0/)
  assert.match((await audit(lesson('bubble', {}, [2, 3, 1]), '左侧有序区逐步扩大。'))[0], /右端/)
  for (const claim of [
    '从右向左查找。第 2 趟后移一次。',
    '第2轮与 9 比较一次。',
    '例如第2趟比较3次。',
    '第1轮和第2轮共比较3次。',
    '如果降序，第2趟比较1次。',
    '第 2 轮比较2次，后移1次。',
    '不是右侧有序区。',
    '> 第2趟比较了5次',
    '| 第2趟比较5次 |',
    '`第2趟比较5次`',
    '也可改用冒泡排序，观察右端有序区。',
  ])
    assert.deepEqual(await audit(sort, claim), [], claim)
})
test('a comparison checks every explicitly named operand in one series', async () => {
  const item = chart('line', [['降雨', [8, 4, 9]]], ['春', '夏', '秋'], '毫米')
  assert.match((await audit(item, '降雨在春（8 毫米）高于夏（4 毫米）和秋（9 毫米）。'))[0], /8 < 9/)
  assert.deepEqual(await audit(paired, '乙周一(10件)低于周三(24件)和周二(12件)。'), [])
  for (const line of [
    '降雨春(8毫米)不高于秋(9毫米)。',
    '降雨春(8厘米)高于秋(9毫米)。',
    '降雨春(8毫米)高于夏(4毫米)但低于秋(9毫米)。',
    '如果降雨春(8毫米)高于秋(9毫米)。',
    '降雨春(8毫米)高于秋(7毫米)。',
  ])
    assert.deepEqual(await audit(item, line), [])
  const sales = chart('line', [['Sales', [8, 4, 9]]], ['Q1', 'Q2', 'Q3'], 'kg')
  assert.match((await audit(sales, 'Sales Q3 (9 kg) is lower than Q1 (8 kg).', true))[0], /9 > 8/)
})
test('ranges compare the entire aligned series and never join unrelated charts', async () => {
  const claim = '甲每天本来就多约 7–12 件。'
  const extra = chart('bar', [['变化', [21, 14]]], ['甲', '乙'])
  const expected = ['逐项差值 1−2 范围 5 … 12']
  assert.deepEqual(await audit(paired, claim), expected)
  assert.deepEqual(await audit(paired, fence(extra) + '\n' + claim), expected)
  for (const line of [
    fence(paired) + '\n' + claim,
    '甲每天多约5–12件。',
    '乙每天少5至12件。',
    '甲每天多5–12万元。',
    '甲范围为15到36件。',
    '甲最高值为36件。',
    '周一甲最高值为15件。',
    '甲和乙最大值为50件。',
    '若换成另一种方案，' + claim,
    '每周甲平均值为22。',
    '甲最高值为36,000件。',
    '甲首尾增长了140%。',
    '甲整体增加21件。',
  ])
    assert.deepEqual(await audit(paired, line), [], line)
  assert.match((await audit(paired, '甲的范围为15至26件。'))[0], /15 … 36/)
  assert.match((await audit(paired, '乙最低值为8件。'))[0], /最小值 10/)
  assert.match((await audit(paired, '乙整体下降了14件。'))[0], /首尾变化 14/)
  assert.match((await audit(paired, '乙整体增长30%。'))[0], /140%/)
})
test('percentages respect rounding, sign, zero bases and distinct denominators', async () => {
  const pie = chart('pie', [['数量', [1, 2, 0]]], ['甲', '乙', '丙'])
  assert.equal(facts(pie).totals.sum, 3)
  assert.deepEqual(await audit(pie, '甲占比33.3%，乙占67%，丙占0%。'), [])
  assert.match((await audit(pie, '乙占比33%。'))[0], /第 2 项占比 66/)
  for (const start of [0, -1]) {
    assert.equal(seriesStats([start, 3]).rate, undefined)
    assert.deepEqual(await audit(chart('line', [['收入', [start, 0, 3]]]), '收入整体增长50%。'), [])
  }
  assert.deepEqual(await audit(paired, '甲整体增长14个百分点。'), [])
})
test('budget and plans retain their own units and initial scope', async () => {
  const budget = lesson('budget', {
    income: 5,
    items: [
      ['材料', 1.2],
      ['工具', 2.3],
    ],
  })
  assert.deepEqual(facts(budget).totals, { income: 5, spent: 3.5, left: 1.5 })
  assert.match((await audit(budget, '预算结余为2.5元。'))[0], /结余 1.5/)
  assert.deepEqual(await audit(budget, '调整后总支出为4元。总收入5万元。'), [])
  const tasks = lesson('plan', { stages: [{ name: '准备', tasks: ['阅读', '标记'] }] })
  assert.match((await audit(tasks, '共有3项任务。'))[0], /任务总数 2/)
  assert.deepEqual(await audit(tasks, '第一阶段共有1项任务。'), [])
})
test('one local correction, no raw claims or labels in steering, no retry on cancelled turn', async () => {
  let stop
  const notices = []
  registerRepair(
    {
      on: (_, fn) => {
        stop = fn
      },
    },
    () => true,
    () => ({ turn: 1 }),
  )
  const text = '保密品种最高值为20件。\n' + fence(chart('line', [['保密品种', [3, 7, 8]]]))
  const eventAt = () => ({
    type: 'assistant/message',
    data: { turn: 1, message: { content: [{ type: 'text', text }] } },
  })
  const agent = {
    session: { header: { version: 4 }, surface: { nodes: [1] }, eventAt },
    steer: (m) => notices.push(m),
  }
  await stop({ agent, turn: 1, signal: AbortSignal.abort() })
  assert.equal(notices.length, 0)
  await stop({ agent, turn: 1 })
  await stop({ agent, turn: 1 })
  assert.equal(notices.length, 1)
  assert.match(notices[0].content[0].text, /最大值 8.*只补充一句/)
  assert.doesNotMatch(JSON.stringify(notices[0].content), /保密品种|20件|dsh-visual/)
})
test('recover labelled vectors and pie pairs only when no data source competes', async () => {
  const item = chart('pie', [
    ['X', 2],
    ['Y', 6],
  ])
  delete item.content.labels
  assert.deepEqual(
    facts(item).series.map((x) => x.share),
    [25, 75],
  )
  const vector = { ...item, content: { kind: 'pie', unit: '件', labels: ['X', 'Y'], values: [2, 6] } }
  assert.deepEqual(facts(item), facts(vector))
  for (const extra of [
    { values: [-1, 3] },
    { values: [2] },
    { series: [['X', [2, 6]]] },
    { values: [2, '6'] },
  ]) {
    assert.throws(() => facts({ ...vector, content: { ...vector.content, ...extra } }))
  }
  assert.throws(() =>
    facts({
      ...item,
      content: {
        kind: 'bar',
        series: [
          ['X', 2],
          ['Y', 6],
        ],
      },
    }),
  )
})
test('gaps use absolute differences at every observation, at the stated frequency', async () => {
  const data = chart('line', [
    ['北', [8, 7, 12]],
    ['南', [4, 5, 6]],
  ])
  assert.match((await audit(data, '两个区域的差距逐日扩大。'))[0], /4 → 2.*50%, 50%/)
  assert.deepEqual(await audit(data, '两地差距逐月扩大。'), [])
  assert.deepEqual(await audit(paired, '两地差距逐日扩大。'), [])
  assert.deepEqual(await audit(data, '两地的差距并未逐日扩大。'), [])
})
test('explicit temporary arrays are matched against the entire pass, not just its last frame', async () => {
  assert.match((await audit(sort, '第 2 趟中，数组暂时变成 `[9,9,2,4]`。'))[0], /临时数组/)
  assert.deepEqual(await audit(sort, '第 2 趟中，数组暂时变成 `[2,9,9,4]`。'), [])
  assert.deepEqual(await audit(sort, '第 2 趟中，临时数组为 [2,4]。'), [])
  assert.deepEqual(
    sortOverview('insertion', sort.numbers).map((s) => s.sorted),
    [1, 2, 3, 4],
  )
  assert.equal(sortOverview('bubble', [3, 2, 1])[1].sorted, -1)
})
test('step scope survives semicolons until a new claim or sentence', async () => {
  for (const text of [
    '第 2 趟插入一个数；先移动较大的元素；一共后移 1 次。',
    '这一步从右向左查找；总计比较两次。',
    'Pass 1 inserts the next key; a total of 1 shift.',
  ])
    assert.deepEqual(await audit(sort, text), [])
  for (const text of [
    '第 2 趟后移一次；全程共后移 4 次。',
    '第 2 趟后移一次。总共后移 4 次。',
    '第 2 趟后移一次；\n总共后移 4 次。',
  ])
    assert.match((await audit(sort, text))[0], /全程后移 3/)
  assert.match((await audit(sort, '第1轮后移1次；第2轮后移2次。'))[0], /第 2 趟后移 1/)
  assert.match((await audit(paired, '甲的数据如下；甲最高值为40件。'))[0], /36/)
})
test('subtotals and uniqueness are distinct from global counts', async () => {
  for (const text of [
    '这一趟共比较 1 次。',
    '本轮合计后移两次。',
    '该阶段共比较了1次。',
    'This pass used a total of 1 comparison.',
  ])
    assert.deepEqual(await audit(sort, text), [])
  const run = lesson('insertion', {}, [6, 2, 3, 1])
  assert.match((await audit(run, '这一趟是唯一到达左边界的趟次，共比较3次。'))[0], /下标 0.*2.*1, 3/)
})
test('steady trends require every observation to agree at the given frequency', async () => {
  const item = chart('line', [
    ['城市用量', [8, 7, 12]],
    ['乡村用量', [4, 5, 6]],
  ])
  assert.match((await audit(item, '城市的增长则逐日稳定上升。'))[0], /8 → 7/)
  assert.match((await audit(item, '城市用量逐日下降。'))[0], /7 → 12/)
  for (const line of [
    '城市用量总体上升。',
    '城市用量没有逐日增加。',
    '城市用量逐月上升。',
    '城市用量周二起逐日上升。',
    '乡村用量逐日稳定上升。',
    '城市用量的增幅逐日上升。',
  ])
    assert.deepEqual(await audit(item, line), [], line)
})
