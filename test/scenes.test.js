import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { sceneFor, sceneText, illustration, ordinary, turnScenes } from '../scenes.js'
import { accessSettings, optionalDenied } from '../access.js'
import { detailGuidance, guidanceForPreference, inlineGuidance } from '../guidance.js'
import { parseInline } from '../ui/inline.js'

test('unclassified material leaves the choice of representation open in both presets', () => {
  for (const q of ['', '解题', '帮我分析这道题', 'Explain this screenshot']) {
    const scene = sceneFor(q, sceneFor('比较两组数据的柱状图'), true)
    assert.deepEqual(scene.keys, [])
    for (const mode of ['simple', 'auto', 'rich']) {
      for (const learning of [false, true]) {
        const text = sceneText(scene, true, learning, mode)
        assert.match(text, scene.english ? /prose, equations/ : /文字、公式/)
        assert.doesNotMatch(text, /"type"|"kind"|\b(?:chart|bar|svg|trace)\b/i)
      }
    }
    assert.equal(sceneText(scene, true, true, 'off'), '')
  }
})

test('rich and auto invite useful figures without overriding explicit requests', async () => {
  const { instructions, visualGuidance } = await import('../guidance.js')
  for (const [q, plain, rule, rich, auto] of [
    [
      '解释一下原理',
      '只用文字解释原理',
      /数量.*纯文字.*可补图.*配合正文、公式和表格.*避免重复.*柱状图/,
      /默认配图.*即使文字能讲清/,
      /主动配图，无需用户点名/,
    ],
    [
      'Explain how this works',
      'Explain this in plain text only',
      /count.*text only.*new angle.*complement prose, formulas and tables.*duplicate.*incidental numbers/,
      /by default, even when prose is clear/,
      /Add a visual whenever.*without an explicit request/,
    ],
  ]) {
    for (const preset of ['visual-chat', 'visual-learning', 'minimal', 'ptc']) {
      const prompt = (mode, question = q) =>
        instructions(
          sceneFor(question),
          preset,
          preset === 'visual-learning',
          visualGuidance,
          mode,
          'auto',
          preset === 'ptc',
        )
      for (const mode of ['rich', 'auto', 'simple']) {
        assert.match(prompt(mode), rule)
        assert.match(
          prompt(mode),
          /相对位置.*svg.*节点关系.*diagram|position.*svg.*diagram for connectivity/,
        )
      }
      assert.doesNotMatch(prompt('off'), rule)
      for (const [mode, hint] of [
        ['rich', rich],
        ['auto', auto],
      ]) {
        assert.match(prompt(mode), hint)
        assert.doesNotMatch(prompt(mode, plain), hint)
        assert.doesNotMatch(prompt('simple'), hint)
        assert.doesNotMatch(prompt('off'), hint)
      }
      assert.doesNotMatch(prompt('auto'), rich)
      assert.doesNotMatch(prompt('rich'), auto)
      assert.equal(prompt('auto').match(/当前会话选择「自动」|Visuals: Auto/g)?.length, 1)
    }
  }
})

