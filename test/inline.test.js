import { sceneFor, sceneText } from '../scenes.js'
import { sorts } from '../lessons.js'
import { validate } from '../spec.js'
import { createTool } from '../index.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { parseInline, inlineSpec, draftSpec, savedPlot, unusedControls } from '../ui/inline.js'
import { evaluate, variables } from '../engine/vm.js'
import { examples, tangent } from './examples.js'
test('series and curve shorthand pass through the full plot validators', () => {
  const chart = (row) =>
    inlineSpec({
      type: 'chart',
      title: 'Sales',
      content: { kind: 'bar', labels: ['A', 'B'], series: [row] },
    })
  assert.deepEqual(chart(['sales', [0, -1]]), chart({ name: 'sales', data: [0, -1] }))
  assert.throws(() => chart(['sales', [2]]))
  assert.throws(() => chart(['sales', [1, 2], true]))
  const curve = (expr) =>
    inlineSpec({ type: 'function', title: 'Curve', content: { curves: [['A', expr]] } })
  assert.equal(JSON.parse(curve('x^2').content).curves[0].expr, 'Math.pow(x,2)')
  assert.throws(() => curve('process.exit()'))
})
test('check bindings across all curves and surface axes, preserve dynamic or unknown programs', () => {
  const controls = ['a', 'aa', 'sin', 'e', 'pi'].map((key) => ({
    key,
    label: key,
    min: 1,
    max: 5,
    value: 2,
    step: 1,
  }))
  const curve = (...expressions) =>
    inlineSpec({
      type: 'function',
      title: 'a',
      controls,
      content: { curves: expressions.map((expr) => ({ name: 'a', expr })) },
    })
  const original = curve('aa*x^2+1e-3', 'Math.sin(pi*x)')
  assert.deepEqual(unusedControls(original), ['a', 'sin', 'e'])
  assert.deepEqual(original.controls, controls)
  assert.deepEqual(unusedControls(curve('a*x', 'aa*x', 'sin*x', 'e*x+pi')), [])
  assert.deepEqual(unusedControls({ type: 'surface', controls, content: 'x*y+Math.PI*a' }), [
    'aa',
    'sin',
    'e',
    'pi',
  ])
  assert.deepEqual(unusedControls({ type: 'surface', controls, content: 'x>0?a:0' }), [])
  assert.deepEqual(
    unusedControls({ type: 'interactive', controls, content: 'return String(s[key])' }),
    [],
  )
  assert.equal(unusedControls({ type: 'interactive', controls, content: '<span>5</span>' }).length, 5)
  assert.deepEqual(
    unusedControls({
      type: 'interactive',
      controls,
      content: '<button data-action="a" data-value="2">Set</button>',
    }),
    [],
  )
})
test('recover complete diagram wrappers and preserve unambiguous direction on static traversal', () => {
  const title = '从 A 出发的有向图 BFS'
  const graph = { kind: 'graph', nodes: ['A', 'B'], edges: [[0, 1]] }
  const load = (content, label = title) =>
    inlineSpec({ type: 'lesson', title: label, static: true, content })
  const directed = (...args) => JSON.parse(load(...args).content).directed
  assert.equal(directed(graph), true)
  assert.equal(directed({ ...graph, directed: false }), false)
  assert.equal(directed(graph, '有向图与无向图对比'), undefined)
  assert.equal(directed(graph, '从 A 出发'), undefined)
  const nested = { kind: 'diagram', content: 'flowchart LR\nA --> B' }
  assert.equal(load(nested).type, 'diagram')
  assert.throws(() => load({ ...nested, code: 'secret' }))
  assert.throws(() => load({ ...nested, content: 'flowchart LR\nclick A "https://bad.example"' }))
})

