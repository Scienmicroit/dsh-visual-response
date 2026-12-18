import assert from 'node:assert/strict'
import test from 'node:test'
import { nsSize } from '../engine/ns.js'

test('N-S width grows across branches and gutters, never with the length of a sequence', () => {
  const choices = { if: 'x > 0', then: ['累加'], else: [] }
  const loop = { while: 'i ≤ 10', body: ['读取', choices, '递增'] }
  const short = nsSize([loop])
  assert.deepEqual(nsSize(['初始化', loop, '输出']), short)
  assert(short.width > nsSize([choices]).width)
  assert.deepEqual(nsSize([{ until: '结束', side: 'right', body: loop.body }]), short)
  const multi = nsSize([
    {
      switch: '类别',
      cases: [
        ['甲', [loop]],
        ['乙', ['记录']],
        ['丙', ['退出']],
      ],
    },
  ])
  assert(multi.width > short.width)
  assert.equal(multi.minWidth, short.minWidth * 2)
})

test('N-S sizing respects explicit line breaks and bounds long single labels', () => {
  const line = '读取本轮所有满足要求的记录'
  const single = nsSize([line])
  assert.deepEqual(nsSize([line + '\n' + line]), single)
  assert(nsSize([line + line]).width > single.width)
  assert.equal(nsSize([line.repeat(4)]).width, nsSize([line.repeat(6)]).width)
})