test('format requests respect negation, mixed output and later corrections in both presets', async () => {
  const { instructions } = await import('../guidance.js')
  for (const [plain, questions] of [
    [
      false,
      [
        '不要只用文字，请画一张水循环示意图。',
        '别仅用文字描述细胞分裂。',
        '不要只给我纯文字，配图解释气压差。',
        '先用纯文字归纳再画一张示意图。',
        '先画一张流程图，再用纯文字说明。',
        'Draw a diagram, then summarize in text only.',
        '什么是纯文本文件？',
        '先用纯文字简单概括，再画一张流程图。',
        '纯文字概括后请配一张图。',
        '用纯文字说明并画出结构图。',
        '用纯文字回答，附上一幅图。',
        'Give a text-only summary and draw a diagram.',
        '请用图代替纯文字来比较两种方案。',
        '不要图表，改用流程图说明。',
        '把这段纯文字转换成结构图。',
        '请画一张路线图。\n> 不要配图',
        '解释“只用文字”的含义，再配图。',
        'Don’t use only text. Draw the system architecture.',
        'Start with text only, then include a diagram.',
        'Not just plain text, please.',
      ],
    ],
    [
      true,
      [
        '只用文字分析这张流程图。',
        '只用文字解释如何画图。',
        '请画一幅结构图。算了，改为纯文字。',
        '这次别画图，只说结论。',
        '不要再画流程图了。',
        '请用纯文字代替图表。',
        'Please don’t draw a bar chart.',
        'Explain it without illustrations.',
        'Use only text instead of visuals.',
        '分析示意图，禁止再生成任何图表。',
        '请解释下面的代码\n```js\ndraw()\n```\n不用配图',
        'Tell me how to draw a diagram in text only.',
        'Use a sketch. Actually, no diagrams please.',
      ],
    ],
  ]) {
    for (const q of questions) {
      const scene = sceneFor(q)
      assert.equal(scene.plain, plain, q)
      if (plain) assert.equal(scene.requestedFigure, false, q)
      for (const preset of ['visual-chat', 'visual-learning']) {
        for (const mode of ['rich', 'auto']) {
          const prompt = instructions(scene, preset, true, '', mode, 'normal')
          assert.equal(prompt.includes('dsh-visual'), !plain, q)
        }
        assert.equal(illustration(scene, 'off', preset === 'visual-learning'), '')
      }
    }
  }
  assert(!sceneFor('不要只用文字讲解电路').limited)
  assert(sceneFor('先用纯文字归纳，再画流程图').requestedFigure)
})

test('writing verbs name tasks only in a request to perform them', () => {
  for (const q of [
    '请解释机器翻译的工作原理。',
    '说明蛋白质翻译的过程。',
    '什么是代码改写？',
    '对比机器翻译和人工翻译的差异。',
    '如何校对论文？',
    '翻译的基本步骤有哪些？',
    'How do cells translate RNA?',
    'Explain how to rewrite an equation.',
    '请翻译这段话，再用图展示各方关系。',
  ]) {
    const s = sceneFor(q)
    assert(!s.writing && !s.plain, q)
  }
  for (const q of [
    '请翻译以下段落。',
    '请翻译成中文：Draw a diagram.',
    '帮我将这封邮件翻译成英文。',
    '请把这段话润色一下。',
    '改写这段文字：“请画一张图。”',
    'Can you proofread this letter?',
    'Translate "draw a diagram" into French.',
  ]) {
    const s = sceneFor(q)
    assert(s.writing && s.plain && !s.requestedFigure, q)
  }
})

test('explicit plots and numeric comparisons keep their chart schema with or without images', () => {
  for (const [q, image] of [
    ['把图里的数据画成折线图', true],
    ['Draw a bar chart using the screenshot', true],
    ['按月比较各地降雨量'],
    ['请画横向条状图'],
    ['Draw a horizontal bar chart'],
    ['累计流量变化曲线'],
    ['Compare the measurements over time'],
    ['Show a time series of weekly attendance'],
  ]) {
    const scene = sceneFor(q, undefined, image)
    for (const mode of ['simple', 'auto', 'rich']) {
      const text = sceneText(scene, true, true, mode)
      const sample = text.split('\n').find((line) => line.includes('"type":"chart"'))
      assert.ok(sample, q)
      const spec = parseInline(sample.slice(sample.indexOf('{'), sample.lastIndexOf('}') + 1))
      assert.equal(spec.type, 'chart')
      const data = JSON.parse(spec.content)
      assert.equal(data.kind, 'line')
      assert.deepEqual(data.series[0].data, [-2, 0, 3])
      if (text.includes('"type":"svg"')) assert(text.indexOf(sample) < text.indexOf('"type":"svg"'))
    }
    assert.equal(sceneText(scene, true, true, 'off'), '')
  }
  for (const q of ['只用文字分析这张图', '画一个 SVG 标志', '解释正弦函数', '画流程图'])
    assert.doesNotMatch(sceneText(sceneFor(q, undefined, true), true, true), /"type":"chart"/)
})

