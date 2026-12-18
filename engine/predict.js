import { local } from '../locale/language.js'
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
      pass: local('申请成功', 'Acquired'),
      wait: local('阻塞并入队', 'Block and join queue'),
      blocked: local('无法执行', 'Cannot proceed'),
      wake: local('唤醒队首', 'Wake first waiter'),
      release: local('增加可用资源', 'Increase availability'),
    }
    const options = y.op === 'P' ? [answers.pass, answers.wait] : [answers.wake, answers.release]
    return question(
      y.actor + local(' 执行 ', ' runs ') + y.op + local('(S) 时会发生什么？', '(S). What happens?'),
      answers[y.event],
      [...options, answers.blocked],
      (y.event === 'blocked'
        ? ''
        : local('S 从 ', 'S changes from ') +
          x.value +
          local(' 变为 ', ' to ') +
          y.value +
          local('。', '. ')) + y.note,
      (label) =>
        y.event === 'blocked'
          ? local('阻塞进程尚未恢复执行。', 'The blocked process has not resumed.')
          : label === answers.blocked
            ? y.actor + local(' 当前没有被阻塞。', ' is not blocked.')
            : y.op === 'P'
              ? local(
                  '判断阻塞要看减 1 后是否严格小于 0。',
                  'Blocking occurs only if the decremented value is strictly negative.',
                )
              : local(
                  '加 1 后恰好等于 0 也要唤醒队首。',
                  'Wake the first waiter even if incrementing S gives exactly zero.',
                ),
    )
  }
  if (p.kind === 'schedule') {
    const names = p.jobs.map((j) => local('进程 ', 'Process ') + j[0])
    const idle = local('CPU 空闲', 'CPU idle')
    const rule = {
      fcfs: local('先到先服务，运行至完成。', 'Run jobs in arrival order to completion.'),
      rr: local('先取队首，时间片用完才轮换。', 'Take the first job. Rotate when its quantum expires.'),
      sjf: local('只在 CPU 空闲时选择最短作业。', 'Select the shortest job only when the CPU is free.'),
      srtf: local(
        '比较已到达进程的剩余时间，只有严格更短才抢占。',
        'Compare remaining times of available jobs. Preempt only for a strictly shorter job.',
      ),
      hrrn: local(
        '非抢占，按 1 + 等待时间 / 服务时间选最大值。',
        'Run to completion. Maximize 1 + waiting time / service time.',
      ),
    }
    return question(
      local('在 [', 'Who uses the CPU during [') + i + ', ' + (i + 1) + local(') 内谁使用 CPU？', ')?'),
      names[y.cpu] ?? idle,
      [...names, idle],
      y.note,
      (label) => {
        const j = names.indexOf(label)
        if (j < 0) return local('此时有可以运行的进程。', 'A job is ready to run.')
        if (p.jobs[j][1] > i)
          return local('它要到 t = ', 'It arrives at t = ') + p.jobs[j][1] + local(' 才到达。', '.')
        if (!x.left[j]) return local('该进程已经完成。', 'This job has already completed.')
        return scheduleNames[s.policy] + local('：', ': ') + rule[s.policy]
      },
    )
  }
  if (p.kind === 'paging') {
    const hit = local('命中', 'Hit'),
      empty = local('装入空页框', 'Fill empty frame'),
      remove = (v) => local('淘汰页 ', 'Evict page ') + v
    const options = x.slots.filter((v) => v !== null).map(remove)
    return question(
      local('下次访问页 ', 'Next access to page ') +
        y.ref +
        local('，内存会怎样变化？', '. How does memory change?'),
      y.hit ? hit : y.victim === null ? empty : remove(y.victim),
      [hit, empty, ...options],
      y.note,
      (label) => {
        if (label === hit)
          return (
            local('当前所有页框中都没有页 ', 'No frame currently contains page ') +
            y.ref +
            local('。', '. ')
          )
        if (y.hit)
          return local('命中时无需装入或淘汰页面。', 'A hit requires neither a load nor an eviction.')
        if (label === empty) return local('此时没有空闲页框。', 'No free frames remain.')
        if (y.victim === null)
          return local('还有空闲页框，不需要淘汰。', 'A free frame is available. No eviction is needed.')
        return {
          fifo: local(
            '比较装入时刻，命中不改变次序。',
            'Compare load times. Hits leave the order unchanged.',
          ),
          lru: local(
            '比较过去的最后访问时刻，而非装入次序。',
            'Compare last access times rather than load times.',
          ),
          opt: local(
            '要看未来何时再访问，优先选择不再使用的页。',
            'Prefer a page that will never be used again, otherwise evict the one used farthest in the future.',
          ),
          clock: local(
            '从当前指针开始，访问位为 1 时先清零并跳过。',
            'Start at the pointer. Clear and skip each set reference bit.',
          ),
        }[s.policy]
      },
    )
  }
  if (p.kind === 'pipeline') {
    const j = y.focus >= 0 ? y.focus : y.stages.findIndex(Boolean)
    const stage = y.stages[j]
    return question(
      local('第 ', 'Cycle ') +
        y.cycle +
        local(' 拍，I', ', I') +
        (j + 1) +
        local(' 处于什么状态？', ' is in which stage?'),
      stageNames[stage],
      Object.values(stageNames),
      y.note,
      (label) =>
        stage === 'stall'
          ? local('源操作数还不能在这一拍供 EX 使用。', 'The source is not available to EX yet.')
          : label === stageNames.stall
            ? local(
                '这条指令在这一拍不必等待数据。',
                'This instruction can proceed without waiting for data.',
              )
            : local(
                '按 IF → ID → EX → MEM → WB 逐拍推进，停顿时保留原级。',
                'Advance through IF → ID → EX → MEM → WB, holding the stage during a stall.',
              ),
    )
  }
}

