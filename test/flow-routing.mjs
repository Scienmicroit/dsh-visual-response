import assert from 'node:assert/strict'

export async function flowRouting({ frame, show, records }) {
  async function render(content) {
    await show(records.push({ type: 'diagram', title: 'Branch ' + records.length, content }) - 1)
    const svg = frame.locator('main > svg.flowchart')
    await svg.waitFor()
    return svg.evaluate((el) => {
      const paths = [...el.querySelectorAll('path.flowchart-link')]
      const positions = {}
      for (const n of el.querySelectorAll('g.node')) {
        const b = n.getBoundingClientRect()
        positions[n.textContent.trim()] = [b.x + b.width / 2, b.y + b.height / 2]
      }
      const labels = [...el.querySelectorAll('g.edgeLabel text')].map((e) => e.textContent)
      const labelCenters = Object.fromEntries(
        [...el.querySelectorAll('g.edgeLabel')].map((g) => {
          const b = g.getBoundingClientRect()
          const p = new DOMPoint(b.x + b.width / 2, b.y + b.height / 2).matrixTransform(
            paths[0].getScreenCTM().inverse(),
          )
          return [g.querySelector('[data-id]')?.dataset.id, [p.x, p.y]]
        }),
      )
      const edges = Object.fromEntries(
        paths.map((p) => {
          const len = p.getTotalLength()
          const at = (d) => {
            const pt = p.getPointAtLength(d)
            return [pt.x, pt.y]
          }
          return [
            p.dataset.id,
            {
              start: [at(0), at(14)],
              end: [at(len), at(len - 14)],
              samples: Array.from({ length: Math.ceil(len / 3) }, (_, i) => at(i * 3)),
              arrow: p.hasAttribute('marker-end'),
            },
          ]
        }),
      )
      const shape = el.querySelector('g.node polygon.label-container')
      const vertices = shape
        ? Array.from(shape.points, (pt) => {
            const m = paths[0].getScreenCTM().inverse().multiply(shape.getScreenCTM())
            const p = new DOMPoint(pt.x, pt.y).matrixTransform(m)
            return [p.x, p.y]
          })
        : []
      return { positions, labels, edges, vertices, labelCenters }
    })
  }
  function shared(edges, ids, side) {
    const group = ids.map((id) => edges['L_' + id + '_0'])
    // Check the stem away from the port too. Coincident endpoints alone
    // would allow paths that immediately splay or several stacked arrows.
    for (const e of group) {
      for (const i of [0, 1]) {
        const [x, y] = e[side][i],
          [u, v] = group[0][side][i]
        assert.ok(Math.hypot(x - u, y - v) < 0.05, JSON.stringify({ ids, side, i, x, y, u, v }))
      }
    }
    if (side === 'end') assert.equal(group.filter((e) => e.arrow).length, 1)
  }
  function checkSides(edges, vertices, dir) {
    const cross = dir === 'TD' || dir === 'BT' ? 0 : 1
    assert.equal(vertices.length, 4)
    vertices.sort((a, b) => a[cross] - b[cross])
    for (const [edge, sign] of [
      [edges.L_A_B_0, -1],
      [edges.L_A_C_0, 1],
    ]) {
      const [x, y] = vertices[sign < 0 ? 0 : 3]
      const [port, lead] = edge.start
      // Mermaid offsets the painted diamond by up to one stroke pixel.
      assert.ok(Math.hypot(port[0] - x, port[1] - y) < 1.1, JSON.stringify({ dir, x, y, port }))
      assert.ok(sign * (lead[cross] - port[cross]) > 10)
    }
  }
  for (const dir of ['TD', 'LR', 'BT', 'RL']) {
    const { edges, positions, labels, vertices } = await render(
      'flowchart ' +
        dir +
        '\nA{"t >= 1"} -->|ok| B[Accept]\nA -->|no| C[Reject]\nB --> D([Done])\nC --> D',
    )
    assert.equal(Object.keys(edges).length, 4)
    assert.deepEqual(labels.sort(), ['no', 'ok'])
    assert.ok(positions['t >= 1'])
    checkSides(edges, vertices, dir)
    shared(edges, ['B_D', 'C_D'], 'end')
  }
  const loop = await render(
    'flowchart TD\nA@{shape: diam, label: "i < 7"} -->|F| B\nA -->|T| C\nB --> A',
  )
  checkSides(loop.edges, loop.vertices, 'TD')
  assert.deepEqual(loop.labels.sort(), ['F', 'T'])
  assert.ok(loop.edges.L_B_A_0.arrow)
  // A long false branch must still be labelled near its own decision.
  const chain = await render(
    'flowchart TD\nA{"x > y ?"} -->|是| B{"y > z ?"}\nA -->|否| X[Return]\nB -->|是| C{"z > w ?"}\nB -->|否| X\nC -->|是| Y[Accept]\nC -->|否| X\nY --> E\nX --> E',
  )
  for (const id of ['L_A_B_0', 'L_A_X_0', 'L_B_C_0', 'L_B_X_0', 'L_C_Y_0', 'L_C_X_0']) {
    const dy = chain.labelCenters[id][1] - chain.edges[id].start[0][1]
    assert.ok(dy > 0 && dy < 60, id + ' label offset ' + dy)
  }
  // Three different decisions enter the same exit. Check the true branch
  // remains on top, with no artificial nodes or lost steps.
  const { edges, positions, labels } = await render(
    'graph LR\nS((S)) --> I((I)) --> A((A))\nA -->|T| B((B))\nA -->|F| X((X))\nB -->|T| C((C))\nB -->|F| X\nC -->|T| Y((Y))\nC -->|F| X\nY --> Z((Z))\nX --> Z\nclassDef check fill:#fff3cd,stroke:#b7791f\nclass A,B,C check',
  )
  assert.equal(Object.keys(positions).length, 8)
  assert.equal(Object.keys(edges).length, 10)
  assert.deepEqual(labels.sort(), ['F', 'F', 'F', 'T', 'T', 'T'])
  assert.ok(positions.Y[1] < positions.X[1])
  shared(edges, ['A_B', 'A_X'], 'start')
  shared(edges, ['B_C', 'B_X'], 'start')
  shared(edges, ['C_Y', 'C_X'], 'start')
  shared(edges, ['A_X', 'B_X', 'C_X'], 'end')
  shared(edges, ['X_Z', 'Y_Z'], 'end')
  // The long legs should hold their lane until the final rounded turn.
  for (const id of ['L_A_X_0', 'L_B_X_0']) {
    const { start, end, samples } = edges[id]
    const lane = samples.filter(([x]) => x > start[0][0] + 32 && x < end[0][0] - 26)
    assert.ok(lane.length > 8)
    assert.ok(
      lane.every(([, y]) => Math.abs(y - lane[0][1]) < 0.1),
      id + ' has a premature jog',
    )
  }
  for (const content of [
    'graph TD\nA --> B\nA --> C\nB --> D\nC --> D\nD --> A',
    'graph LR\nA --> B\nA --> C\nB --> D\nC --> D\nlinkStyle 2 stroke:#3664dc',
    'graph TD\nA --> C\nA --> D\nB --> C\nB --> D',
  ]) {
    const { edges } = await render(content)
    assert.ok(Object.values(edges).every((e) => e.arrow))
    const ports = Object.values(edges).map((e) => e.end[0].map((x) => x.toFixed(2)).join(','))
    assert.equal(new Set(ports).size, ports.length)
  }
  console.log(
    'PASS diamond sides, shared stems, single arrows, branch order, cycles, styled and many-to-many edges',
  )
}