test('grouping braces get specific layout guidance without changing ordinary SVG hints', () => {
  for (const prompt of ['画一幅 Warnier 图', '用花括号表示层次结构', 'Draw a brace map']) {
    const scene = sceneFor(prompt)
    const hints = sceneText(scene, true, true)
    assert.match(hints, /"type":"svg"/)
    assert.match(hints, /尖端对准父项|tip with the centre/)
  }
  assert.doesNotMatch(sceneText(sceneFor('画一个 SVG 标志'), true, true), /尖端对准父项/)
  for (const prompt of ['什么是 Warnier图和IPO图', 'Explain a Warnier and IPO diagram']) {
    const hints = sceneText(sceneFor(prompt), true, true)
    assert.match(hints, /"kind":"group"/)
    assert.match(hints, /"kind":"ipo"/)
  }
  const warnier = sceneFor('根据附件讲解软件工程中的 Warnier 图', undefined, true)
  assert(!warnier.keys.includes('software'))
  assert.equal(sceneText(warnier, true, true).match(/"type":"svg"/g).length, 1)
  assert(!sceneFor('用大括号初始化数组').keys.includes('brace'))
  assert(!sceneFor('画一张其他类型的 scatter 图').keys.includes('software'))
  for (const prompt of ['绘制ER图', '请分别画 Warnier 图和 E-R 图']) {
    assert(sceneFor(prompt).keys.includes('software'))
  }
})

test('sorting guidance separates passes from playback positions, even on fixed cards', () => {
  for (const prompt of [
    '为什么插入排序要后移？',
    '用静态图讲解选择排序',
    '讲讲冒泡排序',
    'show heap sort',
  ]) {
    const scene = sceneFor(prompt)
    const hints = sceneText(scene, true, true)
    assert.match(
      hints,
      scene.english ? /Initial and final notices are not passes/ : /初始状态、完成提示不计趟数/,
    )
    assert.match(hints, scene.english ? /static.*pass summary/ : /逐趟对照.*static/)
    assert.doesNotMatch(hints, /静态状态对照例/)
    if (scene.fixed) assert.doesNotMatch(hints, /播放器初态/)
  }
  assert.doesNotMatch(sceneText(sceneFor('解释拓扑排序'), true, true), /不计趟数/)
  assert.match(sceneText(sceneFor('冒泡排序会提前停止吗'), true, true), /第 k 趟只比较 n−k 对/)
  assert.match(sceneText(sceneFor('快排怎么处理重复值'), true, true), /≤ 枢轴的元素归左/)
})
test('local math choices stay scoped to relevant turns, with inline rendering and opt-outs', () => {
  for (const q of [
    '在零点附近比较 x 和 sin(x)',
    '为什么会有无限震荡？',
    'lim_{x→0} f(x) 怎么看？',
    '只用静态图解释导数',
  ]) {
    const scene = sceneFor(q)
    for (const learning of [true, false]) {
      const hints = sceneText(scene, true, learning)
      assert.match(hints, /content 中加 detail/)
      assert.match(hints, /"mode":"zoom".*"mode":"sketch".*"mode":"both".*"focus":"oscillation"/)
      assert.match(hints, /草图非等比例.*可能出错/)
      assert.equal(ordinary(scene, learning), true)
      assert.equal(sceneText(scene, true, learning, 'off'), '')
    }
  }
  for (const q of ['今天的安排', '二叉树遍历', '不要草图，只解释极限', '只用文字说明无穷小'])
    assert.doesNotMatch(sceneText(sceneFor(q), true), /局部按原式重采样/)
})
test('model decides card grouping, with standalone details scoped to math', () => {
  for (const mode of ['auto', 'rich', 'simple']) {
    const base = guidanceForPreference(inlineGuidance, mode)
    assert.match(base, /自主决定分卡或合卡.*独立的 dsh-visual.*共用控件.*用户指定/)
    for (const learning of [true, false]) {
      const hint = sceneText(sceneFor('原点附近的余弦振荡与极限'), true, learning, mode)
      assert.match(hint, /独立卡.*"only":true.*控件独立/)
      assert.doesNotMatch(sceneText(sceneFor('讲一下堆排序'), true, learning, mode), /"only":true/)
    }
  }
  assert.doesNotMatch(guidanceForPreference(inlineGuidance, 'off'), /分卡或合卡/)
})

