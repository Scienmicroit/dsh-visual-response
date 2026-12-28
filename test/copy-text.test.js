import assert from 'node:assert/strict'
import test from 'node:test'
import { figureText } from '../ui/copy-text.js'

const card = (type, data, more) => ({ title: '示例', type, content: JSON.stringify(data), ...more })
test('排序文字区分初始、趟数和播放步，静态不采用旧的交互输入', () => {
  const item = card('lesson', { kind: 'insertion' }, { numbers: [5, 2, 4, 1] })
  assert.match(figureText(item, { frame: 0 }), /初始状态\n第 1 \/ 13 步/)
  assert.match(figureText(item, { frame: 2 }), /第 1 趟\n第 3 \/ 13 步/)
  assert.match(figureText(item, { frame: 12 }), /共 3 趟\n第 13 \/ 13 步/)
  const overview = figureText({ ...item, static: true }, { state: { numbers: [1] } })
  assert.match(overview, /初始\n\[5, 2, 4, 1\]/)
  assert.match(overview, /第 3 趟\n\[1, 2, 4, 5\]/)
  assert.doesNotMatch(overview, /第 4 趟|步/)
})

test('图表保留可见系列、横轴窗口、零值、单位和图注', () => {
  const spec = card(
    'chart',
    {
      kind: 'line',
      labels: ['一月', '二月', '三月'],
      unit: '人',
      series: [
        { name: '到访', data: [10, 0, 21] },
        { name: '预订', data: [1, 2, 3] },
      ],
    },
    { description: '按月统计' },
  )
  const text = figureText(spec, { view: { hidden: ['预订'], zoom: [50, 100] } }, '预订')
  assert.match(text, /^示例\n单位 人\n横轴显示范围 50% 至 100%/)
  assert.ok(text.includes('| 二月 | 0 |\n| 三月 | 21 |\n按月统计'))
  assert.doesNotMatch(text, /一月|预订/)
})

test('饼图按照类别隐藏，散点图保留负坐标', () => {
  const pie = card('chart', {
    kind: 'pie',
    labels: ['开始', '结束'],
    series: [{ name: '时长', data: [1, 25] }],
  })
  assert.doesNotMatch(figureText(pie, { view: { hidden: ['结束'] } }), /结束|25/)
  const scatter = card('chart', {
    kind: 'scatter',
    series: [
      {
        name: '参数',
        data: [
          [-1, 0],
          [0, 1.2],
        ],
      },
    ],
  })
  assert.match(figureText(scatter), /参数 +\(-1, 0\)、\(0, 1\.2\)/)
})

test('复制画板沿用原组件索引和表格的筛选、排序、缺失值处理', () => {
  const board = card('board', {
    items: [
      { kind: 'metric', label: '进度', value: 0, unit: '%' },
      { kind: '不支持', title: '跳过此项' },
      {
        kind: 'table',
        columns: ['项目', '金额', '备注'],
        rows: [
          ['图书', 12, null],
          ['电影', 15, true],
          ['图册', 2, 'A|B'],
          ['图像', 5],
        ],
      },
      { kind: 'calendar', events: [{ date: '2026-10-01', name: '复习' }] },
    ],
  })
  const state = { table2: { query: '图', column: 1, order: 1 }, calendar3: [0] }
  const text = figureText(board, { state })
  assert.match(text, /进度 0%[\s\S]+筛选「图」\n按金额升序/)
  assert.ok(text.includes('| 图册 | 2 | A\\|B |\n| 图书 | 12 | — |'))
  assert.ok(text.includes('[x] 2026-10-01 复习'))
  assert.doesNotMatch(text, /电影|跳过此项|图像/)
  assert.match(figureText(board, { state: { table2: { query: '找不到' } } }), /没有匹配的行/)
})

test('连线输出文字、方向和独立节点，跳过无效连线和内部标识', () => {
  const spec = card('drawing', {
    nodes: [
      { id: 'id1', label: '甲' },
      { id: 0, label: '乙' },
      { id: 'id3', label: '丙' },
    ],
    edges: [['id1', 0, '满足'], { from: 0, to: 'id1', arrow: false }, ['id1', '未知', '不应出现']],
  })
  assert.equal(figureText(spec), '示例\n甲（满足） → 乙\n乙 — 甲\n丙')
})

test('排序与线性结构使用当前用户输入和操作记录', () => {
  const spec = card('lesson', { kind: 'insertion' }, { numbers: [7, 9] })
  assert.match(
    figureText(spec, { frame: 2, state: { numbers: [3, 1] } }),
    /第 3 \/ 5 步\n\[3, 3\]\nkey = 1\n待写下标 0/,
  )
  const stack = card('lesson', { kind: 'stack', items: [1] })
  assert.match(
    figureText(stack, { frame: 1, state: { ops: [['push', 5]] } }),
    /操作 1 \/ 1\npush\(5\)\n\[1, 5\]/,
  )
})