function visiting(p, s, i) {
  const tree = p.kind === 'tree'
  const nodes = tree ? treeTrace(p.nodes, s.order) : null
  const labels = tree ? nodes.nodes.map((x) => x.value) : p.nodes
  const seq = tree ? nodes.visits : graphTrace(p, s.order, s.start).map((x) => x.current)
  const order = {
    preorder: local('前序按根、左、右', 'Preorder visits root, left, right'),
    inorder: local('中序按左、根、右', 'Inorder visits left, root, right'),
    postorder: local('后序按左、右、根', 'Postorder visits left, right, root'),
    level: local('层序按从上到下、同层从左到右', 'Level order visits each level from left to right'),
    bfs: local(
      'BFS 先访问队首，按编号顺序发现邻居',
      'BFS visits the queue head and discovers neighbors by index',
    ),
    dfs: local(
      'DFS 优先沿未访问的邻居深入，无路时回溯',
      'DFS explores unvisited neighbors before backtracking',
    ),
  }
  const answer = labels[seq[i]]
  const previous = seq.slice(0, i).map((idx) => String(labels[idx]))
  return question(
    local('第 ', 'Visit ') + (i + 1) + local(' 次访问的结点值是什么？', '. Which node is visited?'),
    answer,
    [...labels, local('遍历已结束', 'Traversal complete')],
    order[s.order] +
      local('。', '. ') +
      (i ? local('上一次访问的是 ', 'Previous visit ') + previous.at(-1) + local('，', ', ') : '') +
      local('本次访问 ', 'Current visit ') +
      answer +
      local('。', '. '),
    (label) =>
      previous.includes(label) && !seq.slice(i).some((idx) => String(labels[idx]) === label)
        ? local('这个值对应的结点已访问过。', 'This node has already been visited.')
        : tree
          ? local('要按当前遍历规则处理整棵子树。', 'Apply the traversal rule to the entire subtree.')
          : i
            ? local(
                '先检查尚未访问的邻居和回溯顺序。',
                'Check unvisited neighbors and the backtracking order.',
              )
            : local('先从指定的起点开始。', 'Start at the specified node.'),
  )
}