test('scope only the matching components, hold no raw prompt or URL', () => {
  const source = '软工里的 N-S 图如何表示两层循环？ {{do-not-copy}}'
  const s = sceneFor(source)
  assert.deepEqual(s.keys, ['ns'])
  assert.doesNotMatch(JSON.stringify(s) + sceneText(s), /do-not-copy|derivative|pipeline|class|uml/)
  assert.match(illustration(s, 'auto', true), /完整实例/)
  assert.deepEqual(sceneFor('再详细一点', s).keys, ['ns'])
  assert.deepEqual(sceneFor('换个话题，今天天气如何', s).keys, [])
  assert.deepEqual(sceneFor('动态规划的例子').keys, ['trace'])
  assert.equal(sceneFor('深度优先搜索算法').web, false)
  assert.equal(sceneFor('只用文字讲二叉树，别联网').noWeb, true)
  assert.equal(sceneText(sceneFor('只用文字讲二叉树')), '')
  const m = sceneFor('抛物线向左平移与向下平移有什么区别？')
  assert.match(illustration(m, 'auto', true), /一个变量/)
  assert.match(illustration(m, 'auto', false), /静态图/)
  assert.doesNotMatch(illustration(m, 'simple', true), /统一坐标/)
  assert.equal(illustration(m, 'off', true), '')
  assert.match(detailGuidance('detailed'), /详尽/)
  assert.equal(detailGuidance('not valid'), '')
})
test('inline hints follow the live user only and preserve calls for custom and revisions', () => {
  const agent = {},
    another = {}
  let onClaim
  const current = turnScenes({
    on: (key, hook) => {
      assert.equal(key, 'agent/inbox/claimed')
      onClaim = hook
    },
  })
  const push = (a, kind, text) =>
    onClaim({ agent: a, message: { source: { kind }, content: [{ type: 'text', text }] }, turn: 1 })
  push(agent, 'user', '演示堆排序的建堆过程')
  assert(ordinary(current(agent)))
  push(agent, 'tool', '执行自定义交互')
  assert(ordinary(current(agent)))
  assert.equal(current(another), undefined)
  push(agent, 'user', '把刚才的堆排序图标题改成第一节')
  assert(!ordinary(current(agent)))
  push(another, 'user', '使用自定义交互程序做一张折线图')
  assert(!ordinary(current(another)))
  for (const q of [
    '绘制预算',
    '复习计划',
    '怎么选电脑',
    '做个流程图',
    '画 UML 类图',
    '画函数图',
    '用盒图描述循环筛选',
    '做一张饼图',
  ])
    assert(ordinary(sceneFor(q)), q)
})
test('drawing requests take precedence over node layout, without treating HTML topics as drawings', () => {
  for (const q of [
    '能手绘个图看看吗',
    '请手绘水循环的流程图，不要用 Mermaid',
    'Draw a hand-drawn network diagram',
    '手绘一个结构示意图，不需要交互',
  ]) {
    const scene = sceneFor(q)
    assert.deepEqual(scene.keys, ['svg'], q)
    assert.match(sceneText(scene, true), /"type":"svg"/)
    assert(ordinary(scene))
  }
  for (const q of [
    '用手绘html图试试',
    '用 HTML 画一张结构示意图',
    '手绘活塞的运动，用滑块调节角度',
    'Draw a flowchart in HTML',
  ]) {
    const scene = sceneFor(q)
    assert.deepEqual(scene.keys, ['custom'], q)
    assert(!ordinary(scene, true))
    assert.match(sceneText(scene), /visualize.*interactive.*HTML\/SVG/)
    assert.equal(sceneText(scene, false, true, 'off'), '')
  }
  assert.deepEqual(sceneFor('画一张水泵结构示意图').keys, [])
  assert.deepEqual(sceneFor('把上一张图改成手绘 HTML 图').keys, ['custom', 'revision'])
  assert.deepEqual(sceneFor('不要手绘 HTML 图，请用 Mermaid').keys, ['diagram'])
  for (const q of ['HTML 图片标签怎么写？', '翻译“手绘 HTML 图”', 'How do HTML labels work?'])
    assert(!sceneFor(q).keys.includes('custom'), q)
  assert.equal(sceneText(sceneFor('纯文字解释手绘 HTML 图')), '')
})
test('both presets can suggest custom state views without changing user or tool constraints', () => {
  for (const learning of [false, true]) {
    for (const q of [
      '什么是潮汐和洋流',
      '对比两种传动方式',
      'How does a pump work?',
      '用滑块演示昼夜交替',
    ]) {
      const scene = sceneFor(q)
      assert(!ordinary(scene, learning), q)
      for (const mode of ['auto', 'rich']) {
        assert.match(
          sceneText(scene, false, learning, mode),
          /visualize.*interactive.*frames.*controls/,
          q,
        )
        assert.doesNotMatch(sceneText(scene, true, learning, mode), /visualize/, q)
      }
    }
    for (const q of [
      '你好',
      '什么是光，别用 HTML',
      '只画静态图解释原理',
      'Explain it without tools',
      '请画时序图',
      '计算每月支出',
      '用 SVG 画出变化过程',
    ]) {
      const scene = sceneFor(q)
      assert.doesNotMatch(
        sceneText(scene, ordinary(scene, learning), learning, 'rich'),
        /type=interactive/,
        q,
      )
    }
  }
})
test('all examples for daily interactive components are valid inline lesson content', () => {
  for (const q of ['待办清单', '选择方案', '预算']) {
    const sample = sceneText(sceneFor(q)).match(/(\{"kind".*\})。/)[1]
    assert(parseInline(JSON.stringify({ title: q, type: 'lesson', content: JSON.parse(sample) })))
  }
})
test('tool preferences are session and preset specific, deny changes from unrelated modes or forged settings', async () => {
  let preset = 'visual-learning'
  const { request, settings } = accessSettings(await mkdtemp(join(tmpdir(), 'vr-tools-')), () => preset)
  const change = (value, header = 'tools') =>
    request(
      new Request('http://test/tools', {
        method: 'POST',
        headers: { 'x-dsh-visual': header, 'content-type': 'application/json' },
        body: JSON.stringify({ session: 's', value }),
      }),
    )
  const ask = sceneFor('请联网查证今天的新闻。')
  const std = settings('s', preset)
  assert.deepEqual(optionalDenied(std, ask), ['web_search', 'web_fetch', 'read', 'read_image'])
  const on = { web: 'auto', files: true }
  assert.equal((await change(on, 'fake')).status, 403)
  assert.equal((await change({ ...on, write: true })).status, 400)
  assert.equal((await change(on)).status, 200)
  assert.deepEqual(optionalDenied(settings('s', preset), ask), [])
  assert.deepEqual(optionalDenied(settings('s', preset), sceneFor('不必联网查证')), [
    'web_search',
    'web_fetch',
  ])
  assert.equal(settings('b', preset).files, false)
  assert.equal(settings('s', 'visual-chat').files, false)
  preset = 'standard'
  assert.equal((await change(on)).status, 403)
})
test('an explicit no-web instruction after pasted material still overrides on and auto', () => {
  for (const pasted of ['\n```json\n{}\n```\n', '\n> 引用材料\n', '。'.repeat(3000)]) {
    const s = sceneFor('请核实最新消息' + pasted + '不要联网，只用上面的信息。')
    for (const web of ['on', 'auto']) {
      assert.deepEqual(optionalDenied({ web, files: true }, s), ['web_search', 'web_fetch'])
    }
  }
})