test('repeated built-in subtypes can be normalized without trusting unknown or conflicting input', () => {
  for (const [type, data] of [
    ['lesson', { kind: 'paging', slots: 1, refs: [0, 0, 1, 0], policy: 'fifo' }],
    ['lesson', { kind: 'pipeline', instructions: ['LW R1, 0(R2)', 'ADD R3, R1, R4'], forwarding: true }],
    ['lesson', { kind: 'tree', nodes: ['A', null, 'B'] }],
    ['lesson', { kind: 'queue', ops: [['dequeue']] }],
    ['chart', { kind: 'pie', labels: ['甲', '乙'], series: [{ name: '订单', data: [0, 0] }] }],
  ])
    for (const content of [data, JSON.stringify(data)]) {
      const input = { type: data.kind, title: '示例', content }
      const expected = inlineSpec({ ...input, type })
      assert.deepEqual(parseInline(JSON.stringify(input)), expected)
      assert.deepEqual(inlineSpec(input), expected)
      assert.equal(input.type, data.kind)
      assert.throws(() => inlineSpec({ ...input, previous: 'a'.repeat(32) }))
    }
  for (const [type, content] of [
    ['paging', { kind: 'pipeline', instructions: ['I1'] }],
    ['interactive', { kind: 'interactive' }],
    ['unknown', { kind: 'unknown' }],
    ['paging', { kind: 'paging', slots: 0, refs: [0] }],
    ['queue', { kind: 'queue', ops: [['pop']] }],
    ['pipeline', { kind: 'pipeline', instructions: ['I1'], code: 'untrusted()' }],
    ['scatter', { kind: 'scatter', series: [{ name: '数据', data: [0, 1] }] }],
  ])
    assert.throws(() => inlineSpec({ type, content, title: '示例' }))
})

test('inline quiz keeps the explanation without guessing how to map incomplete feedback', () => {
  const quiz = {
    kind: 'quiz',
    question: '哪个最大？',
    options: ['1', '4', '2', '3'],
    answer: 1,
    why: '4 最大',
  }
  const data = { ...quiz, feedback: ['正确', '易错点'] }
  const spec = { type: 'lesson', title: '数字比较', content: data }
  for (const content of [data, JSON.stringify(data)]) {
    assert.deepEqual(JSON.parse(parseInline(JSON.stringify({ ...spec, content })).content), quiz)
  }
  assert.deepEqual(data.feedback, ['正确', '易错点'])
  const full = { ...quiz, feedback: ['小于 4', '', '小于 4', '小于 4'] }
  assert.deepEqual(JSON.parse(parseInline(JSON.stringify({ ...spec, content: full })).content), full)
  for (const set of [
    { kind: 'quizSet', questions: [data, full] },
    { kind: 'quiz', steps: [data, full] },
  ]) {
    const raw = JSON.stringify({ ...spec, content: set })
    assert.deepEqual(JSON.parse(parseInline(raw).content).questions, [quiz, full])
    assert.throws(() => parseInline(raw.replace('"answer":1', '"answer":4')))
    assert.throws(() => parseInline(raw.replace('"正确"', 'null')))
  }
  for (const patch of [
    { answer: 4 },
    { why: '' },
    { feedback: [1] },
    { feedback: ['x'.repeat(501)] },
    { feedback: Array(9).fill('x') },
    { other: true },
  ]) {
    assert.throws(() => parseInline(JSON.stringify({ ...spec, content: { ...data, ...patch } })))
  }
})

test('declarative fences accept built-ins with object or encoded content', () => {
  for (const spec of examples.filter((s) => s.type !== 'interactive')) {
    assert.deepEqual(parseInline(JSON.stringify(spec)), spec)
    if (['chart', 'function'].includes(spec.type))
      assert.deepEqual(inlineSpec({ ...spec, content: JSON.parse(spec.content) }), spec)
  }
})
test('inline specs never load arbitrary engines, programs or revisions', () => {
  for (const patch of [
    tangent,
    { type: '../record' },
    { previous: 'a'.repeat(32) },
    { type: 'svg', content: '<svg viewBox="0 0 1 1"><script/></svg>' },
  ])
    assert.throws(() => inlineSpec({ ...examples[1], ...patch }))
  for (const expr of [
    'Math.sin(x);alert(1)',
    'Math.constructor(x)',
    'Math.sin.call(x)',
    'a.b',
    'Math.random()',
    '(()=>1)()',
    'document',
    'x//foo',
    'x+'.repeat(700),
  ]) {
    assert.throws(() =>
      inlineSpec({ type: 'function', title: 'test', content: { curves: [{ name: 'y', expr }] } }),
    )
  }
  assert.throws(() => parseInline(' '.repeat(80001)))
})

