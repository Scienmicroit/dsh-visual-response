import test from 'node:test'
import assert from 'node:assert/strict'
import { createAdaptive } from '../adaptive.js'
import { illustration, sceneFor } from '../scenes.js'

const teaching = (q, mode = 'auto', learning = true) => illustration(sceneFor(q), mode, learning)
const adaptive = () =>
  createAdaptive({ learningEnabled: () => true, get: () => ({ mode: 'auto', detail: 'auto' }) })
test('natural learning questions invite illustrated explanations even without a specialist component', () => {
  const engine = adaptive()
  for (const q of [
    '给我讲一下哈夫曼编码',
    '讲讲折射定律',
    '什么是分层抽样',
    '怎么理解梯度下降',
    '解释一下浮力',
  ]) {
    engine.prepare('session', q)
    assert.match(engine.hint('session'), /概念详解/)
    assert.match(teaching(q), /学习配图·自动.*帮助理解.*静态小图.*交互/)
    assert.doesNotMatch(teaching(q, 'auto', false), /学习配图/)
  }
  assert.match(teaching('怎么读 N-S 图中的条件判断？'), /伪代码.*完整实例/)
  assert.doesNotMatch(teaching('讲一下什么是差分放大器', 'simple'), /学习配图·自动/)
  for (const q of [
    '只给我一个提示，如何理解这个公式',
    '你好',
    '简短讲讲链表',
    '仅输出代码',
    '只要答案',
    '我明白了',
    '讲讲超导，不要画图',
  ]) {
    assert.doesNotMatch(teaching(q), /学习配图·自动/, q)
  }
})

test('only the current user attachment triggers reading guidance and it cannot leak metadata', async () => {
  const { turnScenes } = await import('../scenes.js')
  let receive
  const current = turnScenes({ on: (_, fn) => (receive = fn) })
  const agent = {}
  const claim = (content, kind = 'user') => receive({ agent, message: { source: { kind }, content } })
  const text = (text) => ({ type: 'text', text })
  const pic = { type: 'image', attachment: { name: 'secret UML 流程图', data: 'do-not-copy' } }
  claim([text('上一题是页面置换')])
  claim([text('给我'), pic, text('讲讲这页课件')])
  const s = current(agent)
  assert.equal(s.image, true)
  assert.deepEqual(s.keys, [])
  assert.match(illustration(s, 'auto', true), /本轮附图.*方向.*看不清[\s\S]+局部静态图/)
  assert.doesNotMatch(illustration(s, 'auto', false), /本轮附图/)
  assert.doesNotMatch(JSON.stringify(s) + illustration(s, 'auto', true), /secret|do-not-copy|页面置换/)
  assert.equal(illustration(s, 'off', true), '')
  claim([pic, text('只用文字解释一下这道题')])
  assert.equal(illustration(current(agent), 'auto', true), '')
  claim([pic, text('只给提示，怎么做')])
  assert.doesNotMatch(illustration(current(agent), 'auto', true), /推导|局部静态图/)
  claim([text('聊点别的')])
  claim([pic], 'tool')
  assert.equal(current(agent).image, false)
  assert.equal(illustration(current(agent), 'auto', true), '')
  const engine = adaptive()
  engine.prepare('s', '详解数据流图')
  engine.prepare('s', '讲讲这页', true)
  assert.doesNotMatch(engine.hint('s'), /沿着一条数据流/)
  engine.prepare('s', '还是没懂')
  assert.match(engine.hint('s'), /原题拆解/)
})