function arrayQuestion(p, x, y) {
  if (y.key !== undefined && y.hole !== undefined && y.hole === y.focus) {
    return question(
      local('下一步暂存到 key 的值是多少？', 'Which value is saved in key next?'),
      y.key,
      [...x.values, local('不暂存', 'None')],
      y.note,
      local('key 保存的是待插入的元素。', 'The key holds the value being inserted.'),
    )
  }
  if (p.kind === 'radix' && y.focus !== undefined) {
    const place = y.place
    const v = y.values[y.focus],
      d = Math.trunc(v / place) % 10
    return question(
      local('位权为 ', 'At place value ') +
        place +
        local(' 时，', ', ') +
        v +
        local(' 进入哪个桶？', ' goes into which bucket?'),
      d,
      [Math.abs(d), -d, 0, (d + 1) % 10, (d + 2) % 10],
      y.note,
      local(
        '这里按带符号数位稳定分桶，负数使用非正桶号。',
        'Use stable signed-digit buckets. Negative numbers use nonpositive bucket indices.',
      ),
    )
  }
  const index = y.values.findIndex((v, k) => v !== x.values[k])
  if (index >= 0 && index < x.values.length) {
    const choices = [x.values[index], ...x.values].filter((v) => String(v) !== String(y.values[index]))
    if (choices.length)
      return question(
        p.names
          ? local('下一步完成后，', 'After the next step, what is ') +
              p.names[index] +
              local(' 的值是多少？', '?')
          : local('下一步完成后，下标 ', 'After the next step, what value is at index ') +
              index +
              local(' 处的值是多少？', '?'),
        y.values[index],
        choices,
        y.note,
        (label) =>
          y.hole !== undefined
            ? local(
                '后移是复制，写回 key 是另一步。',
                'Shifting copies a value. Writing back the key is a separate step.',
              )
            : label === String(x.values[index])
              ? local('这个位置将在下一步被改写。', 'This location will be overwritten next.')
              : local(
                  '注意本次写入位置和数据来源。',
                  'Check the destination and the source of the value.',
                ),
      )
  }
  return question(
    p.names
      ? local('下一步结束后，变量的值会改变吗？', 'Will the variables change after the next step?')
      : local(
          '下一步结束后，数组里的值或排列会改变吗？',
          'Will the array contents or order change after the next step?',
        ),
    index >= 0 || x.values.length !== y.values.length
      ? local('改变', 'Change')
      : local('不变', 'No change'),
    [local('改变', 'Change'), local('不变', 'No change')],
    y.note,
    p.names
      ? local(
          '区分条件判断和赋值，逐个核对发生变化的变量。',
          'Check each variable and distinguish tests from assignments.',
        )
      : local(
          '比较、标记或写入临时区都不一定会修改原数组。',
          'Comparisons, markers and temporary writes can leave the array unchanged.',
        ),
  )
}

export function prediction({ lesson: p, state: s, frame: i, sequence: seq }) {
  if (['tree', 'graph'].includes(p.kind)) return visiting(p, s, i)
  if (linear.includes(p.kind)) {
    const frames = linearSteps(p, s.ops)
    const y = frames[i + 1],
      n = frames[i].values.length
    if (s.ops[i][0] === 'find') {
      const choices = frames[i].values.map((_, k) => local('下标 ', 'Index ') + k)
      if (!choices.length) choices.push(local('下标 0', 'Index 0'))
      return question(
        y.op + local(' 会得到什么结果？', ' returns what result?'),
        choices[y.focus] ?? local('未找到', 'Not found'),
        [...choices, local('未找到', 'Not found')],
        y.note,
        local(
          '从下标 0 开始，查找停止在首个匹配结点。',
          'Search from index 0 and stop at the first match.',
        ),
      )
    }
    return question(
      local('执行 ', '') + y.op + local(' 后有几个元素？', ' leaves how many elements?'),
      y.values.length,
      [Math.max(0, n - 1), n, n + 1],
      y.note,
      local(
        '先检查操作是否有效，只有成功插入或移除才会改变长度。',
        'Check whether the operation succeeds. Only insertion or removal can change the length.',
      ),
    )
  }
  const x = seq[i],
    y = seq[i + 1]
  return y.values ? arrayQuestion(p, x, y) : systemQuestion(p, s, x, y, i)
}