test('temperature curves accept math calls without mutating labels or the original response', async () => {
  const name = 'p = exp(−Δ/T)'
  const controls = [{ key: 'T', label: '温度 T', min: 0.2, max: 5, step: 0.1, value: 1 }]
  const data = { x: [0, 6], curves: [{ name, expr: 'exp(-x/T)' }] }
  const input = { type: 'function', title: '接受概率', content: data, controls }
  const saved = { ...input, content: JSON.stringify(data) }
  const expected = { name, expr: 'Math.exp(-x/T)' }
  for (const spec of [inlineSpec(input), parseInline(JSON.stringify(saved)), savedPlot(saved)]) {
    assert.deepEqual(JSON.parse(spec.content).curves, [expected])
    assert.deepEqual(spec.controls, controls)
  }
  assert.equal(data.curves[0].expr, 'exp(-x/T)')
  const expr = JSON.parse(inlineSpec(input).content).curves[0].expr
  const value = await evaluate(variables({ T: 2 }) + 'const x=2;JSON.stringify(' + expr + ')')
  assert.ok(Math.abs(Number(value) - Math.exp(-1)) < 1e-12)
})

test('oscillation cards accept standalone pi without changing identifiers or allowing property access', async () => {
  const curve = (expr, controls) =>
    JSON.parse(
      inlineSpec({
        type: 'function',
        title: '振荡',
        controls,
        content: { curves: [{ name: 'pi', expr }] },
      }).content,
    ).curves[0]
  for (const name of ['pi', 'PI', 'π', 'Math.PI']) {
    const f = curve('cos(2*' + name + '*0.0001/x)')
    assert.deepEqual(f, { name: 'pi', expr: 'Math.cos(2*Math.PI*0.0001/x)' })
    const value = await evaluate('const x=0.0002;JSON.stringify(' + f.expr + ')')
    assert(Math.abs(Number(value) + 1) < 1e-12)
  }
  const slider = [{ key: 'pi', label: '系数', min: 0, max: 1, step: 0.1, value: 1 }]
  assert.equal(curve('pi*x+π', slider).expr, 'pi*x+Math.PI')
  for (const expr of ['pi(x)', 'pi.constructor', 'π.toString()', 'pie', '2π', 'pi x', 'Math.pi'])
    assert.throws(() => curve(expr))
})

test('math aliases are limited to named calls and declared variables retain precedence', () => {
  const surface = (content, controls) =>
    inlineSpec({ type: 'surface', title: '曲面', content, controls })
  assert.equal(
    surface('exp(−x) + ln (sqrt(x*x+y*y))').content,
    'Math.exp(-x) + Math.log (Math.sqrt(x*x+y*y))',
  )
  assert.equal(
    surface('sin(x)*cos(y) + log(1e-4) + Math.pow(x,2)').content,
    'Math.sin(x)*Math.cos(y) + Math.log(1e-4) + Math.pow(x,2)',
  )
  const slider = [{ key: 'exp', label: '系数', min: 0, max: 1, step: 0.1, value: 1 }]
  assert.equal(surface('exp*Math.exp(x)', slider).content, 'exp*Math.exp(x)')
  for (const expr of [
    'exp',
    'exp(x/T)',
    'exp.call(x)',
    'random()',
    'sin(x);x',
    'obj.exp(x)',
    'exp(−−x)',
    'exp(x)/*comment*/',
    'exp(x)+'.repeat(120) + 'x',
  ]) {
    assert.throws(() => surface(expr))
  }
  const custom = { type: 'surface', title: '工具', content: 'x < 0 ? 0 : x' }
  assert.equal(savedPlot(custom), custom)
  assert.throws(() => inlineSpec(custom))
})

test('streaming preview never fills in partial data or executes program text', () => {
  const start = '{"title":"趋势","type":"chart","content":{"kind":"bar","labels":["a","b"],"series":['
  const line = '{"name":"含 \\" 和 } 字符","data":[1,2]}'
  assert.equal(draftSpec(start + line.slice(0, -2)), undefined)
  assert.equal(JSON.parse(draftSpec(start + line + ',{"name":"x","data":[12').content).series.length, 1)
  const svg = JSON.stringify({
    type: 'svg',
    title: '示意图',
    content: '<svg viewBox="0 0 120 80"><circle r="10"/><text x="2">A</text></svg>',
  })
  assert.match(draftSpec(svg.slice(0, svg.indexOf('<text') + 3)).content, /\/><\/svg>$/)
  assert.equal(draftSpec(svg.replace('circle', 'circle onload=bad').slice(0, -3)), undefined)
  assert.equal(draftSpec(svg.replace('svg', 'interactive').slice(0, -3)), undefined)
})

