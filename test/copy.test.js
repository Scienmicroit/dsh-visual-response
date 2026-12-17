import { test } from 'node:test'
import assert from 'node:assert/strict'
import { answerParts, unavailable } from '../ui/copy.js'
const raw = '{"title":"图 1","description":"日期分布"}'
const block = '```dsh-visual\n' + raw + '\n```'
test('仅转换可视化围栏，保持前后文、普通围栏及引用示例不变', () => {
  const intro = '定义\n\n````md\n' + block + '\n````\n'
  const id = 'b'.repeat(32)
  assert.deepEqual(
    answerParts(intro + '\n' + block + '\n解释\n~~~dsh-vis\r\n' + id + '\r\n~~~\n结论', 'c'.repeat(32)),
    [intro, { raw }, '解释', { raw: id }, '结论', { raw: 'c'.repeat(32) }],
  )
  assert.deepEqual(answerParts('正文\n```dsh-visual\n例子\n```'), ['正文\n```dsh-visual\n例子\n```'])
})
test('无法解析时只读标题与说明，不把原始数据交给剪贴板', () => {
  assert.equal(unavailable(raw), '图 1\n日期分布')
  assert.doesNotMatch(unavailable('{"title":"坏图","content":{"reveal":"秘密"}}'), /秘密/)
  assert.doesNotMatch(unavailable('{"title":"坏图","content":"秘密'), /秘密/)
})
