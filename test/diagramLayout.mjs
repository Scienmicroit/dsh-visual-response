import assert from 'node:assert/strict'
export async function diagramLayout({ page, frame, stream, show, naturalHeight, records }) {
  // Reproduce a freshly mounted frame returning zero SVG metrics for two frames.
  await page.addInitScript(() => {
    if (window === window.parent) return
    const measure = SVGGraphicsElement.prototype.getBBox
    window.missedMeasurements = 0
    SVGGraphicsElement.prototype.getBBox = function (...args) {
      if (this.localName === 'text' && window.missedMeasurements < 2) {
        window.missedMeasurements++
        return new DOMRect()
      }
      return measure.apply(this, args)
    }
  })
  await stream(
    JSON.stringify({
      title: '初次测量',
      type: 'drawing',
      content: { nodes: [{ id: 'a', label: '首次测量' }] },
    }),
    false,
  )
  await frame.locator('.drawing .shape').waitFor()
  assert.equal(await frame.locator('.drawing').evaluate(() => window.missedMeasurements), 2)
  await naturalHeight()
  const diagrams = [
    {
      title: '换行与分支',
      content:
        'flowchart TD\nA["调用 P(S)<br/>申请资源"] --> B{"S < 0 ?"}\nB -->|是| C["进程阻塞"]\nB -->|否| D["申请成功"]',
    },
    {
      title: '参与者和注释',
      content:
        'sequenceDiagram\nparticipant A as 进程 A\nparticipant S as 互斥量\nNote over A,S: 两个角色之间的长注释，含有中文与英文标识符（seq=x），需要完整显示在注释框内\nA->>S: P(S)\nNote over S: 进程阻塞\nS-->>A: 唤醒',
    },
    { title: '括号兼容', content: 'flowchart TD\nA[调用 P(S)] --> B[继续执行]' },
  ]
  async function diagramCheck(i) {
    const spec = { type: 'diagram', ...diagrams[i] }
    await show(records.push(spec) - 1)
    await frame.locator('main > svg').waitFor()
    await naturalHeight()
    const graph = frame.locator('main > svg')
    assert.equal(await graph.evaluate(() => window.missedMeasurements), 2)
    const styles = async (selector) =>
      graph.locator(selector).evaluateAll((els) => els.map((e) => getComputedStyle(e).fill))
    if (i === 0) {
      assert.equal(await graph.locator('foreignObject').count(), 0)
      assert.equal(await graph.locator('g.node .row').count(), 5)
      assert.equal(new Set(await styles('g.node .label-container')).size, 4)
      assert.deepEqual(
        (await graph.locator('.edgeLabel text').allTextContents()).filter(Boolean).sort(),
        ['否', '是'],
      )
      assert.equal(
        await graph
          .locator('.edgeLabel rect.background')
          .evaluateAll(
            (els) =>
              els.filter(
                (e) => getComputedStyle(e).opacity === '1' && getComputedStyle(e).fill !== 'none',
              ).length,
          ),
        2,
      )
      assert.match(await graph.textContent(), /S < 0/)
    } else if (i === 1) {
      assert.equal(new Set(await styles('rect.actor')).size, 2)
      assert.equal(await graph.locator('line.actor-line').count(), 2)
      assert.equal(await graph.locator('rect.note').count(), 2)
      assert.ok(
        await graph.locator('text.noteText').evaluateAll(
          (labels) =>
            labels.length >= 2 &&
            labels.every((label) => {
              const text = label.getBBox()
              const note = label.parentNode.querySelector('rect.note').getBBox()
              const view = label.ownerSVGElement.viewBox.baseVal
              return (
                text.x >= note.x + 8 &&
                text.x + text.width <= note.x + note.width - 8 &&
                note.x >= view.x &&
                note.x + note.width <= view.x + view.width
              )
            }),
        ),
      )
    } else {
      assert.equal(await graph.locator('g.node').count(), 2)
      assert.match(await graph.textContent(), /调用 P\(S\)/)
    }
    assert.equal(await page.locator('.vr-alert').count(), 0)
  }
  for (const i of [0, 1, 2]) await diagramCheck(i)
  await stream(
    JSON.stringify({
      title: 'Web page',
      type: 'diagram',
      content:
        'sequenceDiagram\nparticipant B as Browser\nparticipant S as Site\nNote over B: Visit https://example.org;<br/>check the cache\nB->>S: GET /',
    }),
    false,
  )
  const labelDiagram = frame.locator('main > svg')
  await labelDiagram.waitFor({ timeout: 6000 })
  assert.match(await labelDiagram.textContent(), /https:\/\/example\.org;/)
  assert.equal(await labelDiagram.locator('a, image, [href]').count(), 0)
  console.log('PASS native multiline SVG, decision colors, backed labels, actors, notes and parentheses')
  const conditions = [
    [
      'flowchart TD\nA{"a + b > c ?"} -->|x>=1| B[/x<y/]\nB -- y < 0 --> C["p!=q<br/>i<=j"]',
      ['a + b > c ?', 'x>=1', 'x<y', 'y < 0', 'p!=qi<=j'],
    ],
    [
      'graph LR\nsubgraph g["n>0"]\nA@{shape: diam, label: "p<q"} --> B["x &gt;= 2"]\nend',
      ['n>0', 'p<q', 'x >= 2'],
    ],
    [
      'flowchart TD\nA{"a<b && b>c"} -->|p #62; 0| B[(x == 3)]\nB --> C["a ≤ b ≠ c ≥ d"]',
      ['a<b && b>c', 'p > 0', 'x == 3', 'a ≤ b ≠ c ≥ d'],
    ],
    ['stateDiagram-v2\n[*] --> A\nA --> B : x>y\nB --> A : a<b', ['x>y', 'a<b']],
    ['classDiagram\nA --> B : a>b\nA --> C : a<b', ['a>b', 'a<b']],
    ['mindmap\n  root((x>y))\n    A[x<y]\n    B[0 <= k]', ['x>y', 'x<y', '0 <= k']],
    ['sequenceDiagram\nA->>B: x>y\nB-->>A: a<b\nNote over B: z >= 0', ['x>y', 'a<b', 'z >= 0']],
    ['erDiagram\nA ||--o{ B : "x > y"\nA ||--o{ C : "a<b"', ['x > y', 'a<b']],
  ]
  for (const [i, [content, expected]] of conditions.entries()) {
    await show(records.push({ title: '条件校验 ' + i, type: 'diagram', content }) - 1)
    await labelDiagram.waitFor({ timeout: 6000 })
    const texts = await labelDiagram.locator('text').allTextContents()
    for (const label of expected) assert.ok(texts.includes(label), JSON.stringify({ label, texts }))
    assert.equal(await labelDiagram.locator('foreignObject, script, image, [href]').count(), 0)
  }
  for (const [type, content] of [
    [
      'drawing',
      {
        nodes: [
          { id: 'n', label: 'x<y' },
          { id: 'm', label: 'p>=0' },
        ],
      },
    ],
    ['lesson', { kind: 'ns', blocks: [{ while: 'x<y', body: [{ if: 'p>=0', then: ['x++'] }] }] }],
    ['svg', '<svg viewBox="0 0 200 40"><text x="10" y="25">x&lt;y p&gt;=0</text></svg>'],
  ]) {
    const title = '比较条件 ' + type
    await stream(JSON.stringify({ title, type, content }), false)
    await page.getByText(title, { exact: true }).first().waitFor()
    await frame.locator('main').filter({ hasText: 'x<y' }).waitFor({ timeout: 6000 })
    assert.match(await frame.locator('main').textContent(), /p>=0/)
  }
  console.log(
    'PASS comparison operators in Mermaid nodes, links, groups, five other diagram families, drawing, N-S and SVG',
  )
  return diagramCheck
}
