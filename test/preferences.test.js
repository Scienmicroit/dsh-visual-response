import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { preferences, registerVisual } from '../preferences.js'
import { createStore, createTool } from '../index.js'
import { validate, storedFigures } from '../spec.js'
import { sceneFor, sceneText } from '../scenes.js'
import { inlineSpec } from '../ui/inline.js'

test('compact slider examples pass the correct wire format without changing permissions', () => {
  for (const [q, tool] of [
    ['请调用 visualize 工具画一张带滑块的函数图', true],
    ['Use visualize to plot y = a*x', true],
    ['画一张 y = b*x 的可交互函数图', false],
    ['不要调用 visualize，画函数图', false],
  ]) {
    const scene = sceneFor(q)
    const hints = sceneText(scene, false, false, 'auto', true)
    const line = hints.split('\n').find((x) => x.includes('{"title":"y = b·x"'))
    const sample = JSON.parse(line.slice(line.indexOf('{"title"')))
    assert.equal(typeof sample.content, tool ? 'string' : 'object')
    const valid = tool ? validate(sample) : inlineSpec(sample)
    assert.equal(valid.type, 'function')
    assert.equal(valid.controls[0].key, 'b')
    assert.equal(JSON.parse(valid.content).curves[0].expr, 'b*x')
  }
})

test('PTC and minimal use separate channels with independent, reversible visual and detail preferences', () => {
  let section, source, claim, pref
  const contexts = []
  const tool = createTool({})
  const ctx = {
    get: () => ({ presetForSession: (s) => s.id }),
    on: (_, fn) => (claim = fn),
    tools: {
      include: (r) => (source = r),
      get: (name, scope) => (scope.session.id === 'ptc' ? name === 'run_code' : source.get(name, scope)),
    },
    systemPrompt: {
      section: (s) => (section = s),
      context: (c) => contexts.push(c),
      getSectionOrder: () => 1,
    },
  }
  const { active } = registerVisual(ctx, tool, { get: () => pref })
  for (const id of ['ptc', 'minimal']) {
    const scope = { session: { id } }
    const ask = (text) =>
      claim({
        agent: scope,
        turn: 1,
        message: { source: { kind: 'user' }, content: [{ type: 'text', text }] },
      })
    const text = () => [section, ...contexts].map((c) => c.text({ scope })).join('\n')
    const minimal = id === 'minimal'
    ask('画可调斜率的函数图')
    for (const [mode, label] of Object.entries({
      rich: '图文并茂',
      simple: '简洁',
      off: '已关闭',
      auto: '自动',
    })) {
      for (const [detail, depth] of Object.entries({
        brief: '简短',
        normal: '适中',
        detailed: '详尽',
        auto: '自动',
      })) {
        pref = { mode, detail }
        const prompt = text()
        assert(prompt.includes(label))
        assert(prompt.includes('回答详尽度「' + depth + '」'))
        assert.equal(prompt.match(/回答详尽度「/g).length, 1)
        assert.equal(!!contexts.find((c) => c.required).text({ scope }), minimal)
        assert.equal(!!section.text({ scope }), !minimal)
        assert.equal(active(scope), mode !== 'off')
        assert.equal(source.getAll(scope).length, Number(mode !== 'off'))
        assert.equal(prompt.includes('tools.visualize'), !minimal && mode !== 'off')
        assert.equal(prompt.includes('交互图内联格式示例'), mode !== 'off')
        assert.equal(prompt.includes('除非用户明确索要源码'), mode === 'off')
        assert.equal(prompt.includes('两三句话'), detail === 'brief')
        assert.doesNotMatch(prompt, /局部按原式重采样|本轮自适应讲解/)
      }
    }
    ask('画出无限振荡函数的局部草图')
    assert.match(text(), /局部按原式重采样/)
    ask('Plot the function y = b*x with an interactive slider.')
    assert.match(text(), /Inline slider example/)
    assert.doesNotMatch(text(), /[一-龥]/)
    pref = { mode: 'off', detail: 'brief' }
    assert.match(text(), /unless the user asks for source code.*two or three sentences/s)
    assert.doesNotMatch(text(), /Inline slider example|tools\.visualize/)
  }
})

