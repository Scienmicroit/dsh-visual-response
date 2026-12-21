import { controlIcon } from './control-icon.js'
import { local, narrative } from '../locale/language.js'
import { linear, treeOrders, graphOrders, validOp } from '../lessons.js'
import { linearSteps, treeTrace, graphTrace, structureState } from './traversal.js'
import { el, box, drawing } from './view.js'
import { textSpan } from './measure.js'
import { shownFrame } from '../timeline.js'

const names = {
  stack: narrative('栈', 'Stack'),
  queue: narrative('队列', 'Queue'),
  linked: narrative('单链表', 'Linked list'),
  preorder: narrative('前序', 'Preorder'),
  inorder: narrative('中序', 'Inorder'),
  postorder: narrative('后序', 'Postorder'),
  level: narrative('层序', 'Level order'),
  bfs: narrative('广度优先 BFS', 'Breadth-first (BFS)'),
  dfs: narrative('深度优先 DFS', 'Depth-first (DFS)'),
}
const rules = {
  preorder: narrative('根 → 左 → 右', 'Root → Left → Right'),
  inorder: narrative('左 → 根 → 右', 'Left → Root → Right'),
  postorder: narrative('左 → 右 → 根', 'Left → Right → Root'),
  level: narrative('从上到下，逐层从左到右', 'Top to bottom, left to right by level'),
}
const button = (name, fn) => {
  const b = el('button', '', name)
  b.type = 'button'
  b.onclick = fn
  return b
}
function input(name, value) {
  const field = el('input', '')
  field.type = 'text'
  field.maxLength = 12
  field.value = value
  field.placeholder = name
  field.setAttribute('aria-label', name)
  field.oninput = () => field.setCustomValidity('')
  return field
}
export function structureControls(ctx, restored, controls) {
  const { state, lesson: p } = ctx
  Object.assign(state, structureState(p, ctx.spec.static ? {} : restored))
  if (ctx.spec.static) return
  const panel = box('tools')
  controls.append(panel)
  if (linear.includes(p.kind)) {
    const value = input(local('元素值', 'Value'), ''),
      index = input(local('下标', 'Index '), '0')
    function run(action) {
      const raw = value.value.trim()
      const v =
        raw !== '' && Number.isFinite(Number(raw)) && String(Number(raw)) === raw ? Number(raw) : raw
      const i = index.value.trim() ? Number(index.value) : NaN
      const op =
        action === 'insert'
          ? [action, i, v]
          : action === 'remove'
            ? [action, i]
            : ['pop', 'dequeue'].includes(action)
              ? [action]
              : [action, v]
      if (ctx.frame >= 100) {
        value.setCustomValidity(
          local('已达到 100 步，请回退或重置。', '100 steps reached. Go back or reset.'),
        )
        value.reportValidity()
        return
      }
      if (!validOp(p.kind, op)) {
        const bad =
          ['insert', 'remove'].includes(action) && (!Number.isInteger(i) || i < 0 || i > 24)
            ? index
            : value
        bad.setCustomValidity(
          bad === index
            ? local('请输入 0 至 24 的下标。', 'Enter an index from 0 to 24.')
            : local('请输入长度不超过 12 的元素。', 'Use up to 12 characters.'),
        )
        bad.reportValidity()
        return
      }
      state.ops = [...state.ops.slice(0, ctx.frame), op]
      ctx.jump(state.ops.length, state.ops.length + 1)
    }
    const actions = {
      stack: [
        [local('入栈', 'Push'), 'push'],
        [local('出栈', 'Pop'), 'pop'],
      ],
      queue: [
        [local('入队', 'Enqueue'), 'enqueue'],
        [local('出队', 'Dequeue'), 'dequeue'],
      ],
      linked: [
        [local('插入', 'Insert '), 'insert'],
        [local('删除', 'Remove'), 'remove'],
        [local('查找', 'Find'), 'find'],
      ],
    }
    if (p.kind === 'linked') panel.append(local('下标', 'Index '), index)
    panel.append(value)
    for (const [name, action] of actions[p.kind]) panel.append(button(name, () => run(action)))
    value.onkeydown = (e) => {
      if (e.key === 'Enter') run(actions[p.kind][0][1])
    }
    panel.append(
      el(
        'small',
        '',
        local(
          '手动操作会从当前步继续，替换后续步骤。',
          'Manual operations replace the steps after this one.',
        ),
      ),
    )
  } else {
    const orders = p.kind === 'tree' ? treeOrders : graphOrders
    for (const order of orders) {
      const b = button(names[order], () => {
        state.order = order
        for (const item of panel.querySelectorAll('button'))
          item.setAttribute('aria-pressed', item === b)
        ctx.jump(0)
      })
      b.setAttribute('aria-pressed', state.order === order)
      panel.append(b)
    }
    if (p.kind === 'graph') {
      const select = el('select', '')
      select.setAttribute('aria-label', local('起点', 'Start'))
      p.nodes.forEach((v, i) => select.add(new Option(String(v), String(i))))
      select.value = state.start
      select.onchange = () => {
        state.start = Number(select.value)
        ctx.jump(0)
      }
      panel.append(local('起点', 'Start'), select)
    }
  }
}

