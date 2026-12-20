import assert from 'node:assert/strict'

export async function decisionTrees({ frame, show, records, naturalHeight }) {
  const tree = frame.locator('main svg.decision-tree')
  async function display(title, content, type = 'diagram') {
    await show(records.push({ type, title, content }) - 1)
    await frame.locator('main svg').first().waitFor()
  }
  async function check() {
    await tree.waitFor()
    await naturalHeight()
    assert.equal(await tree.locator('polygon, [marker-end], .edgeLabel rect').count(), 0)
    const overlaps = await tree.evaluate((svg) => {
      const groups = [...svg.querySelectorAll('.node, .edgeLabel')]
      const boxes = groups.map((g) => g.getBoundingClientRect())
      const conflicts = []
      for (const [i, a] of boxes.entries())
        for (const [j, b] of boxes.entries())
          if (i < j && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top)
            conflicts.push([groups[i].textContent, groups[j].textContent])
      return conflicts
    })
    assert.deepEqual(overlaps, [])
  }

  const branches = [
    'A{"a+b>c ?"} -->|否| B["不成立"]',
    'A -->|是| C{"a+c>b ?"}',
    'C -->|否| D["不成立"]',
    'C -->|是| E{"b+c>a ?"}',
    'E -->|否| F["不成立"]',
    'E -->|是| G["构成三角形<br/>输出 a,b,c"]',
  ].join('\n')
  for (const dir of ['TD', 'LR']) {
    await display('完整判定树 ' + dir, 'flowchart ' + dir + '\n' + branches)
    await check()
    assert.deepEqual(await tree.locator('.node text').allTextContents(), [
      'a+b>c ?',
      '不成立',
      'a+c>b ?',
      '不成立',
      'b+c>a ?',
      '不成立',
      '构成三角形输出 a,b,c',
    ])
    assert.equal(await tree.locator('.node').last().locator('tspan').count(), 2)
    assert.deepEqual(await tree.locator('.edgeLabel').allTextContents(), [
      '否',
      '是',
      '否',
      '是',
      '否',
      '是',
    ])
    const { stems, root, first, second } = await tree.evaluate((svg) => {
      const [root, first, second] = [...svg.querySelectorAll('.node')].map((g) => {
        const { e, f } = g.getCTM()
        return [e, f]
      })
      const stems = [...svg.querySelectorAll('path')].map((p) => {
        const a = p.getPointAtLength(0),
          b = p.getPointAtLength(10)
        return [b.x - a.x, b.y - a.y]
      })
      return { stems, root, first, second }
    })
    const axis = dir === 'LR' ? 0 : 1
    assert.ok(first[axis] > root[axis] && first[axis] === second[axis])
    assert.ok(first[1 - axis] < root[1 - axis] && second[1 - axis] > root[1 - axis])
    assert.equal(stems.length, 3)
    for (const s of stems) assert.deepEqual(s, axis ? [0, 10] : [10, 0])
  }

  // Two identical outcomes are two leaves, with matching color and unique routes.
  await display(
    'Decision tree',
    'flowchart LR\nA("Weather") -->|Sunny| B(("Go"))\nA -->|Rain| C(("Stay"))\nA -->|Cloudy| D(("Go"))',
  )
  await check()
  const colors = await tree
    .locator('circle')
    .evaluateAll((els) => els.map((el) => getComputedStyle(el).fill))
  assert.equal(colors.length, 3)
  assert.equal(colors[0], colors[2])
  assert.notEqual(colors[0], colors[1])
  assert.equal(await tree.locator('rect[rx]').count(), 1)

  await display(
    '评分决策树',
    'flowchart TD\nR("分数") -->|"x >= 90"| H(("优"))\nR -->|"x < 90"| L(("其他"))',
  )
  await check()
  assert.deepEqual(await tree.locator('.edgeLabel').allTextContents(), ['x >= 90', 'x < 90'])

  await display(
    '决策树示例',
    JSON.stringify({
      direction: 'LR',
      nodes: [
        { id: 'a', label: '温度', shape: 'diamond' },
        { id: 'b', label: '热' },
        { id: 'c', label: '冷' },
      ],
      edges: [
        ['a', 'b', '超过设定的温度上限'],
        ['a', 'c', '低于下限'],
      ],
    }),
    'drawing',
  )
  await check()
  assert.equal(await tree.locator('circle').count(), 2)

  // An ordinary branch, a merge or a cycle must retain all flowchart semantics.
  for (const [title, source] of [
    ['程序流程图', branches],
    ['判定树的生成流程图', branches],
    ['决策树合并', 'A{"继续?"} --> B --> D\nA --> C --> D'],
    ['Decision tree with loop', 'A{"Run?"} --> B --> A\nA --> C'],
    ['决策树带分组', 'subgraph Group\nA{"x?"} --> B\nA --> C\nend'],
  ]) {
    await display(title, 'flowchart TD\n' + source)
    assert.equal(await tree.count(), 0)
    assert.ok(await frame.locator('svg.flowchart .node polygon').count())
  }
  console.log('PASS decision trees, both orientations, branch labels, outcomes and flowchart fallback')
}