test('function hints support both snapshots and exploration without requiring a slider request', () => {
  const scene = sceneFor('比较反比例函数曲线在不同象限的变化')
  const text = sceneText(scene, true)
  assert.match(text, /"controls"/)
  const spec = parseInline(text.split('\x60\x60\x60dsh-visual\n')[1].split('\n\x60\x60\x60')[0])
  assert.equal(spec.static, true)
  assert.equal(spec.controls, undefined)
  for (const learning of [false, true]) {
    assert.match(illustration(scene, 'rich', learning), /静态图.*交互图.*分图调节/)
    assert.match(illustration(scene, 'auto', learning), /静态图/)
  }
  assert.match(sceneText(sceneFor('比较不同向量的点乘')), /"static":true/)
})
test('explicit interactivity, mixed media and static-only requests take precedence', () => {
  for (const q of ['用滑块演示曲线变化', '给一幅静态图和一幅可交互的函数图']) {
    const s = sceneFor(q)
    assert.equal(s.explore, true)
    assert.match(sceneText(s, true), /"controls"/)
    assert.match(illustration(s, 'rich', true), /按用户要求提供交互/)
  }
  for (const q of ['链表反转不要交互图表', '用静态图讲清先来先服务进程调度', '比较双曲线，不要滑块']) {
    const s = sceneFor(q)
    assert.equal(s.plain, false)
    assert.equal(s.fixed, true)
    assert.doesNotMatch(sceneText(s, true), /"controls"|播放器初态/)
    assert.match(illustration(s, 'rich', true), /遵循本轮静态/)
    assert.equal(illustration(s, 'off', true), '')
  }
})

