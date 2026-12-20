import { test } from 'node:test'
import assert from 'node:assert/strict'
import { escapeDiagramLabel, plainDiagramLabel } from '../ui/diagram-labels.js'
import { captureComparisons, comparisonsMatch } from '../engine/diagram-check.js'
import { figureText } from '../ui/copy-text.js'

test('SVG labels escape once, keep breaks and do not activate markup', () => {
  for (const [input, expected] of [
    ['a > b<br/>x<y', 'a &gt; b<br/>x&lt;y'],
    ['a<b && b>c', 'a&lt;b && b&gt;c'],
    ['x &gt;= 0<br>y &lt;= 1', 'x &gt;= 0<br>y &lt;= 1'],
    ['a #62; b #lt; c &#60; d', 'a &gt; b &lt; c &lt; d'],
    ['x ﬂ°gt¶ß y &ﬂ°°60¶ß z', 'x &gt; y &lt; z'],
    ['a == b != c ≤ d ≥ e ≠ f', 'a == b != c ≤ d ≥ e ≠ f'],
    ['<img onerror="bad()">', '&lt;img onerror="bad()"&gt;'],
  ]) {
    assert.equal(escapeDiagramLabel(input), expected)
    assert.equal(escapeDiagramLabel(expected), expected)
  }
  assert.equal(plainDiagramLabel('x &gt;= 0<br/>y &lt;= 1'), 'x >= 0 y <= 1')
})

test('detect lost or swapped comparisons per node, link and group before display', () => {
  const expected = captureComparisons({
    getVertices: () => [
      { domId: 'A', text: 'x &gt;= 3<br/>y != 0' },
      { domId: 'B', text: 'x &lt; 0' },
    ],
    getEdges: () => [{ id: 'L', text: 'z == 1' }],
    getSubGraphs: () => [{ id: 'G', title: 'x ≤ 8' }],
  })
  const label = (id, textContent) => ({
    id: 'visualDiagram-' + id,
    getAttribute: () => id,
    querySelector: () => ({ textContent }),
  })
  function check(a = 'x >= 3y != 0', b = 'x < 0', link = 'z == 1', group = 'x ≤ 8') {
    const elements = {
      'g.node': [label('B', b), label('A', a)],
      'g.edgeLabel [data-id]': link ? [label('L', link)] : [],
      'g.cluster': [label('G', group)],
    }
    return comparisonsMatch(expected, { querySelectorAll: (s) => elements[s] })
  }
  assert.ok(check())
  assert.ok(!check('x = 3y != 0'))
  assert.ok(!check('x < 0', 'x >= 3y != 0'))
  assert.ok(!check(undefined, undefined, 'z = 1'))
  assert.ok(!check(undefined, undefined, ''))
  assert.ok(!check(undefined, undefined, undefined, 'x ≥ 8'))
})

test('diagram text fallback and copy retain readable conditions', () => {
  const text = (content) => figureText({ title: '测试', type: 'diagram', content })
  assert.equal(text('graph LR\nA{x&gt;0} -->|y #60; 2| B[x == 1]'), '测试\nx>0（y < 2） → x == 1')
  assert.equal(text('sequenceDiagram\nA->>B: x<y\nNote over B: z >= 0'), '测试\nx<y\nz >= 0')
  assert.equal(text('flowchart TB\nA["0 < x && y > 3"]'), '测试\n0 < x && y > 3')
})
