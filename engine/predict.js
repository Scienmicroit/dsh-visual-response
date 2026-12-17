// Derive the right answer from the same next state that playback will show.
// Keep the order stable across a reload, but vary it between questions.
import { linear } from '../lessons.js'
import { linearSteps, graphTrace, treeTrace } from './traversal.js'
import { stageNames, scheduleNames } from './systems.js'

function question(prompt, correct, alternatives, why, explain) {
  const labels = [...new Set([correct, ...alternatives].map(String))].slice(0, 9)
  let hash = 0
  for (const c of prompt + correct) hash = (31 * hash + c.charCodeAt(0)) >>> 0
  const options = labels.map((label) => ({
    label,
    feedback: label === String(correct) ? '' : typeof explain === 'function' ? explain(label) : explain,
  }))
  // Use a deterministic shuffle to keep a restored choice meaningful.
  for (let i = options.length - 1; i > 0; i--) {
    hash = (Math.imul(hash, 1664525) + 1013904223) >>> 0
    const j = Math.floor((hash / 4294967296) * (i + 1))
    ;[options[i], options[j]] = [options[j], options[i]]
  }
  return { prompt, options, answer: options.findIndex((v) => v.label === String(correct)), why }
}

function systemQuestion(p, s, x, y, i) {
  if (p.kind === 'pv') {
    const answers = {
      pass: '申请成功',
      wait: '阻塞并入队',
      blocked: '无法执行',
      wake: '唤醒队首',
      release: '增加可用资源',
    }
    const options = y.op === 'P' ? [answers.pass, answers.wait] : [answers.wake, answers.release]
    return question(
      y.actor + ' 执行 ' + y.op + '(S) 时会发生什么？',
      answers[y.event],
      [...options, answers.blocked],
      (y.event === 'blocked' ? '' : 'S 从 ' + x.value + ' 变为 ' + y.value + '。') + y.note,
      (label) =>
        y.event === 'blocked'
          ? '阻塞进程尚未恢复执行。'
          : label === answers.blocked
            ? y.actor + ' 当前没有被阻塞。'
            : y.op === 'P'
              ? '判断阻塞要看减 1 后是否严格小于 0。'
              : '加 1 后恰好等于 0 也要唤醒队首。',
    )
  }
  if (p.kind === 'schedule') {
    const names = p.jobs.map((j) => '进程 ' + j[0])
    const idle = 'CPU 空闲'
    const rule = {
      fcfs: '先到先服务，运行至完成。',
      rr: '先取队首，时间片用完才轮换。',
      sjf: '只在 CPU 空闲时选择最短作业。',
      srtf: '比较已到达进程的剩余时间，只有严格更短才抢占。',
      hrrn: '非抢占，按 1 + 等待时间 / 服务时间选最大值。',
    }
    return question(
      '在 [' + i + ', ' + (i + 1) + ') 内谁使用 CPU？',
      names[y.cpu] ?? idle,
      [...names, idle],
      y.note,
      (label) => {
        const j = names.indexOf(label)
        if (j < 0) return '此时有可以运行的进程。'
        if (p.jobs[j][1] > i) return '它要到 t = ' + p.jobs[j][1] + ' 才到达。'
        if (!x.left[j]) return '该进程已经完成。'
        return scheduleNames[s.policy] + '：' + rule[s.policy]
      },
    )
  }
  if (p.kind === 'paging') {
    const hit = '命中',
      empty = '装入空页框',
      remove = (v) => '淘汰页 ' + v
    const options = x.slots.filter((v) => v !== null).map(remove)
    return question(
      '下次访问页 ' + y.ref + '，内存会怎样变化？',
      y.hit ? hit : y.victim === null ? empty : remove(y.victim),
      [hit, empty, ...options],
      y.note,
      (label) => {
        if (label === hit) return '当前所有页框中都没有页 ' + y.ref + '。'
        if (y.hit) return '命中时无需装入或淘汰页面。'
        if (label === empty) return '此时没有空闲页框。'
        if (y.victim === null) return '还有空闲页框，不需要淘汰。'
        return {
          fifo: '比较装入时刻，命中不改变次序。',
          lru: '比较过去的最后访问时刻，而非装入次序。',
          opt: '要看未来何时再访问，优先选择不再使用的页。',
          clock: '从当前指针开始，访问位为 1 时先清零并跳过。',
        }[s.policy]
      },
    )
  }
  if (p.kind === 'pipeline') {
    const j = y.focus >= 0 ? y.focus : y.stages.findIndex(Boolean)
    const stage = y.stages[j]
    return question(
      '第 ' + y.cycle + ' 拍，I' + (j + 1) + ' 处于什么状态？',
      stageNames[stage],
      Object.values(stageNames),
      y.note,
      (label) =>
        stage === 'stall'
          ? '源操作数还不能在这一拍供 EX 使用。'
          : label === stageNames.stall
            ? '这条指令在这一拍不必等待数据。'
            : '按 IF → ID → EX → MEM → WB 逐拍推进，停顿时保留原级。',
    )
  }
}