test('a preference or rejection of a quota does not disable interactive cards', () => {
  for (const q of [
    '不要硬性限制交互图表的数量，静态图表和交互图表可以同时使用',
    '不要全是可交互的图表',
    '不要全是静态图表',
    '静态图或交互都可以',
    '尽量用静态图解释这个趋势，按需选用交互图',
    '我想增加静态图表的权重',
    '请自主判断插图的数量和形式',
  ]) {
    const s = sceneFor(q)
    assert.equal(s.plain, false, q)
    assert.equal(s.fixed, false, q)
    assert.equal(s.explore, false, q)
    assert.doesNotMatch(illustration(s, 'rich', true), /遵循本轮静态要求|按用户要求提供交互/)
  }
  for (const q of ['不要任何图表', '只用文字解释正态分布', '不用配图', '不需要可视化']) {
    assert.equal(sceneFor(q).plain, true, q)
  }
})
test('no interaction quota or mandatory slider grouping across modes and topics', () => {
  const base = guidanceForPreference(inlineGuidance, 'rich')
  assert.match(base, /单用或混用/)
  assert.match(base, /不限交互图数量/)
  for (const q of [
    '堆栈和队列的区别',
    '指数曲线的增长',
    '整数分配的决策方案对比',
    '比较不同分页策略的缺页率',
  ]) {
    const s = sceneFor(q)
    for (const mode of ['auto', 'rich'])
      for (const learn of [true, false]) {
        const hints = [base, sceneText(s, true), illustration(s, mode, learn)].join('\n')
        assert.doesNotMatch(
          hints,
          /0[–-]1\s*[幅张]|集中到一幅|合在同一幅|一个完整播放器|用一个播放器|默认在顶层写|以静态图为主/,
        )
      }
  }
})

test('model chooses semantic breaks, syntax scoped to the selected renderer', () => {
  assert.match(inlineGuidance, /自主决定.*横排.*竖排.*<br\/>.*\\n/)
  for (const learn of [true, false]) {
    const explain = (q) => sceneText(sceneFor(q), true, learn)
    assert.match(explain('TCP 为什么需要三次握手？'), /sequenceDiagram.*Note over A,B: .*<br\/>/)
    assert.match(explain('绘制竖排文字'), /vertical-rl.*vertical-lr/)
    assert.doesNotMatch(explain('如何理解导数'), /vertical-rl|Note over/)
  }
  assert.doesNotMatch(guidanceForPreference(inlineGuidance, 'off'), /换行/)
})