test('only the curve context carries the static comparison example', () => {
  const { guidance, description } = createTool({})
  assert.match(guidance.text, /先在正文/)
  assert.doesNotMatch(guidance.text, /所需图都准备好后/)
  assert.match(description, /without calling this tool/)
  assert.doesNotMatch(guidance.text, /曲线对比/)
  const example = sceneText(sceneFor('对比两个函数的图像'))
  const spec = parseInline(example.split('```dsh-visual\n')[1].split('\n```')[0])
  assert.equal(spec.type, 'function')
  assert.equal(spec.static, true)
  assert.equal(spec.controls, undefined)
  assert.equal(JSON.parse(spec.content).curves.length, 2)
})

test('one missing outer brace in a closed data fence does not lose the chart', () => {
  const data = JSON.stringify({
    type: 'chart',
    title: '各库位余量',
    content: { kind: 'bar', labels: ['东', '西'], series: [{ name: '存量', data: [4, 9] }] },
  })
  assert.deepEqual(parseInline(data.slice(0, -1) + '\n'), parseInline(data))
  for (const raw of [
    data.slice(0, -2),
    data.slice(0, -4),
    data.slice(0, -1) + ',',
    data + '{}',
    '{"title":"未结束',
    '{"type":"interactive","title":"wrong","content":"return 3"',
    '{"type":"lesson","title":"wrong","content":{"kind":"something"}',
  ])
    assert.throws(() => parseInline(raw))
})

test('nested plot settings receive exactly the same validation as top-level options', () => {
  const base = { type: 'function', title: '随半径变化的体积' }
  const controls = [{ key: 'k', label: '比例', min: 1, max: 5, step: 0.5, value: 2 }]
  const data = { x: [0, 4], curves: [{ name: '变化', expr: 'k*x**3' }] }
  const expected = inlineSpec({ ...base, controls, content: data })
  const content = { ...data, controls }
  for (const source of [content, JSON.stringify(content)]) {
    assert.deepEqual(parseInline(JSON.stringify({ ...base, content: source })), expected)
    assert.deepEqual(inlineSpec({ ...base, controls, content: source }), expected)
  }
  assert.ok(Object.hasOwn(content, 'controls'))
  assert.throws(() => inlineSpec({ ...base, content, static: true }), /Static/)
  assert.throws(() => inlineSpec({ ...base, controls: [], content }), /设置冲突/)
  for (const bad of [{ key: 'constructor' }, { key: 'x' }, { max: 0 }, { step: -1 }, { other: 1 }]) {
    assert.throws(() =>
      inlineSpec({ ...base, content: { ...data, controls: [{ ...controls[0], ...bad }] } }),
    )
  }
  assert.throws(() =>
    inlineSpec({ ...base, content: { ...content, curves: [{ name: '变化', expr: 'u*x' }] } }),
  )
  const series = { kind: 'bar', labels: ['小', '大'], series: [{ name: '数量', data: [3, 5] }] }
  const chart = { type: 'chart', title: '杯子' }
  assert.deepEqual(
    inlineSpec({ ...chart, content: { ...series, static: true } }),
    inlineSpec({ ...chart, content: series, static: true }),
  )
  assert.throws(() => inlineSpec({ ...chart, content: { ...series, controls } }))
})

test('sorting input may sit beside the lesson kind without bypassing bounds or resolving conflicting arrays', () => {
  for (const kind of sorts) {
    const numbers = [7, 3, 5, 2]
    const content = Object.freeze({ kind, numbers })
    const input = { type: 'lesson', language: 'en', title: 'Trace sort', content }
    const normalized = parseInline(JSON.stringify(input))
    assert.deepEqual(normalized.numbers, numbers)
    assert.deepEqual(JSON.parse(normalized.content), { kind })
    assert.equal(normalized.language, 'en')
    assert.deepEqual(inlineSpec({ ...input, numbers }), normalized)
    assert.deepEqual(validate({ ...input, content: JSON.stringify(content) }), normalized)
    assert.deepEqual(input.content.numbers, numbers)
    assert.throws(() => inlineSpec({ ...input, numbers: [3, 7, 5, 2] }), /Conflicting/)
    for (const bad of [[], Array(51).fill(1), [1, '2'], false])
      assert.throws(() => inlineSpec({ ...input, content: { kind, numbers: bad } }))
    assert.throws(() =>
      inlineSpec({ ...input, static: true, content: { kind, numbers: Array(13).fill(1) } }),
    )
    assert.throws(() => inlineSpec({ ...input, content: { kind, numbers, unexpected: true } }))
  }
  for (const kind of ['radix', 'stack', 'trace'])
    assert.throws(() =>
      inlineSpec({ type: 'lesson', title: 'Invalid', content: { kind, numbers: [1.5] } }),
    )
})

