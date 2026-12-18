import { treeNodes, treeOrders, graphOrders, linear, validOp } from '../lessons.js'

export function structureState(p, saved = {}) {
  if (linear.includes(p.kind)) {
    const { ops } = saved
    return {
      ops:
        Array.isArray(ops) && ops.length <= 100 && ops.every((op) => validOp(p.kind, op))
          ? ops
          : (p.ops ?? []),
    }
  }
  const orders = p.kind === 'tree' ? treeOrders : graphOrders
  const order = orders.includes(saved.order) ? saved.order : (p.order ?? orders[0])
  if (p.kind === 'tree') return { order }
  const start =
    Number.isInteger(saved.start) && saved.start >= 0 && saved.start < p.nodes.length
      ? saved.start
      : (p.start ?? 0)
  return { order, start }
}

export function linearSteps({ kind, items = [] }, ops) {
  const values = items.slice()
  let executed = 0
  const seq = [
    {
      values: values.slice(),
      executed,
      op: '初始状态',
      note: {
        stack: '栈顶在上方。最后入栈的元素最先出栈。',
        queue: '队首在左，队尾在右。最先入队的元素最先出队。',
        linked: '从 head 出发，沿 next 依次访问各结点。下标从 0 开始。',
      }[kind],
    },
  ]
  for (const [action, a, b] of ops) {
    let note, focus
    const op = action + '(' + [a, b].filter((v) => v !== undefined).join(', ') + ')'
    if (['push', 'enqueue', 'insert'].includes(action)) {
      const i = action === 'insert' ? a : values.length,
        v = action === 'insert' ? b : a
      if (i > values.length) note = '插入位置超出链表长度，链表不变。'
      else if (values.length >= 24) note = '演示最多容纳 24 个元素，本步未插入。'
      else {
        values.splice(i, 0, v)
        executed++
        focus = i
        note =
          kind === 'linked'
            ? (i === 0 ? '更新 head' : '更新前驱的 next') +
              '，让新结点 ' +
              v +
              ' 指向 ' +
              (values[i + 1] ?? 'NULL') +
              '。'
            : v + (action === 'push' ? ' 入栈，成为新的栈顶。' : ' 从队尾入队。')
      }
    } else if (action === 'find') {
      executed++
      focus = values.findIndex((v) => String(v) === String(a))
      note =
        focus < 0
          ? '遍历到 NULL，未找到 ' + a + '。'
          : '从 head 经过 ' + focus + ' 次 next，在下标 ' + focus + ' 找到 ' + a + '。'
    } else {
      const i = action === 'pop' ? values.length - 1 : action === 'dequeue' ? 0 : a
      if (!values.length) note = '结构为空，无法移除元素。'
      else if (i >= values.length) note = '删除位置超出链表长度，链表不变。'
      else {
        const removed = values.splice(i, 1)[0]
        executed++
        focus = kind === 'stack' ? values.length - 1 : i
        note =
          kind === 'linked'
            ? '删除 ' +
              removed +
              '，' +
              (i === 0 ? 'head' : '前驱的 next') +
              ' 改为指向 ' +
              (values[i] ?? 'NULL') +
              '。'
            : (kind === 'stack' ? '栈顶' : '队首') + '元素 ' + removed + ' 已移出。'
      }
    }
    seq.push({ op, note, focus, values: values.slice(), executed })
  }
  return seq
}

// Record visits once. Tree positions and edges are independent of the traversal.
export function treeTrace(values, order) {
  const nodes = treeNodes(values),
    edges = [],
    visits = []
  let slot = 0
  function visit(i) {
    const n = nodes[i]
    if (order === 'preorder') visits.push(i)
    if (n.left !== undefined) {
      edges.push([i, n.left])
      visit(n.left)
    }
    n.col = slot++
    if (order === 'inorder') visits.push(i)
    if (n.right !== undefined) {
      edges.push([i, n.right])
      visit(n.right)
    }
    if (order === 'postorder') visits.push(i)
  }
  visit(0)
  if (order === 'level') visits.push(...nodes.keys())
  return { nodes, edges, visits }
}
export function graphTrace({ nodes, edges, directed }, order, start) {
  const neighbors = nodes.map(() => new Set())
  for (const [i, j] of edges) {
    neighbors[i].add(j)
    if (!directed) neighbors[j].add(i)
  }
  const next = neighbors.map((s) => [...s].sort((a, b) => a - b))
  const seen = new Set([start]),
    steps = [],
    frontier = []
  const record = (current, from) => steps.push({ current, from, frontier: frontier.slice() })
  if (order === 'bfs') {
    const parents = []
    frontier.push(start)
    while (frontier.length) {
      const i = frontier.shift()
      for (const j of next[i])
        if (!seen.has(j)) {
          seen.add(j)
          parents[j] = i
          frontier.push(j)
        }
      record(i, parents[i])
    }
  } else {
    function visit(i, from) {
      seen.add(i)
      frontier.push(i)
      record(i, from)
      for (const j of next[i]) if (!seen.has(j)) visit(j, i)
      frontier.pop()
    }
    visit(start)
  }
  return steps
}