test('each task selects its own guidance even with the same numbers or a screenshot', () => {
  for (const [q, goal, match] of [
    ['温度为 2、-1、6，变化多少？', 'calculate', /列式/],
    ['Calculate the percentage change from 12 to 18.', 'calculate', /substitution/],
    ['房租占收入的比例是多少？', 'calculate', /列式/],
    ['解释为什么这组数据从 2、-1、6 这样变化', 'explain', /关键机制/],
    ['What is a time series?', 'explain', /relationships/],
    ['比较三地气温 2、-1、6 的差距', 'compareData', /比较基准/],
    ['Compare the measurements for each group.', 'compareData', /baselines/],
    ['三天的气温为 2、-1、6，分析趋势并计算均值', 'trend', /转折/],
    ['Analyze the trend in attendance.', 'trend', /turning points/],
  ]) {
    for (const image of [false, true]) {
      const scene = sceneFor(q, undefined, image)
      assert.equal(scene.goal, goal, q)
      for (const learning of [false, true]) {
        const text = sceneText(scene, true, learning, 'rich')
        assert.match(text, match, q)
        assert.equal(text.includes('"type":"chart"'), ['trend', 'compareData'].includes(goal), q)
        assert.equal(sceneText(scene, true, learning, 'off'), '')
      }
    }
  }
  assert.match(sceneText(sceneFor('计算占比并画饼图')), /"type":"chart"/)
  assert.equal(sceneText(sceneFor('只用文字分析趋势')), '')
})

test('a numeric calculation can use the compact chart protocol without requesting a plot', () => {
  for (const q of [
    '传感器读数为 -1.2、0、4.8，平均值是多少？',
    'Calculate the change for two teams with scores 10, 12, 18 and 20, 24, 36.',
  ]) {
    const scene = sceneFor(q)
    assert.equal(scene.goal, 'calculate')
    assert(!scene.keys.includes('chart'))
    const text = sceneText(scene, true, false, 'rich')
    assert.match(text, /无需重画|Skip redundant/)
    const content = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1))
    const plot = parseInline(JSON.stringify({ title: 'Test', type: 'chart', content }))
    assert.equal(JSON.parse(plot.content).series.length, 2)
    assert.equal(sceneText(scene, true, true, 'off'), '')
  }
  for (const q of ['求 4 + 9', '只用文字计算 2、3、4 的平均值', '对 2、3、4 做插入排序，移动多少次？'])
    assert.doesNotMatch(sceneText(sceneFor(q)), /"series"/)
})

test('short follow-ups keep the subject without inheriting a presentation choice', () => {
  for (const q of ['画柱状图', '给出数据看板', '画流程图', 'Draw an SVG', 'Show a data table']) {
    const previous = sceneFor(q)
    assert.ok(previous.keys.length, q)
    for (const next of ['再详细一点', '那为什么？', '继续', 'Why?', 'Continue.']) {
      const follow = sceneFor(next, previous)
      assert.deepEqual(follow.keys, [], q)
      assert.equal(sceneText(follow, true, true, 'rich'), '')
    }
    for (const next of ['沿用上图的样式', 'Use the same format.'])
      assert.deepEqual(sceneFor(next, previous).keys, previous.keys, q)
  }
  const first = sceneFor('用柱状图展示各组数据')
  const second = sceneFor('那平均值是多少？', first)
  assert.equal(second.goal, 'calculate')
  assert.doesNotMatch(sceneText(second), /"type":"chart"/)
  assert.match(sceneText(sceneFor('再分析一下趋势', second)), /"type":"chart"/)
  assert.match(sceneText(sceneFor('把上图改成折线图', first)), /previousTitle/)
  assert.deepEqual(sceneFor('再解释这道题', first, true).keys, [])
  assert.deepEqual(sceneFor('不要沿用上图的样式', first).keys, [])
  assert.equal(sceneText(sceneFor('只用文字，沿用上图的样式', first)), '')
  const topic = sceneFor('用流程图讲讲插入排序')
  const why = sceneFor('为什么？', topic)
  assert.deepEqual(why.keys, ['sort'])
  assert.equal(sceneText(why, true, true, 'rich'), '')
})

test('a chart supplied for reading is not a request to draw the same thing', () => {
  const previous = sceneFor('画柱状图')
  for (const q of ['从这张柱状图中计算平均值', 'Calculate the total from the bar chart.']) {
    const scene = sceneFor(q, previous)
    assert.equal(scene.goal, 'calculate')
    assert.equal(scene.requestedFigure, false)
    assert.doesNotMatch(sceneText(scene, true, true, 'rich'), /"type":"chart"/)
  }
  for (const q of ['根据这张柱状图再画折线图', 'Draw a pie chart from the bar chart.'])
    assert.match(sceneText(sceneFor(q, previous)), /"type":"chart"/)
})