test('global, session and inherited settings persist and control the tool and prompt together', async () => {
  const root = await mkdtemp(join(tmpdir(), 'vr-modes-'))
  const p = preferences(root),
    other = preferences(root)
  let reg, section
  const ctx = {
    tools: { include: (r) => (reg = r), get: (...args) => reg.get(...args) },
    systemPrompt: { section: (s) => (section = s), getSectionOrder: () => 1 },
  }
  const t = createTool({})
  registerVisual(ctx, t, p)
  const scope = { session: { id: 'A' } }
  const initial = section.text({ scope })
  assert(initial.startsWith(t.guidance.text + '\n'))
  assert.match(initial, /当前会话选择「自动」/)
  assert.doesNotMatch(t.guidance.text, /作为教师|本轮自适应讲解|不把答案留到下轮|必须.*配图/)
  await p.set(null, 'rich')
  assert.match(section.text({ scope }), /当前会话选择「图文并茂」/)
  assert.doesNotMatch(section.text({ scope }), /安排教学|用户.{0,5}学习|提出测验|自适应讲解/)
  await p.set('A', 'simple')
  assert.equal(other.get('B').mode, 'rich')
  assert.match(section.text({ scope }), /当前会话选择「简洁」/)
  await p.set('A', 'off')
  assert.equal(reg.get('visualize', scope), undefined)
  assert.deepEqual(reg.getAll(scope), [])
  assert.match(section.text({ scope }), /已关闭/)
  assert.equal(reg.get('visualize', { session: { id: 'B' } }), t)
  await p.set('A', 'inherit')
  assert.equal(other.get('A').mode, 'rich')
  await assert.rejects(p.set(null, 'inherit'))
  await assert.rejects(p.set('A', 'invalid'))
  assert.equal(
    (await p.request(new Request('http://test/preferences', { method: 'POST', body: '{}' }))).status,
    403,
  )
})
test('tool accepts single figures only and existing grouped records stay readable', async () => {
  const root = await mkdtemp(join(tmpdir(), 'vr-archive-'))
  const store = createStore(root)
  const tool = createTool(store)
  assert(!tool.parameters.properties.type.enum.includes('page'))
  assert.doesNotMatch(
    JSON.stringify([tool.parameters, tool.description, tool.guidance]),
    /独立页面|standalone page|模板/,
  )
  const block = { type: 'lesson', title: 'test', content: { kind: 'matrix', rows: [[0]] } }
  const group = (blocks) => ({ type: 'page', title: 'group', content: JSON.stringify(blocks) })
  const spec = group([block])
  assert.throws(() => validate(spec))
  await assert.rejects(store.save(spec, 'A'))
  const id = 'a'.repeat(32)
  await writeFile(join(root, id + '.json'), JSON.stringify({ id, version: 1, session: 'A', spec }))
  const record = await store.get(id)
  assert.equal(storedFigures(record.spec)[0].content, JSON.stringify(block.content))
  await assert.rejects(store.save({ previous: id, patch: JSON.stringify({ title: 'rename' }) }, 'A'))
  for (const items of [
    [],
    [spec],
    [{ ...block, previous: id }],
    [{ ...block, type: '../x' }],
    Array(9).fill(block),
  ])
    assert.throws(() => storedFigures(group(items)))
})

test('visual presets reuse stable instructions while grading, depth and scope change per turn', () => {
  let claim,
    section,
    source,
    detail = 'normal',
    mode = 'rich'
  const parts = []
  const ctx = {
    get: () => ({ presetForSession: (s) => s.id }),
    on: (_, fn) => (claim = fn),
    tools: { include: (r) => (source = r), get: (...args) => source.get(...args) },
    systemPrompt: { section: (s) => (section = s), context: (c) => parts.push(c) },
  }
  registerVisual(ctx, createTool({}), { get: () => ({ mode, detail }) })
  const scope = { session: { id: 'visual-learning' } }
  const ask = (text) => {
    claim({ agent: scope, message: { source: { kind: 'user' }, content: [{ type: 'text', text }] } })
    return [section.text({ scope }), parts.map((c) => c.text({ scope })).join('\n')]
  }
  const [base, a] = ask('请画折线图')
  assert.match(a, /图文并茂[\s\S]*适中/)
  assert.doesNotMatch(base, /适中|图文并茂」|单选题用/)
  mode = 'auto'
  const [same, auto] = ask('请画折线图')
  assert.equal(same, base)
  assert.match(auto, /当前会话选择「自动」.*主动配图/)
  assert.doesNotMatch(auto, /默认配图/)
  detail = 'brief'
  mode = 'simple'
  const [again, b] = ask('给我一道选择题')
  assert.equal(again, base)
  assert.match(b, /简短/)
  assert.match(b, /答案只放 answer/)
  assert.doesNotMatch(b, /测量值变化|适中/)
  assert.match(ask('我选择C选项，请你判定我的答案')[1], /按选项顺序/)
  assert.doesNotMatch(ask('绘制预算')[1], /按选项顺序/)
  for (const preset of ['visual-chat', 'visual-learning']) {
    scope.session.id = preset
    mode = 'auto'
    const [prompt, hint] = ask('用 HTML 画一个流程图')
    assert(source.get('visualize', scope))
    assert.match(prompt, /图文分层.*interactive/)
    assert.doesNotMatch(hint, /Mermaid|"paths"/)
    ask('画一张时序图')
    assert.equal(source.get('visualize', scope), undefined)
    mode = 'off'
    assert.doesNotMatch(ask('用 HTML 画一个流程图').join(''), /图文分层|HTML\/SVG/)
    assert.equal(source.get('visualize', scope), undefined)
  }
  mode = 'off'
  assert.doesNotMatch(ask('请画折线图').join(''), /测量值变化|类型为|单选题用/)
})