function linearView(ctx) {
  const { state, lesson: p } = ctx
  const seq = linearSteps(p, state.ops)
  const i = shownFrame(ctx.spec, ctx.frame, seq.length)
  const { op, values, note, focus, executed } = seq[i]
  const status =
    executed === i
      ? ''
      : narrative('已执行 ', 'Completed ') +
        executed +
        narrative(' 次，未执行 ', ', skipped ') +
        (i - executed) +
        narrative(' 次。', '.')
  const stack = p.kind === 'stack',
    linked = p.kind === 'linked'
  // Keep the player stable while stepping through the sequence. Manual
  // edits rebuild the sequence, so a longer queue can still use more space.
  const rowWidth = ({ values }) =>
    values.reduce((w, v) => w + Math.max(86, textSpan(v, 11) + 42) + (linked ? 18 : 0), linked ? 98 : 54)
  ctx.preferredWidth = stack ? 480 : Math.max(500, ...seq.map(rowWidth))
  const row = box('rail ' + p.kind)
  for (const [i, v] of values.entries()) {
    const role = stack
      ? i === values.length - 1
        ? narrative('栈顶', 'Top')
        : i === 0
          ? narrative('栈底', 'Bottom')
          : ''
      : linked
        ? i === 0
          ? 'head'
          : ''
        : [
            i === 0 ? narrative('队首', 'Front') : '',
            i === values.length - 1 ? narrative('队尾', 'Rear') : '',
          ]
            .filter(Boolean)
            .join(' · ')
    const cell = box(
      'unit' + (i === focus ? ' focus' : ''),
      el('b', '', v),
      el('small', '', role || '[' + i + ']'),
    )
    if (linked) row.append(box('link', cell, controlIcon('forward', 20)))
    else row.append(cell)
  }
  if (linked) row.append(el('code', '', values.length ? 'NULL' : 'head → NULL'))
  else if (!values.length) row.append(el('span', 'muted', narrative('空', 'Empty') + names[p.kind]))
  const view = box(
    'sequence',
    box(
      'operation',
      el('strong', '', names[p.kind] + ' · ' + values.length + narrative(' 个元素', ' elements')),
      el(
        'code',
        '',
        ctx.spec.static && i
          ? narrative('第 ', 'Operation ') + i + narrative(' 次操作 · ', ' · ') + op
          : op,
      ),
    ),
    row,
    box('note', note + status),
  )
  view.dataset.frames = seq.length
  ctx.summary =
    names[p.kind] +
    narrative('，', ', ') +
    op +
    narrative('，', ', ') +
    (stack ? narrative('从栈底到栈顶', 'Bottom to top') : narrative('从头到尾', 'Front to rear')) +
    ' [' +
    values.join(', ') +
    narrative(']。', '].') +
    note +
    status
  return view
}
function layout(p, order) {
  if (p.kind === 'tree') {
    const { nodes, edges, visits } = treeTrace(p.nodes, order)
    const width = Math.max(360, 80 + 47 * (nodes.length - 1))
    nodes.forEach((n) => {
      n.x =
        nodes.length === 1
          ? width / 2
          : width / 2 +
            (n.col - (nodes.length - 1) / 2) * Math.min(94, (width - 80) / (nodes.length - 1))
      n.y = 35 + 75 * n.depth
    })
    return {
      nodes,
      edges,
      width,
      height: nodes.at(-1).y + 35,
      steps: visits.map((current) => ({ current })),
    }
  }
  const n = p.nodes.length,
    radius = n === 1 ? 0 : Math.max(100, n * 12),
    width = radius * 2 + 104,
    height = radius * 2 + 74
  // Order adjacent vertices around the circle together where possible.
  // Their indices and the traversal's tie-breaking order never change.
  const positions = new Map()
  function place(i) {
    if (positions.has(i)) return
    positions.set(i, positions.size)
    for (const [a, b] of p.edges) {
      if (a === i) place(b)
      else if (b === i) place(a)
    }
  }
  for (let i = 0; i < n; i++) place(i)
  const nodes = p.nodes.map((value, i) => {
    const angle = (2 * Math.PI * positions.get(i)) / n - Math.PI / 2
    return {
      value,
      x: width / 2 + radius * 1.12 * Math.cos(angle),
      y: height / 2 + radius * Math.sin(angle),
    }
  })
  return { nodes, edges: p.edges, width, height }
}
function traversal(ctx) {
  const {
    lesson: p,
    state: { order, start },
  } = ctx
  const tree = p.kind === 'tree'
  const { nodes, edges, width, height, steps } = layout(p, order)
  const seq = tree ? steps : graphTrace(p, order, start)
  const frame = shownFrame(ctx.spec, ctx.frame, seq.length + 1)
  const visited = seq.slice(0, frame)
  const ids = visited.map((s) => s.current)
  const current = visited.at(-1)?.current
  const label = (i) => nodes[i].value
  const { image, add } = drawing(width, height, names[order] + narrative('遍历', ' traversal'))
  const natural = Math.min(width * 1.25, 760)
  image.style.maxWidth = natural + 'px'
  ctx.preferredWidth = Math.max(500, natural + 36)
  const active = ([a, b]) =>
    visited.some(
      (s) => (s.from === a && s.current === b) || (!p.directed && s.from === b && s.current === a),
    )
  for (const pair of edges.slice().sort((a, b) => Number(active(a)) - Number(active(b)))) {
    const [i, j] = pair,
      a = nodes[i],
      b = nodes[j]
    const angle = Math.atan2(b.y - a.y, b.x - a.x),
      dx = Math.cos(angle),
      dy = Math.sin(angle)
    const shift = p.directed && edges.some(([u, v]) => u === j && v === i) ? 5 : 0
    const x = b.x - dx * 22 - dy * shift,
      y = b.y - dy * 22 + dx * shift
    const on = tree ? current === j : active(pair)
    const color = on ? 'var(--accent)' : 'var(--edge)'
    add('line', {
      x1: a.x + dx * 22 - dy * shift,
      y1: a.y + dy * 22 + dx * shift,
      x2: x,
      y2: y,
      stroke: color,
      'stroke-width': on ? 3 : 1.5,
    })
    if (p.directed)
      add('path', {
        d:
          'M' +
          x +
          ' ' +
          y +
          'l' +
          (-10 * dx + 5 * dy) +
          ' ' +
          (-10 * dy - 5 * dx) +
          'l' +
          -10 * dy +
          ' ' +
          10 * dx +
          'Z',
        fill: color,
      })
  }
  nodes.forEach(({ x, y, value }, i) => {
    const now = current === i,
      seen = ids.includes(i)
    add('circle', {
      cx: x,
      cy: y,
      r: 21,
      fill: now ? 'var(--blue)' : seen ? 'var(--tint)' : 'var(--bg)',
      stroke: now ? 'var(--blue)' : seen ? 'var(--accent)' : 'var(--edge)',
      'stroke-width': 2,
    })
    const t = String(value)
    add(
      'text',
      {
        x,
        y: y + 5,
        'text-anchor': 'middle',
        fill: now ? 'var(--bg)' : seen ? 'var(--accent)' : 'var(--fg)',
        'font-size': 16,
        'font-weight': 600,
        ...(t.length > 2 ? { textLength: 33, lengthAdjust: 'spacingAndGlyphs' } : {}),
      },
      t,
    )
  })
  const orderText = ids.map(label).join(' → ') || narrative('尚未访问', 'Unvisited')
  const hint = tree
    ? rules[order]
    : narrative('从 ', 'Start at ') +
      label(start) +
      narrative(' 出发，按结点列表顺序选择邻居', ' and visit neighbors in node list order')
  let note = ctx.spec.static
    ? narrative('共访问 ', 'Visited ') + ids.length + narrative(' 个节点。', ' nodes.')
    : frame
      ? narrative('访问 ', 'Visit ') + label(current) + narrative('。', '. ')
      : narrative('点击下一步开始。', 'Click Next to start.')
  if (!ctx.spec.static && !tree && frame)
    note +=
      (order === 'bfs'
        ? narrative('待访问队列', 'Pending queue')
        : narrative('访问时的递归栈', 'Recursion stack')) +
      ' [' +
      visited.at(-1).frontier.map(label).join(', ') +
      narrative(']。', '].')
  if (frame === seq.length)
    note +=
      ids.length === nodes.length
        ? narrative('遍历完成。', 'Traversal complete.')
        : narrative('起点可达的结点已遍历完毕，另有 ', 'All reachable nodes visited. ') +
          (nodes.length - ids.length) +
          narrative(' 个不可达。', ' unreachable.')
  const view = box(
    'sequence',
    box(
      'operation',
      el('strong', '', names[order] + narrative('遍历', ' traversal')),
      el('span', 'muted', hint),
    ),
    image,
    box('visit', orderText),
    box('note', note),
  )
  view.dataset.frames = seq.length + 1
  ctx.summary =
    names[order] +
    narrative('遍历。', ' traversal.') +
    hint +
    narrative('。', '. ') +
    (frame ? narrative('已访问 ', 'Visited ') : '') +
    orderText +
    narrative('。', '. ') +
    note
  return view
}
export function structureView(ctx) {
  return linear.includes(ctx.lesson.kind) ? linearView(ctx) : traversal(ctx)
}