test('prose, numeric comparisons and built-in runs only get relevant instructions', async () => {
  const { instructions } = await import('../guidance.js')
  for (const q of ['把这封信改成一句客气的请求', 'Please rephrase this message.', '谢谢！']) {
    const s = sceneFor(q)
    assert(s.plain && ordinary(s))
    assert.doesNotMatch(instructions(s, 'visual-chat', true, '', 'rich', 'normal'), /dsh-visual|SVG/)
    assert.match(
      instructions(s, 'visual-learning', true, '', 'rich', 'detailed'),
      /只返回成稿|only the finished text/,
    )
    assert.equal(sceneText(s), '')
  }
  assert(!sceneFor('润色这张图的标题').plain)
  for (const q of ['温度为 2、-1、6，分析变化趋势', 'Compare growth for 12, 14, 17 and 21.']) {
    const s = sceneFor(q)
    assert(ordinary(s))
    const hint = sceneText(s, true, true, 'rich')
    assert.match(hint, /"type":"chart"/)
    assert.doesNotMatch(hint, /"type":"svg"|"kind":"quiz"/)
  }
  const run = sceneFor('冒泡排序 [9, 6, 2] 的过程')
  assert.doesNotMatch(illustration(run, 'rich', true), /flowchart|sequenceDiagram/)
  assert.doesNotMatch(guidanceForPreference(inlineGuidance, 'rich'), /3–5/)
})

test('suppress only unavailable computer-use instructions in the visual presets', async () => {
  const { registerAccess } = await import('../access.js')
  let assemble
  registerAccess(
    {
      get: (id) => id === 'agentPresets' && { presetForSession: (s) => s.id },
      tools: { guard() {} },
      effect() {},
      on: (name, fn) => {
        if (name === 'system-prompt/assemble') assemble = fn
      },
    },
    '',
    () => ({}),
  )
  const next = async () => ({
    sections: ['computer-use:dsh-cua', 'policy'].map((name) => ({ name, text: name })),
  })
  for (const id of ['visual-learning', 'visual-chat', 'chat']) {
    for (const name of ['cua', 'run_code', 'visualize']) {
      const { sections } = await assemble(
        {},
        { scope: { session: { id } }, toolStep: { declarations: [{ name }] } },
        next,
      )
      assert.equal(!sections[0].text, name === 'visualize' && id !== 'chat')
      assert.equal(sections[1].text, 'policy')
    }
  }
})

test('single goals get a small diagram protocol, multiple goals and user controls stay explicit', () => {
  for (const q of ['为什么吹风会加快蒸发？请配图', 'Why do echoes occur? Draw a diagram.']) {
    const scene = sceneFor(q)
    for (const learn of [false, true]) {
      assert(!ordinary(scene, learn))
      const open = sceneText(scene, false, learn, 'rich')
      assert.match(open, /visualize/)
      assert.match(open, /HTML\/SVG.*svg.*content\.paths/)
      assert.doesNotMatch(open, /"paths"|Mermaid/)
      const hint = sceneText(scene, true, learn, 'rich')
      assert.match(hint, /按实际布局自绘 svg.*仅需先后|directly in svg.*causality alone/)
      assert.match(hint, /"paths"/)
      assert.doesNotMatch(hint, /"svg"|"trace"|"quiz"|palette/)
      const raw = hint.slice(hint.indexOf('{'), hint.lastIndexOf('}') + 1)
      assert.equal(parseInline(raw).type, 'drawing')
      assert.match(illustration(scene, 'rich', learn), /视角互补.*可分图|Split complementary views/)
    }
  }
  assert.match(illustration(sceneFor('请用两张图说明为什么出现极光'), 'rich', true), /指定数量/)
  assert.match(illustration(sceneFor('用滑块交互演示弹簧的振动'), 'rich', true), /控件只对应/)
  assert.doesNotMatch(sceneText(sceneFor('每一轮排序结果是什么样？'), true, true, 'rich'), /"quiz"/)
  assert.equal(illustration(sceneFor('请用纯文字解释为什么会下雨'), 'rich', true), '')
})
