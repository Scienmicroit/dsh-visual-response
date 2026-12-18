import { local } from './locale/language.js'
const shapes = ['box', 'pill', 'diamond', 'circle', 'data', 'database']
const colors = ['teal', 'blue', 'green', 'amber', 'red', 'purple', 'slate']
const nodeKeys = ['id', 'label', 'shape', 'color', 'vertical']
const edgeKeys = ['from', 'to', 'label', 'color', 'dashed', 'arrow']
const object = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const known = (v, allowed) => Object.keys(v).every((key) => allowed.includes(key))
const label = (s, limit) =>
  typeof s === 'string' &&
  s.length <= limit &&
  s.trim() &&
  !/[\u0000-\u0009\u000b\u000c\u000e-\u001f\u007f-\u009f]/u.test(s)
const key = (id) => (Number.isSafeInteger(id) || (label(id, 48) && !/\s/u.test(id)) ? String(id) : null)

// Keep diagnostics deterministic and free of model-supplied text. Only the
// normalized subset crosses into the layout code, even on partial failure.
export function normalizeDrawing(p) {
  if (
    !object(p) ||
    !known(p, ['direction', 'nodes', 'edges']) ||
    !Array.isArray(p.nodes) ||
    !p.nodes.length ||
    p.nodes.length > 48 ||
    (p.edges !== undefined && (!Array.isArray(p.edges) || p.edges.length > 80))
  )
    throw Error(
      local(
        'drawing 需要 1–48 个 nodes 和最多 80 条 edges，可选 direction',
        'Provide 1–48 drawing nodes and up to 80 edges. Direction is optional.',
      ),
    )
  const nodes = [],
    edges = [],
    issues = []
  const ids = new Set()
  if (p.direction !== undefined && !['TB', 'LR'].includes(p.direction))
    issues.push(
      local('direction 仅支持 TB、LR，已按 TB 排列', 'Only TB and LR are supported. Using TB.'),
    )
  p.nodes.forEach((n, i) => {
    const id = key(n?.id)
    const at = 'nodes[' + i + ']'
    if (!object(n) || !id || !label(n.label, 240) || ids.has(id)) {
      issues.push(
        at +
          local(
            ' 需要唯一 id 和 1–240 字的 label，已略过',
            ' requires a unique id and a label of 1–240 characters. Skipped.',
          ),
      )
      return
    }
    ids.add(id)
    const shape = shapes.includes(n.shape) ? n.shape : 'box'
    const color = colors.includes(n.color) ? n.color : undefined
    const vertical = n.vertical === true
    if (
      !known(n, nodeKeys) ||
      (n.shape !== undefined && n.shape !== shape) ||
      n.color !== color ||
      (n.vertical !== undefined && n.vertical !== vertical)
    )
      issues.push(
        at +
          local(
            ' 的部分样式无效，已保留文字和可用样式',
            ' has some invalid styles. Text and valid styles retained.',
          ),
      )
    nodes.push({ id, label: n.label, shape, color, vertical })
  })
  if (!nodes.length)
    throw Error(
      local(
        'drawing 缺少有效节点，每个节点需要唯一 id 和 label',
        'No valid nodes. Each needs a unique id and label.',
      ),
    )
  p.edges?.forEach((entry, i) => {
    const tuple = Array.isArray(entry)
    const e = tuple ? { from: entry[0], to: entry[1], label: entry[2] } : entry
    const from = key(e?.from),
      to = key(e?.to)
    const at = 'edges[' + i + ']'
    if (
      !object(e) ||
      (tuple && entry.length > 3) ||
      !ids.has(from) ||
      !ids.has(to) ||
      (e.label !== undefined && e.label !== '' && !label(e.label, 120)) ||
      (e.arrow !== undefined && typeof e.arrow !== 'boolean')
    ) {
      issues.push(
        at +
          local(
            ' 需要有效的 [from,to,label?] 或连线对象，已略过',
            ' requires [from,to,label?] or a connection object. Skipped.',
          ),
      )
      return
    }
    const color = colors.includes(e.color) ? e.color : undefined
    const dashed = e.dashed === true
    if (!known(e, edgeKeys) || e.color !== color || (e.dashed !== undefined && e.dashed !== dashed))
      issues.push(
        at + local(' 的部分样式无效，已保留连接', ' has some invalid styles. Connection retained.'),
      )
    edges.push({ from, to, label: e.label || '', color, dashed, arrow: e.arrow !== false })
  })
  return { direction: p.direction === 'LR' ? 'LR' : 'TB', nodes, edges, issues }
}

export function checkDrawing(p) {
  return normalizeDrawing(p).issues
}
