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
function structure(p, language) {
  const invalid = () => {
    throw Error(
      local(
        '分组图请使用有效的 label 和 children，最多 48 项、6 层。IPO 需要输入、处理和输出。',
        'Provide labels and children, up to 48 items and 6 levels. IPO needs input, process and output.',
      ),
    )
  }
  const en = language === 'en' || (!language && local(false, true))
  if (p.kind === 'ipo') {
    const keys = ['input', 'process', 'output']
    if (!known(p, ['kind', ...keys])) invalid()
    const nodes = keys.map((id, i) => {
      const rows = Array.isArray(p[id]) ? p[id] : [p[id]]
      if (
        !rows.length ||
        rows.length > 16 ||
        !rows.every((v) => label(v, 180)) ||
        rows.join('\n').length > 220
      )
        invalid()
      return {
        id,
        label:
          (en ? ['Input', 'Process', 'Output'] : ['输入', '处理', '输出'])[i] + '\n' + rows.join('\n'),
        shape: i === 1 ? 'box' : 'data',
        color: ['teal', 'blue', 'purple'][i],
      }
    })
    return normalizeDrawing({
      nodes,
      edges: [
        ['input', 'process'],
        ['process', 'output'],
      ],
      direction: 'LR',
    })
  }
  if (!known(p, ['kind', 'root'])) invalid()
  const nodes = [],
    edges = []
  function collect(item, depth) {
    if (typeof item === 'string') item = { label: item }
    if (
      !object(item) ||
      !known(item, ['label', 'children', 'repeat', 'choice']) ||
      !label(item.label, 160) ||
      nodes.length >= 48 ||
      depth >= 6 ||
      (item.repeat !== undefined && !label(item.repeat, 32)) ||
      (item.choice !== undefined && typeof item.choice !== 'boolean') ||
      (item.children !== undefined && (!Array.isArray(item.children) || !item.children.length)) ||
      (item.choice && !(item.children?.length >= 2))
    )
      invalid()
    const suffix = [item.repeat, item.choice && (en ? 'choose one' : '择一')].filter(Boolean)
    const node = {
      id: String(nodes.length),
      label: item.label + (suffix.length ? ' (' + suffix.join(', ') + ')' : ''),
      depth,
    }
    nodes.push(node)
    node.children = (item.children || []).map((child) => {
      const next = collect(child, depth + 1)
      edges.push({ from: node.id, to: next.id, arrow: false })
      return next
    })
    return node
  }
  const root = collect(p.root, 0)
  if (!root.children.length) invalid()
  return { root, nodes, edges, issues: [] }
}
export function normalizeDrawing(p, language) {
  if (p?.kind === 'group' || p?.kind === 'ipo') return structure(p, language)
  // Each path is independent. Equal labels can occur at different stages.
  if (object(p) && Object.hasOwn(p, 'paths')) {
    const nodes = [],
      edges = []
    const invalid = () => {
      throw Error(
        local(
          'paths 需要独立的文本序列，每组至少两项，合计不超过 48 项。',
          'Use separate paths of at least two labels each, up to 48 labels total.',
        ),
      )
    }
    if (!known(p, ['paths', 'direction']) || !Array.isArray(p.paths) || !p.paths.length) invalid()
    for (const path of p.paths) {
      if (!Array.isArray(path) || path.length < 2 || nodes.length + path.length > 48) invalid()
      for (const [i, text] of path.entries()) {
        if (!label(text, 240)) invalid()
        const id = nodes.length
        nodes.push({ id, label: text })
        if (i) edges.push([id - 1, id])
      }
    }
    p = { direction: p.direction, nodes, edges }
  }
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
