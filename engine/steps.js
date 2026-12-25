import { narrative as local } from '../locale/language.js'
import { sortNames, englishSortNames, sorts } from '../lessons.js'

export function validSortInput(kind, input) {
  return (
    sorts.includes(kind) &&
    Array.isArray(input) &&
    input.length > 0 &&
    input.length <= 50 &&
    input.every(
      (x) => Number.isFinite(x) && Math.abs(x) <= 1e12 && (kind !== 'radix' || Number.isSafeInteger(x)),
    )
  )
}

// Keep actual memory snapshots. A move copies a value and leaves a duplicate
// until the saved key is written into its destination.
export function sortRun(kind, input) {
  if (!validSortInput(kind, input)) throw Error('Invalid sort input')
  const a = [...input],
    frames = [],
    stages = []
  const run = { kind, unit: unit(kind), count: 0, stages, frames }
  const push = (note, code, focus, key, hole, peer) =>
    frames.push({ values: a.slice(), note, code, focus, key, hole, peer })

  // Close a logical stage at the actual algorithm boundary. It owns a
  // contiguous range of frames, including operations leaving values unchanged.
  let from = 0
  function close(phase, note, facts = {}) {
    const to = frames.length - 1
    if (from > to) throw Error('Empty sorting stage')
    if (phase === 'pass') run.count++
    const pass = run.count
    for (let i = from; i <= to; i++) {
      frames[i].phase = phase
      frames[i].pass = pass
    }
    stages.push({ phase, pass, from, to, note, values: frames[to].values, ...facts })
    from = to + 1
  }
  function start(...args) {
    push(...args)
    close(
      'initial',
      a.length === 1
        ? local('已有序，0 ', 'Already sorted, 0 ') + run.unit
        : local('原始数组', 'Original array'),
    )
  }
  function swap(i, j) {
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  if (a.length === 1) {
    start(
      local('数组只有一个元素，已经有序。', 'A single element is already sorted.'),
      local('结束', 'End'),
    )
    return run
  }
  if (kind === 'insertion') {
    start(
      local(
        '第一个元素单独有序。从第二个元素开始，依次向左寻找插入位置。',
        'The first element is sorted on its own. Starting with the second, look left for each insertion point.',
      ),
      'i = 1',
      0,
    )
    for (let i = 1; i < a.length; i++) {
      let j = i
      const key = a[i]
      push(
        local('将 ', 'Store ') +
          key +
          local(
            ' 存入独立变量 key。即使数组中的原位置被覆盖，这个值也还在。',
            ' in key. It remains available even if the original cell is overwritten.',
          ),
        'key = a[' + i + ']',
        i,
        key,
        i,
      )
      while (j > 0 && a[j - 1] > key) {
        a[j] = a[j - 1]
        push(
          a[j] +
            ' > ' +
            key +
            local('，把 ', '. Copy ') +
            a[j] +
            local(
              ' 向右复制一格。虚线标出下一处可覆盖的位置。',
              ' one place to the right. The dashed outline marks the next writable cell.',
            ),
          'a[' + j + '] = a[' + (j - 1) + ']',
          j,
          key,
          j - 1,
        )
        j--
      }
      a[j] = key
      push(
        (j === 0
          ? local('已到最左端', 'At the left edge')
          : a[j - 1] + ' ≤ ' + key + local('，停止后移', '. Stop shifting')) +
          local('，把 key 写回下标 ', '. Write key at index ') +
          j +
          local('。前 ', '. The first ') +
          (i + 1) +
          local(' 个元素已有序。', ' elements are sorted.'),
        'a[' + j + '] = key',
        j,
        key,
      )
      // Each shift follows a successful key comparison. A nonempty prefix
      // also requires the final failed comparison, unlike an index boundary.
      close('pass', local('插入 ', 'Insert ') + key, {
        shifts: i - j,
        comparisons: i - j + Number(j > 0),
        destination: j,
      })
    }
  } else if (kind === 'selection') {
    start(
      local(
        '每轮从未排序区找到最小元素，放到这一轮的起点。',
        'Find the minimum in the unsorted region and place it at the start of that region.',
      ),
      local('选择排序', 'Selection sort'),
    )
    for (let i = 0; i < a.length - 1; i++) {
      let min = i
      for (let j = i + 1; j < a.length; j++) {
        const smaller = a[j] < a[min]
        if (smaller) min = j
        push(
          local('检查下标 ', 'Check index ') +
            j +
            local(' 的 ', ' with value ') +
            a[j] +
            local('，', '. ') +
            (smaller
              ? local('更新最小值为 ', 'Update minimum to ')
              : local('当前最小值仍为 ', 'Minimum remains ')) +
            a[min] +
            local('。', '. '),
          'min = ' + min,
          min,
          undefined,
          undefined,
          j,
        )
      }
      swap(i, min)
      push(
        local('下标 ', 'Index ') +
          i +
          local(
            ' 已归位，前 ' + (i + 1) + ' 个元素已有序。',
            ' is in place. The first ' + (i === 0 ? 'element is' : i + 1 + ' elements are') + ' sorted.',
          ),
        'swap(' + i + ', ' + min + ')',
        i,
      )
      close('pass', local('选出 ', 'Select ') + a[i], {
        comparisons: a.length - i - 1,
        swaps: Number(i !== min),
      })
    }
  } else if (kind === 'shell') {
    start(
      local(
        '按间隔分组，每组分别进行插入排序。间隔最终缩小为 1。',
        'Group by gap and apply insertion sort within each group. The final gap is 1.',
      ),
      local('希尔排序', 'Shell sort'),
    )
    for (let gap = Math.floor(a.length / 2); gap; gap = Math.floor(gap / 2)) {
      for (let i = gap; i < a.length; i++) {
        let j = i
        const key = a[i]
        push(
          local('暂存 ', 'Save ') +
            key +
            local(
              '，与同一组中前一个元素比较。',
              ' and compare it with the previous value in its group.',
            ),
          'gap = ' + gap,
          i,
          key,
          i,
          i - gap,
        )
        while (j >= gap && a[j - gap] > key) {
          a[j] = a[j - gap]
          push(
            a[j] +
              local(' 大于 ', ' exceeds ') +
              key +
              local('，向后移动 ', '. Shift right by ') +
              gap +
              local(' 格。', gap === 1 ? ' place.' : ' places.'),
            'a[' + j + '] = a[' + (j - gap) + ']',
            j,
            key,
            j - gap,
          )
          j -= gap
        }
        a[j] = key
        push(
          local('将暂存值 ', 'Write saved value ') +
            key +
            local(' 写入下标 ', ' at index ') +
            j +
            local('。', '. '),
          'gap = ' + gap,
          j,
          key,
        )
      }
      close('pass', 'gap = ' + gap, { gap })
    }
  } else if (kind === 'quick') {
    start(
      local(
        '选区间最右端的元素作枢轴。左边收集不大于枢轴的元素，右边保留较大元素。',
        'Use the rightmost element as pivot. Values at most equal to the pivot move left. Larger values stay on the right.',
      ),
      local('快速排序 · 单向分区', 'Quicksort · One-way partition'),
    )
    function partition(lo, hi) {
      if (lo >= hi) return
      const pivot = a[hi],
        title = '[' + lo + ', ' + hi + ']   pivot = ' + pivot
      let i = lo
      push(
        local('枢轴是 ', 'Pivot ') +
          pivot +
          local('，从下标 ', '. Scan from index ') +
          lo +
          local(' 开始扫描。', '.'),
        title,
        hi,
      )
      for (let j = lo; j < hi; j++) {
        const x = a[j]
        if (x <= pivot) {
          swap(i, j)
          push(
            x +
              ' ≤ ' +
              pivot +
              local('，将它放到左区下标 ', '. Move it to the left partition at index ') +
              i +
              local('。', '. '),
            title,
            i,
            undefined,
            undefined,
            hi,
          )
          i++
        } else
          push(
            x + ' > ' + pivot + local('，留在较大元素区。', '. Leave it on the right.'),
            title,
            j,
            undefined,
            undefined,
            hi,
          )
      }
      swap(i, hi)
      push(
        local('枢轴 ', 'Pivot ') +
          pivot +
          local(' 归位到下标 ', ' belongs at index ') +
          i +
          local('，分治处理两侧。', '. Sort both sides recursively.'),
        title,
        i,
      )
      close('pass', title, { lo, hi, destination: i })
      partition(lo, i - 1)
      partition(i + 1, hi)
    }
    partition(0, a.length - 1)
  } else if (kind === 'merge') {
    start(
      local(
        '逐段对半拆分，奇数长度时左边多一个。先处理左段，再处理右段，最后合并。',
        'Halve each range, giving the left side the extra element. Recurse left, then right, then merge.',
      ),
      local('归并排序', 'Merge sort'),
    )
    function merge(lo, hi) {
      if (lo >= hi) return
      const mid = Math.floor((lo + hi) / 2)
      merge(lo, mid)
      merge(mid + 1, hi)
      let i = lo,
        j = mid + 1
      const buffer = []
      const title = '[' + lo + ', ' + mid + ']  +  [' + (mid + 1) + ', ' + hi + ']'
      while (i <= mid || j <= hi) {
        const index = j > hi || (i <= mid && a[i] <= a[j]) ? i++ : j++
        buffer.push(a[index])
        push(
          local('取', 'Take from the ') +
            (index <= mid ? local('左', 'left') : local('右', 'right')) +
            local('段的 ', ' run the value ') +
            a[index] +
            local('。临时数组 [', '. Buffer [') +
            buffer.join(', ') +
            local(']。', '].'),
          title,
          index,
        )
      }
      a.splice(lo, buffer.length, ...buffer)
      push(
        local('将临时数组写回下标 ', 'Write the buffer back to indices ') +
          lo +
          local(' 至 ', ' through ') +
          hi +
          local('，这段已有序。', '. This range is now sorted.'),
        title,
        lo,
        undefined,
        undefined,
        hi,
      )
      close('pass', title, { lo, mid, hi })
    }
    merge(0, a.length - 1)
  } else if (kind === 'heap') {
    start(
      local(
        '从最后一个非叶结点向前调整为大根堆，再反复取出堆顶。',
        'Build a max heap from the last internal node upward, then extract the maximum repeatedly.',
      ),
      local('堆排序', 'Heapsort'),
    )
    function sift(i, n) {
      while (2 * i + 1 < n) {
        let j = 2 * i + 1
        if (j + 1 < n && a[j + 1] > a[j]) j++
        if (a[i] >= a[j]) {
          push(
            a[i] + ' ≥ ' + a[j] + local('，已满足大根堆条件。', '. The max-heap condition holds.'),
            local('堆大小 = ', 'Heap size = ') + n,
            i,
            undefined,
            undefined,
            j,
          )
          break
        }
        swap(i, j)
        push(
          local(
            '父结点与较大的孩子交换，继续向下调整。',
            'Swap with the larger child and continue sifting down.',
          ),
          local('堆大小 = ', 'Heap size = ') + n,
          i,
          undefined,
          undefined,
          j,
        )
        i = j
      }
    }
    for (let i = Math.floor(a.length / 2) - 1; i >= 0; i--) sift(i, a.length)
    close('build', local('建成大根堆', 'Max heap built'))
    for (let i = a.length - 1; i > 0; i--) {
      swap(0, i)
      push(
        local('将最大值 ', 'Place maximum ') +
          a[i] +
          local(' 放到下标 ', ' at index ') +
          i +
          local('，右边是已排序区。', '. The suffix to the right is sorted.'),
        local('堆大小 = ', 'Heap size = ') + i,
        i,
        undefined,
        undefined,
        0,
      )
      sift(0, i)
      close('pass', local('取出 ', 'Extract ') + a[i], { heapSize: i })
    }
  } else if (kind === 'radix') {
    start(
      local(
        '从个位开始，按带符号的数位稳定分桶，再从 −9 到 9 依次收集。',
        'Start with the units digit. Distribute stably by signed digit and collect from −9 to 9.',
      ),
      local('基数排序 · LSD', 'LSD radix sort'),
    )
    const max = Math.max(...a.map(Math.abs))
    for (let place = 1; place <= Math.max(1, max); place *= 10) {
      const buckets = Array.from({ length: 19 }, () => [])
      for (let i = 0; i < a.length; i++) {
        const d = Math.trunc(a[i] / place) % 10
        buckets[d + 9].push(a[i])
        push(
          a[i] +
            local(' 的当前数位是 ', ' has digit ') +
            d +
            local('。桶 ', '. Bucket ') +
            d +
            local(' 为 [', ' contains [') +
            buckets[d + 9].join(', ') +
            local(']。', '].'),
          local('位权 = ', 'Place value = ') + place,
          i,
        )
        frames.at(-1).place = place
      }
      a.splice(0, a.length, ...buckets.flat())
      push(
        local(
          '按桶号从小到大收集，桶内保持进入顺序。',
          'Collect buckets in ascending order, keeping the insertion order inside each.',
        ),
        local('位权 = ', 'Place value = ') + place,
      )
      close('pass', local('位权 = ', 'Place value = ') + place, { place })
    }
  } else if (kind === 'bubble') {
    start(
      local(
        '从左到右比较相邻元素，每轮把最大值送到未排序区的末尾。',
        'Compare adjacent elements from left to right. Each pass moves the maximum to the end of the unsorted region.',
      ),
      'i = 0',
    )
    for (let end = a.length - 1; end > 0; end--) {
      let swaps = 0
      for (let j = 0; j < end; j++) {
        const left = a[j],
          right = a[j + 1]
        if (left > right) {
          a[j] = right
          a[j + 1] = left
          swaps++
        }
        push(
          left +
            (left > right ? ' > ' : ' ≤ ') +
            right +
            (left > right
              ? local('，交换相邻元素。', '. Swap adjacent values.')
              : local('，保留原顺序。', '. Keep the current order.')),
          local('比较 a[', 'Compare a[') + j + local('] 与 a[', '] and a[') + (j + 1) + ']',
          j + 1,
        )
      }
      close(
        'pass',
        local('比较 ', 'Compare ') +
          end +
          local(' 对，', end === 1 ? ' pair. ' : ' pairs. ') +
          (swaps ? local('归位 ', 'Place ') + a[end] : local('无交换，结束', 'No swaps. Stop.')),
        {
          comparisons: end,
          swaps,
        },
      )
      if (!swaps) break
    }
  }
  push(
    local(
      '排序完成，所有元素按从小到大的顺序排列。',
      'Sorting complete. The elements are in ascending order.',
    ),
    local('结束', 'End'),
  )
  close('complete', local('排序完成', 'Sorted'))
  return run
}

export function steps(kind, input) {
  return sortRun(kind, input).frames
}

function unit(kind) {
  if (kind === 'quick') return local('次分区', 'partitions')
  if (kind === 'merge') return local('次归并', 'merges')
  if (kind === 'heap') return local('次取顶', 'extractions')
  return local('趟', 'passes')
}

export function sortStage(kind, sequence, index) {
  const { phase, pass } = sequence[index]
  if (!phase) return ''
  if (phase === 'initial')
    return sequence[index].values.length === 1
      ? local('初始已有序 · 0 ', 'Already sorted · 0 ') + unit(kind)
      : local('初始状态', 'Initial state')
  if (phase === 'build') return local('建堆', 'Build heap')
  if (phase === 'complete') return sortTotal({ kind, count: pass, unit: unit(kind) })
  return local('第 ' + pass + ' ' + unit(kind), englishUnit(kind) + ' ' + pass)
}

function englishUnit(kind) {
  return { quick: 'Partition', merge: 'Merge', heap: 'Extraction' }[kind] ?? 'Pass'
}
export function sortTotal(run) {
  const name = run.count === 1 ? englishUnit(run.kind).toLowerCase() : run.unit
  return local('共 ' + run.count + ' ' + run.unit, run.count + ' ' + name + ' total')
}

export function sortMetrics(run) {
  const passes = run.stages.filter((s) => s.phase === 'pass')
  const totals = { passes: run.count }
  for (const key of ['shifts', 'comparisons', 'swaps']) {
    if (passes.length && passes.every((s) => Number.isInteger(s[key])))
      totals[key] = passes.reduce((n, s) => n + s[key], 0)
  }
  const side = { insertion: 'left', selection: 'left', bubble: 'right' }[run.kind]
  return { passes, totals, side }
}

function overview(run) {
  const { side } = sortMetrics(run)
  return run.stages
    .filter((s) => s.phase !== 'complete')
    .map(({ phase, from, values, note, comparisons, shifts, swaps, pass }) => ({
      sorted:
        side &&
        (pass === run.count
          ? values.length
          : side === 'right'
            ? -pass
            : pass + Number(run.kind === 'insertion')),
      badge: phase === 'initial' ? local('初始', 'Initial') : sortStage(run.kind, run.frames, from),
      note,
      code:
        phase === 'initial' && side && run.count
          ? side === 'left'
            ? local('左侧有序区逐趟扩大', 'Sorted prefix grows')
            : local('右侧有序区逐趟扩大', 'Sorted suffix grows')
          : Number.isInteger(comparisons)
            ? [
                local('比较 ', 'Comparisons ') + comparisons,
                shifts === undefined
                  ? local('交换 ', 'Swaps ') + swaps
                  : local('后移 ', 'Shifts ') + shifts,
              ].join(' · ')
            : undefined,
      values,
    }))
}

export function sortOverview(kind, input) {
  return overview(sortRun(kind, input))
}

// For older hand-authored traces, require one named algorithm and verify
// every boundary, including repeated states. Never rewrite the original trace.
export function verifiedSort(spec, p) {
  if (spec.numbers && sorts.includes(p.kind)) return sortRun(p.kind, spec.numbers)
  if (
    !spec.static ||
    p.kind !== 'trace' ||
    p.names ||
    p.lines ||
    !/^(初始|原始|排序前|initial\b|original\b|before sorting\b)/i.test(p.steps[0].note)
  )
    return
  const matches = sorts.filter(
    (k) =>
      spec.title.includes(sortNames[k]) ||
      new RegExp('\\b' + englishSortNames[k].replace(/ ?sort$/i, '[ -]?sort') + '\\b', 'i').test(
        spec.title,
      ),
  )
  if (matches.length !== 1) return
  const input = p.steps[0].values
  const kind = matches[0]
  if (!validSortInput(kind, input)) return
  const run = sortRun(kind, input)
  const rows = overview(run)
  if (
    rows.length === p.steps.length &&
    rows.every(
      ({ values }, i) =>
        values.length === p.steps[i].values.length && values.every((v, j) => v === p.steps[i].values[j]),
    )
  )
    return run
}

export function sortRows(spec, p) {
  const run = verifiedSort(spec, p)
  if (!run) return
  const rows = overview(run)
  if (p.kind !== 'trace') return rows
  return p.steps.map((row, i) => ({ ...row, badge: rows[i].badge }))
}

// A recursion tree is a projection of the actual run. Reuse the partition
// results and completed merge intervals, never split or sort a second time.
export function sortTree(run) {
  const { kind, stages, frames } = run
  if (kind !== 'quick' && kind !== 'merge') throw Error('Expected a recursive sort')
  const ranges = new Map()
  for (const s of stages) if (s.phase === 'pass') ranges.set(s.lo + ':' + s.hi, s)
  function branch(lo, hi, input, pivot = false) {
    const node = { lo, hi, values: input.slice(lo, hi + 1), pivot, children: [] }
    if (lo === hi) return node
    const stage = ranges.get(lo + ':' + hi)
    node.pass = stage.pass
    if (kind === 'merge') {
      node.children.push(branch(lo, stage.mid, input), branch(stage.mid + 1, hi, input))
    } else {
      const { destination: k, values } = stage
      if (lo < k) node.children.push(branch(lo, k - 1, values))
      node.children.push(branch(k, k, values, true))
      if (k < hi) node.children.push(branch(k + 1, hi, values))
    }
    return node
  }
  return branch(0, frames[0].values.length - 1, frames[0].values)
}