function visiting(p, s, i) {
  const tree = p.kind === 'tree'
  const nodes = tree ? treeTrace(p.nodes, s.order) : null
  const labels = tree ? nodes.nodes.map((x) => x.value) : p.nodes
  const seq = tree ? nodes.visits : graphTrace(p, s.order, s.start).map((x) => x.current)
  const order = {
    preorder: '前序按根、左、右',
    inorder: '中序按左、根、右',
    postorder: '后序按左、右、根',
    level: '层序按从上到下、同层从左到右',
    bfs: 'BFS 先访问队首，按编号顺序发现邻居',
    dfs: 'DFS 优先沿未访问的邻居深入，无路时回溯',
  }
  const answer = labels[seq[i]]
  const previous = seq.slice(0, i).map((idx) => String(labels[idx]))
  return question(
    '第 ' + (i + 1) + ' 次访问的结点值是什么？',
    answer,
    [...labels, '遍历已结束'],
    order[s.order] +
      '。' +
      (i ? '上一次访问的是 ' + previous.at(-1) + '，' : '') +
      '本次访问 ' +
      answer +
      '。',
    (label) =>
      previous.includes(label) && !seq.slice(i).some((idx) => String(labels[idx]) === label)
        ? '这个值对应的结点已访问过。'
        : tree
          ? '要按当前遍历规则处理整棵子树。'
          : i
            ? '先检查尚未访问的邻居和回溯顺序。'
            : '先从指定的起点开始。',
  )
}

function arrayQuestion(p, x, y) {
  if (y.key !== undefined && y.hole !== undefined && y.hole === y.focus) {
    return question(
      '下一步暂存到 key 的值是多少？',
      y.key,
      [...x.values, '不暂存'],
      y.note,
      'key 保存的是待插入的元素。',
    )
  }
  if (p.kind === 'radix' && y.focus !== undefined) {
    const place = y.place
    const v = y.values[y.focus],
      d = Math.trunc(v / place) % 10
    return question(
      '位权为 ' + place + ' 时，' + v + ' 进入哪个桶？',
      d,
      [Math.abs(d), -d, 0, (d + 1) % 10, (d + 2) % 10],
      y.note,
      '这里按带符号数位稳定分桶，负数使用非正桶号。',
    )
  }
  const index = y.values.findIndex((v, k) => v !== x.values[k])
  if (index >= 0 && index < x.values.length) {
    const choices = [x.values[index], ...x.values].filter((v) => String(v) !== String(y.values[index]))
    if (choices.length)
      return question(
        p.names
          ? '下一步完成后，' + p.names[index] + ' 的值是多少？'
          : '下一步完成后，下标 ' + index + ' 处的值是多少？',
        y.values[index],
        choices,
        y.note,
        (label) =>
          y.hole !== undefined
            ? '后移是复制，写回 key 是另一步。'
            : label === String(x.values[index])
              ? '这个位置将在下一步被改写。'
              : '注意本次写入位置和数据来源。',
      )
  }
  return question(
    p.names ? '下一步结束后，变量的值会改变吗？' : '下一步结束后，数组里的值或排列会改变吗？',
    index >= 0 || x.values.length !== y.values.length ? '改变' : '不变',
    ['改变', '不变'],
    y.note,
    p.names
      ? '区分条件判断和赋值，逐个核对发生变化的变量。'
      : '比较、标记或写入临时区都不一定会修改原数组。',
  )
}

export function prediction({ lesson: p, state: s, frame: i, sequence: seq }) {
  if (['tree', 'graph'].includes(p.kind)) return visiting(p, s, i)
  if (linear.includes(p.kind)) {
    const frames = linearSteps(p, s.ops)
    const y = frames[i + 1],
      n = frames[i].values.length
    if (s.ops[i][0] === 'find') {
      const choices = frames[i].values.map((_, k) => '下标 ' + k)
      if (!choices.length) choices.push('下标 0')
      return question(
        y.op + ' 会得到什么结果？',
        choices[y.focus] ?? '未找到',
        [...choices, '未找到'],
        y.note,
        '从下标 0 开始，查找停止在首个匹配结点。',
      )
    }
    return question(
      '执行 ' + y.op + ' 后有几个元素？',
      y.values.length,
      [Math.max(0, n - 1), n, n + 1],
      y.note,
      '先检查操作是否有效，只有成功插入或移除才会改变长度。',
    )
  }
  const x = seq[i],
    y = seq[i + 1]
  return y.values ? arrayQuestion(p, x, y) : systemQuestion(p, s, x, y, i)
}
