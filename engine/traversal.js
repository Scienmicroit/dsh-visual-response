import { narrative as local } from '../locale/language.js'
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
      op: local('初始状态', 'Initial state'),
      note: {
        stack: local(
          '栈顶在上方。最后入栈的元素最先出栈。',
          'The top is above the other items. The last item pushed is popped first.',
        ),
        queue: local(
          '队首在左，队尾在右。最先入队的元素最先出队。',
          'The front is on the left. The first item added leaves first.',
        ),
        linked: local(
          '从 head 出发，沿 next 依次访问各结点。下标从 0 开始。',
          'Follow next pointers from head. Indices start at 0.',
        ),
      }[kind],
    },
  ]
  for (const [action, a, b] of ops) {
    let note, focus
    const op = action + '(' + [a, b].filter((v) => v !== undefined).join(', ') + ')'
    if (['push', 'enqueue', 'insert'].includes(action)) {
      const i = action === 'insert' ? a : values.length,
        v = action === 'insert' ? b : a
      if (i > values.length)
        note = local(
          '插入位置超出链表长度，链表不变。',
          'Insertion index out of range. The list is unchanged.',
        )
      else if (values.length >= 24)
        note = local(
          '演示最多容纳 24 个元素，本步未插入。',
          'The demo holds 24 items. Insertion skipped.',
        )
      else {
        values.splice(i, 0, v)
        executed++
        focus = i
        note =
          kind === 'linked'
            ? (i === 0
                ? local('更新 head', 'Update head')
                : local('更新前驱的 next', 'Update the previous node’s next pointer')) +
              local('，让新结点 ', ' so the new node ') +
              v +
              local(' 指向 ', ' points to ') +
              (values[i + 1] ?? 'NULL') +
              local('。', '. ')
            : v +
              (action === 'push'
                ? local(' 入栈，成为新的栈顶。', ' becomes the new stack top.')
                : local(' 从队尾入队。', ' joins the rear of the queue.'))
      }
    } else if (action === 'find') {
      executed++
      focus = values.findIndex((v) => String(v) === String(a))
      note =
        focus < 0
          ? local('遍历到 NULL，未找到 ', 'Reached NULL without finding ') + a + local('。', '. ')
          : local('从 head 经过 ', 'From head, follow ') +
            focus +
            local(' 次 next，在下标 ', ' next pointers to index ') +
            focus +
            local(' 找到 ', ' to find ') +
            a +
            local('。', '. ')
    } else {
      const i = action === 'pop' ? values.length - 1 : action === 'dequeue' ? 0 : a
      if (!values.length)
        note = local('结构为空，无法移除元素。', 'The structure is empty. Nothing to remove.')
      else if (i >= values.length)
        note = local(
          '删除位置超出链表长度，链表不变。',
          'Removal index out of range. The list is unchanged.',
        )
      else {
        const removed = values.splice(i, 1)[0]
        executed++
        focus = kind === 'stack' ? values.length - 1 : i
        note =
          kind === 'linked'
            ? local('删除 ', 'Remove ') +
              removed +
              local('，', ', ') +
              (i === 0 ? 'head' : local('前驱的 next', 'Previous node’s next pointer')) +
              local(' 改为指向 ', ' now points to ') +
              (values[i] ?? 'NULL') +
              local('。', '. ')
            : (kind === 'stack' ? local('栈顶', 'Top') : local('队首', 'Front')) +
              local('元素 ', 'Item ') +
              removed +
              local(' 已移出。', ' removed.')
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