test('multi-component guidance stays scoped, valid and optional', async () => {
  const { sceneText, ordinary } = await import('../scenes.js')
  const { parseInline } = await import('../ui/inline.js')
  const s = sceneFor('讲一讲教材里的 N-S 图', undefined, true)
  const guidance = sceneText(s, true, true)
  for (const kind of ['ns', 'trace', 'quiz', 'svg']) assert(guidance.includes('"' + kind + '"'), kind)
  assert.deepEqual(s.keys, ['ns'])
  assert.doesNotMatch(guidance, /导数|流水线|图遍历|插入排序/)
  assert.doesNotMatch(sceneText(s, true, false), /"quiz"|"trace"|局部图/)
  assert.doesNotMatch(sceneText(s, true, true, 'simple'), /"quiz"|"trace"|局部图/)
  assert.equal(sceneText(s, true, true, 'off'), '')
  assert(ordinary(sceneFor('讲讲这页', undefined, true), true))
  assert(!ordinary(sceneFor('把上一张图改成蓝色', undefined, true), true))
  for (const line of guidance.split('\n')) {
    const sample = line.match(/(\{"(?:kind|title)".*?\})(?=。)/)?.[1]
    if (sample) {
      const obj = JSON.parse(sample)
      assert(
        parseInline(obj.kind ? JSON.stringify({ title: '参考', type: 'lesson', content: obj }) : sample),
      )
    }
  }
  const hints = (q) => sceneText(sceneFor(q), true, true)
  assert.match(hints('讲讲消息传递的过程'), /sequenceDiagram.*\n.*trace/)
  assert.match(hints('怎么理解旋转矩阵'), /transform/)
  assert.doesNotMatch(hints('怎么理解旋转矩阵'), /"trace"|播放器初态/)
  assert.doesNotMatch(hints('讲讲查找算法，别出题'), /自测|"quiz"/)
  assert.doesNotMatch(hints('只用静态图解释动态规划'), /回放|省略 static|播放器初态|"quiz"/)
  assert.doesNotMatch(hints('简短讲解优先队列'), /"quiz"|静态状态对照例/)
  assert.equal(hints('晚上好'), '')
  assert.equal(hints('只用文字解释什么是堆栈'), '')
})

test('solving a supplied exercise does not turn it into a new quiz', async () => {
  const { sceneText } = await import('../scenes.js')
  const s = sceneFor('帮我解释一下这张图里的练习题怎么做', undefined, true)
  assert(!s.keys.includes('quiz'))
  assert.match(illustration(s, 'auto', true), /本轮附图/)
  assert.doesNotMatch(sceneText(s, true, true), /"quiz"/)
  assert(sceneFor('按照这页教材出两道选择题', undefined, true).keys.includes('quiz'))
})
test('independent concept questions forget old diagrams, short follow-ups stay focused', async () => {
  const { sceneText } = await import('../scenes.js')
  const engine = adaptive()
  engine.prepare('a', '请讲讲类图')
  engine.prepare('a', '解释一下这条连线')
  assert.match(engine.hint('a'), /连线/)
  engine.prepare('a', '什么是摩擦力？')
  assert.doesNotMatch(engine.hint('a'), /连线/)
  assert.deepEqual(sceneFor('解释一下摩擦力', sceneFor('讲讲类图')).keys, [])
  const s = sceneFor('为什么？', sceneFor('讲讲循环链表'))
  assert.deepEqual(s.keys, ['structures'])
  assert.doesNotMatch(sceneText(s, true, true), /"quiz"|"trace"|局部图可写/)
  assert.equal(illustration(s, 'auto', true), '')
})
test('learning changes example difficulty without replacing user data or ignoring limits', () => {
  const a = adaptive()
  const ask = (q, hasImage = false) => {
    a.prepare('now', q, hasImage)
    return a.hint('now')
  }
  assert.match(ask('新手怎么理解栈？'), /一个新规则/)
  assert.match(ask('由浅入深讲一下盒图'), /首例.*短循环.*进阶变体/)
  assert.match(ask('难一点，来个进阶例子'), /增加一个边界/)
  assert.match(ask('已知 x=2，讲解以下程序'), /保留给定材料/)
  assert.match(ask('讲讲这道题', true), /放回原题/)
  assert.doesNotMatch(ask('讲一下数据库，不用举例'), /首例|完整实例|进阶变体/)
  assert.doesNotMatch(ask('只要一个提示，怎样判断质数'), /首例|完整实例|进阶变体/)
})

test('depth follows the requested result, prior knowledge and explicit limits across topics', () => {
  const a = adaptive()
  const ask = (q) => {
    a.prepare('topic', q)
    return a.hint('topic')
  }
  assert.match(ask('这些房间各需要多少块地砖？'), /逐项给出所求/)
  assert.match(ask('How many people can attend?'), /essential steps/)
  assert.match(ask('我已经理解供求关系，解释一下价格弹性'), /深入拓展/)
  assert.match(ask('I already know vectors. Explain linear independence.'), /familiar example/)
  assert.match(ask('我是初学者，请用一句话解释潮汐'), /精简结论/)
  assert.match(ask('我已掌握基础，只给我一个提示'), /启发提示/)
  assert.doesNotMatch(ask('为什么会出现回声？'), /深入拓展|进阶变体/)
  assert.doesNotMatch(ask('请详细解释一下每天各需要多少物资'), /不铺陈背景/)
})