test('交互轨迹只给当前步，静态轨迹保留所有可见状态', () => {
  const spec = card('lesson', {
    kind: 'trace',
    names: ['计数'],
    steps: [
      { values: [0], note: '初始化' },
      { values: [1], note: '执行完毕', code: 'secret()' },
    ],
  })
  assert.equal(figureText(spec), '示例\n快照 1 / 2\n计数 = 0\n初始化')
  const text = figureText({ ...spec, static: true })
  assert.match(text, /初始化[\s\S]+计数 = 1\n执行完毕/)
  assert.doesNotMatch(text, /secret/)
})

test('只复制当前测验的题干和选项，隐藏未揭晓的答案', () => {
  const q = {
    question: '取值？',
    options: ['真', '假'],
    answer: 0,
    why: '未公开的解析',
    hint: '未公开的提示',
  }
  const quiz = card('lesson', { kind: 'quiz', ...q })
  const set = card('lesson', { kind: 'quizSet', questions: [{ ...q, question: '其他题' }, q] })
  assert.equal(figureText(quiz), '示例\n取值？\nA. 真\nB. 假')
  assert.equal(figureText(set, { state: { current: 1 } }), figureText(quiz))
})

test('动态参数和可见文本可复制，程序、图表 ID、内部键和无效内容不会进入结果', () => {
  const spec = card(
    'function',
    { curves: [{ name: '曲线', expr: 'unsafe()' }] },
    { id: 'private', controls: [{ label: '频率', key: 'internal', value: 2 }] },
  )
  assert.equal(figureText(spec, { state: { internal: 0 } }), '示例\n频率 = 0\nx ∈ [-10, 10]\n曲线')
  for (const type of ['diagram', 'svg', 'surface', 'interactive', 'chart']) {
    const source = { title: '图', type, content: 'secret()' }
    assert.equal(figureText(source, null, '可见文字'), '图\n可见文字')
    assert.equal(figureText(source), '图')
  }
})

test('树的左右分支和图的访问状态与当前步相符', () => {
  const tree = card('lesson', { kind: 'tree', nodes: ['根', '左', '右'], order: 'postorder' })
  const text = figureText(tree, { frame: 2 })
  assert.match(text, /根 左→ 左，根 右→ 右\n已访问 左 → 右$/)
  const graph = card('lesson', {
    kind: 'graph',
    nodes: ['甲', '乙', '丙'],
    edges: [
      [0, 1],
      [1, 2],
    ],
  })
  assert.match(figureText(graph, { frame: 1, state: { start: 2 } }), /已访问 丙$/)
})

test('盒图按语义分支还原嵌套伪代码，未显示的代码不应加入轨迹', () => {
  const diagram = {
    kind: 'ns',
    trueSide: 'right',
    blocks: [
      'i = 0',
      { until: 'i ≥ 5', body: [{ if: 'i > 0', then: [{ call: '打印 i' }] }, 'i = i + 1'] },
      {
        switch: 'i',
        cases: [
          ['5', ['结束']],
          ['其他', ['继续']],
        ],
      },
    ],
  }
  const text = figureText(card('lesson', diagram))
  assert.ok(
    text.includes('重复\n  如果 i > 0\n    调用 打印 i\n  否则\n    跳过\n  i = i + 1\n直到 i ≥ 5'),
  )
  assert.ok(text.includes('按 i 选择\n  分支 5\n    结束\n  分支 其他\n    继续'))
})

test('单题作答即展示卡内解析，组卷等所有题提交后才展示解析', () => {
  const q = {
    question: '判断',
    options: ['甲', '乙'],
    answer: 0,
    why: '标准解析',
    hint: '提示词',
    feedback: ['', '错因'],
  }
  const quiz = card('lesson', { kind: 'quiz', ...q })
  const before = figureText(quiz, { state: { choice: 1 } })
  assert.match(before, /我的选择 B\n错因/)
  assert.match(before, /正确选项 A\n标准解析/)
  assert.doesNotMatch(before, /提示词/)
  assert.match(figureText(quiz, { state: { choice: 1, reveal: true } }), /正确选项 A\n标准解析/)
  assert.match(figureText(quiz, { state: { choice: 0 } }), /正确选项 A\n标准解析/)
  assert.doesNotMatch(figureText(quiz, { state: { reveal: true } }), /标准解析/)
  const set = card('lesson', { kind: 'quizSet', questions: [q, { ...q, why: '下一题的解析' }] })
  for (const state of [
    { answers: [1, 0] },
    { submitted: true, answers: [1, null] },
    { submitted: true, answers: [1, 9] },
  ]) {
    assert.doesNotMatch(figureText(set, { state }), /解析|错因|正确选项/)
  }
  const text = figureText(set, { state: { submitted: true, answers: [1, 0] } })
  assert.match(text, /错因\n正确选项 A\n标准解析/)
  assert.doesNotMatch(text, /下一题/)
})