test('mixed function plots keep the parabola and tangent, with mathematical caret precedence', async () => {
  const input = {
    title: 'At (2, 4): parabola and its tangent',
    type: 'function',
    static: true,
    language: 'en',
    content: {
      curves: [
        { name: 'Parabola y = x^2', expr: 'x^2' },
        { name: 'Tangent y = 4*x - 4', expr: '4*x - 4' },
      ],
      x: [-0.5, 4],
      y: [-2, 12],
    },
  }
  const saved = parseInline(JSON.stringify(input))
  assert.equal(saved.description, undefined)
  assert.deepEqual(
    JSON.parse(saved.content).curves.map((c) => c.expr),
    ['Math.pow(x,2)', '4*x - 4'],
  )
  const graph = (content) =>
    inlineSpec({
      title: 'Surface',
      type: 'surface',
      content,
      controls: [{ key: 'a_1', min: 0, max: 10, value: 1, step: 1, label: 'a' }],
    }).content
  for (const [source, expected] of [
    ['-x^2', -4],
    ['-x**2', -4],
    ['(-x)**2', 4],
    ['-x**-2', -0.25],
    ['2**-x**2', 0.0625],
    ['+x**2', 4],
    ['2*(-(x+y)**2)', -50],
    ['(-x**2)%3', -1],
    ['-max(x,y)**2', -9],
    ['-x**2+Math.hypot(3,4)', 1],
    ['(-x)^2', 4],
    ['x^-2', 0.25],
    ['2^3^2', 512],
    ['(x+y)^2', 25],
    ['sqrt(x^2)+cos(pi)^2', 3],
    ['a_1*x^2+2', 18],
    ['x^2/2', 2],
  ]) {
    const expr = graph(source)
    assert(!expr.includes('^'))
    const result = await evaluate('const x=2,y=3,a_1=4;JSON.stringify(' + expr + ')')
    assert.equal(Number(result), expected, source)
  }
  for (const bad of [
    'x^',
    'x^^2',
    'x^z',
    '2x^2',
    'x^Math.random()',
    'x^Math.constructor',
    'x^2;0',
    'x^2//bad',
    'x^2/*x*/',
    'x^2++',
    'x^2+bad()',
    'x^' + '2^'.repeat(200) + '2',
  ])
    assert.throws(() => graph(bad))
})

test('sequence labels preserve plain URL punctuation without permitting links or actions', async () => {
  const load = (label) =>
    inlineSpec({ type: 'diagram', title: 'Network', content: 'sequenceDiagram\n' + label })
  const result = load(
    'Note over A,B: Visit https://example.org;<br/>load site\nA->>B: http://example.org/path',
  )
  assert.match(result.content, /https#58;\/\/example.org#59;<br\/>/)
  assert.match(result.content, /http#58;\/\/example.org\/path/)
  assert.deepEqual(validate(result), result)
  for (const label of [
    'link A: Test @ https://example.org',
    'Note over A: <a href="https://example.org">site</a>',
    'A->>B: javascript:foo',
    'A->>B: data:text/plain,abc',
    'A->>B: hello; link A: Test @ https://example.org',
    'click A "https://example.org"',
    'Note over A: https://example.org\n%%{init:{}}%%',
  ])
    assert.throws(() => load(label))
})

test('mixed signed and ordinary powers evaluate identically in stored and inline curves', async () => {
  const input = {
    title: 'Powers',
    type: 'function',
    static: true,
    content: {
      curves: ['x**2', '-x**2', '(-x)**2', '−(x-1)**2+1'].map((expr) => ({ name: expr, expr })),
    },
  }
  const spec = inlineSpec(input)
  assert.deepEqual(savedPlot({ ...input, content: JSON.stringify(input.content) }), spec)
  const curves = JSON.parse(spec.content).curves
  assert.equal(curves[0].expr, 'x**2')
  assert.equal(curves[2].expr, '(-x)**2')
  assert.equal(
    await evaluate('const x=3;JSON.stringify([' + curves.map((c) => c.expr).join(',') + '])'),
    '[9,-9,9,-3]',
  )
})
