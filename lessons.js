import { systems } from './systems.js'
// The same vocabulary is used by tool validation and the offline lesson player.
export const sorts = ['insertion', 'bubble', 'selection', 'shell', 'quick', 'merge', 'heap', 'radix']
export const linear = ['stack', 'queue', 'linked']
export const treeOrders = ['preorder', 'inorder', 'postorder', 'level']
export const graphOrders = ['bfs', 'dfs']
export const timed = [...sorts, ...linear, ...systems, 'tree', 'graph', 'trace']
export const item = (x) =>
  (typeof x === 'string' && x.trim().length > 0 && x.length <= 12) ||
  (Number.isFinite(x) && Math.abs(x) <= 1e12)
export function validOp(kind, op) {
  if (!Array.isArray(op)) return false
  const [action, a, b] = op
  const at = Number.isInteger(a) && a >= 0 && a <= 24
  if (kind === 'stack')
    return (action === 'push' && op.length === 2 && item(a)) || (action === 'pop' && op.length === 1)
  if (kind === 'queue')
    return (
      (action === 'enqueue' && op.length === 2 && item(a)) || (action === 'dequeue' && op.length === 1)
    )
  return (
    (action === 'insert' && op.length === 3 && at && item(b)) ||
    (action === 'remove' && op.length === 2 && at) ||
    (action === 'find' && op.length === 2 && item(a))
  )
}

export function treeNodes(values) {
  // Compact level order. A null child does not take another pair of children.
  if (!Array.isArray(values) || !values.length || values[0] === null || values.length > 63)
    throw Error('Use level-order nodes with a nonempty root')
  const nodes = [{ value: values[0], depth: 0 }]
  let pos = 1
  for (let i = 0; i < nodes.length && pos < values.length; i++) {
    for (const side of ['left', 'right']) {
      if (pos === values.length) break
      const value = values[pos++]
      if (value === null) continue
      nodes[i][side] = nodes.length
      nodes.push({ value, depth: nodes[i].depth + 1 })
    }
  }
  if (values.slice(pos).some((v) => v !== null) || nodes.length > 31 || nodes.at(-1).depth > 9)
    throw Error('Invalid tree or too large (31 nodes, 10 levels)')
  return nodes
}