test('横排和竖排组卷复制全部可见题目，交卷后逐题匹配选择、判定与解析', () => {
  const questions = [
    { question: '甲题', options: ['真', '假'], answer: 0, why: '甲解析', hint: '甲提示' },
    { question: '乙题', options: ['蓝', '绿'], answer: 1, why: '乙解析', feedback: ['乙错因', ''] },
  ]
  for (const layout of ['vertical', 'horizontal']) {
    const set = card('lesson', { kind: 'quizSet', layout, questions })
    const copy = (state) => figureText(set, { state })
    for (const state of [{ answers: [0, 0] }, { answers: [0, null], submitted: true }]) {
      assert.match(copy(state), /1\. 甲题[\s\S]+2\. 乙题/)
      assert.doesNotMatch(copy(state), /解析|错因|正确选项|答对了|答错了/)
    }
    const text = copy({ current: 1, answers: [0, 0], submitted: true })
    const numbered = questions.map((q, i) => ({ ...q, question: i + 1 + '. ' + q.question }))
    const numberedSet = card('lesson', { kind: 'quizSet', layout, questions: numbered })
    assert.equal(
      figureText(numberedSet, { state: { current: 1, answers: [0, 0], submitted: true } }),
      text,
    )
    const numeric = card('lesson', {
      kind: 'quizSet',
      layout,
      questions: [
        { ...questions[0], question: '1.25 的倒数？' },
        { ...questions[1], question: '2、3、5 的公因数？' },
      ],
    })
    assert.match(figureText(numeric), /1\. 1\.25[\s\S]*2\. 2、3、5/)
    assert.match(text, /1\. 甲题[\s\S]+我的选择 A\n答对了\n正确选项 A\n甲解析/)
    assert.match(text, /2\. 乙题[\s\S]+我的选择 A\n答错了\n乙错因\n正确选项 B\n乙解析/)
    const retry = copy({ current: 1, answers: [0, null], retry: [1] })
    assert.match(retry, /2\. 乙题/)
    assert.doesNotMatch(retry, /甲题|解析|错因|正确选项/)
  }
})

test('数学表达式使用受限语法校验后代入实时参数', () => {
  const spec = card(
    'function',
    {
      curves: [
        { name: '例一', expr: 'scale*Math.sin(x)**2' },
        { name: '例二', expr: '(()=>42)()' },
        { name: '隐藏', expr: 'Math.cos(x)' },
      ],
    },
    { controls: [{ key: 'scale', label: '系数', value: 1 }] },
  )
  const text = figureText(spec, { state: { scale: 3 }, view: { hidden: ['隐藏'] } })
  assert.ok(text.includes('系数 = 3\nx ∈ [-10, 10]\n例一 · y = (3)*sin(x)^2\n例二'))
  assert.doesNotMatch(text, /42|Math\.|隐藏|scale/)
  const sine = card('lesson', { kind: 'sine', a: 1, w: 2 })
  assert.match(figureText(sine, { state: { w: 3 } }), /振幅 A = 1，角频率 ω = 3/)
})

test('Mermaid 绘制失败时只回退到可提取的标签，安全识别的分支关系与条件', () => {
  const diagram = {
    type: 'diagram',
    title: '示例',
    content: 'flowchart TD\n idA["开始"] --> idB{判断}\n%% hid[隐藏]\nstyle idA fill:red',
  }
  assert.equal(figureText(diagram), '示例\n开始 → 判断')
  assert.equal(figureText(diagram, {}, '渲染完毕'), '示例\n开始 → 判断')
  const seq = {
    ...diagram,
    content: 'sequenceDiagram\nparticipant A as 客户端\nA->>B: 连接请求\nNote over B: 已收到',
  }
  assert.equal(figureText(seq), '示例\n客户端\n连接请求\n已收到')
})

test('忽略无效的恢复输入，取可验证的数据', () => {
  const sort = card('lesson', { kind: 'bubble' }, { numbers: [8, 5] })
  assert.equal(figureText(sort, { state: { numbers: Array(51).fill(2) } }), figureText(sort))
  const diagram = {
    type: 'diagram',
    title: '过程',
    content: 'flowchart TD\n a[调用 P(S)] --> b{S < 0?}',
  }
  assert.equal(figureText(diagram), '过程\n调用 P(S) → S < 0?')
  assert.equal(figureText(diagram, { state: null }), figureText(diagram))
})

test('回退时保留排序结果、分支条件和方向', () => {
  const sort = card('lesson', { kind: 'insertion' }, { numbers: [5, 2, 4, 1] })
  const text = figureText(sort, {}, '', true)
  assert.match(text, /\[5, 2, 4, 1\]/)
  assert.match(text, /\[1, 2, 4, 5\]/)
  const branch = {
    type: 'diagram',
    title: '检查',
    content: 'flowchart LR\n A{可用} -->|是| B[继续]\n A -->|否| C[等待]',
  }
  assert.equal(figureText(branch), '检查\n可用（是） → 继续\n可用（否） → 等待')
})
