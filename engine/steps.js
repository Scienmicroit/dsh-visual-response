import { sortNames, sorts } from '../lessons.js'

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
    close('initial', a.length === 1 ? '已有序，0 ' + run.unit : '原始数组')
  }
  function swap(i, j) {
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  if (a.length === 1) {
    start('数组只有一个元素，已经有序。', '结束')
    return run
  }
  if (kind === 'insertion') {
    start('第一个元素单独有序。从第二个元素开始，依次向左寻找插入位置。', 'i = 1', 0)
    for (let i = 1; i < a.length; i++) {
      let j = i
      const key = a[i]
      push(
        '将 ' + key + ' 存入独立变量 key。即使数组中的原位置被覆盖，这个值也还在。',
        'key = a[' + i + ']',
        i,
        key,
        i,
      )
      while (j > 0 && a[j - 1] > key) {
        a[j] = a[j - 1]
        push(
          a[j] + ' > ' + key + '，把 ' + a[j] + ' 向右复制一格。虚线标出下一处可覆盖的位置。',
          'a[' + j + '] = a[' + (j - 1) + ']',
          j,
          key,
          j - 1,
        )
        j--
      }
      a[j] = key
      push(
        (j === 0 ? '已到最左端' : a[j - 1] + ' ≤ ' + key + '，停止后移') +
          '，把 key 写回下标 ' +
          j +
          '。前 ' +
          (i + 1) +
          ' 个元素已有序。',
        'a[' + j + '] = key',
        j,
        key,
      )
      close('pass', '插入 ' + key, { shifts: i - j, destination: j })
    }
  } else if (kind === 'selection') {
    start('每轮从未排序区找到最小元素，放到这一轮的起点。', '选择排序')
    for (let i = 0; i < a.length - 1; i++) {
      let min = i
      for (let j = i + 1; j < a.length; j++) {
        const smaller = a[j] < a[min]
        if (smaller) min = j
        push(
          '检查下标 ' +
            j +
            ' 的 ' +
            a[j] +
            '，' +
            (smaller ? '更新最小值为 ' : '当前最小值仍为 ') +
            a[min] +
            '。',
          'min = ' + min,
          min,
          undefined,
          undefined,
          j,
        )
      }
      swap(i, min)
      push('下标 ' + i + ' 已归位，前 ' + (i + 1) + ' 个元素已有序。', 'swap(' + i + ', ' + min + ')', i)
      close('pass', '选出 ' + a[i], { comparisons: a.length - i - 1, swaps: Number(i !== min) })
    }
  } else if (kind === 'shell') {
    start('按间隔分组，每组分别进行插入排序。间隔最终缩小为 1。', '希尔排序')
    for (let gap = Math.floor(a.length / 2); gap; gap = Math.floor(gap / 2)) {
      for (let i = gap; i < a.length; i++) {
        let j = i
        const key = a[i]
        push('暂存 ' + key + '，与同一组中前一个元素比较。', 'gap = ' + gap, i, key, i, i - gap)
        while (j >= gap && a[j - gap] > key) {
          a[j] = a[j - gap]
          push(
            a[j] + ' 大于 ' + key + '，向后移动 ' + gap + ' 格。',
            'a[' + j + '] = a[' + (j - gap) + ']',
            j,
            key,
            j - gap,
          )
          j -= gap
        }
        a[j] = key
        push('将暂存值 ' + key + ' 写入下标 ' + j + '。', 'gap = ' + gap, j, key)
      }
      close('pass', 'gap = ' + gap, { gap })
    }
  } else if (kind === 'quick') {
    start(
      '选区间最右端的元素作枢轴。左边收集不大于枢轴的元素，右边保留较大元素。',
      '快速排序 · 单向分区',
    )
    function partition(lo, hi) {
      if (lo >= hi) return
      const pivot = a[hi],
        title = '[' + lo + ', ' + hi + ']   pivot = ' + pivot
      let i = lo
      push('枢轴是 ' + pivot + '，从下标 ' + lo + ' 开始扫描。', title, hi)
      for (let j = lo; j < hi; j++) {
        const x = a[j]
        if (x <= pivot) {
          swap(i, j)
          push(x + ' ≤ ' + pivot + '，将它放到左区下标 ' + i + '。', title, i, undefined, undefined, hi)
          i++
        } else push(x + ' > ' + pivot + '，留在较大元素区。', title, j, undefined, undefined, hi)
      }
      swap(i, hi)
      push('枢轴 ' + pivot + ' 归位到下标 ' + i + '，分治处理两侧。', title, i)
      close('pass', title, { lo, hi, destination: i })
      partition(lo, i - 1)
      partition(i + 1, hi)
    }
    partition(0, a.length - 1)
  } else if (kind === 'merge') {
    start('反复平分区间，直到每段只有一个元素，再两两归并。', '归并排序')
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
          '取' +
            (index <= mid ? '左' : '右') +
            '段的 ' +
            a[index] +
            '。临时数组 [' +
            buffer.join(', ') +
            ']。',
          title,
          index,
        )
      }
      a.splice(lo, buffer.length, ...buffer)
      push(
        '将临时数组写回下标 ' + lo + ' 至 ' + hi + '，这段已有序。',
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
    start('从最后一个非叶结点向前调整为大根堆，再反复取出堆顶。', '堆排序')
    function sift(i, n) {
      while (2 * i + 1 < n) {
        let j = 2 * i + 1
        if (j + 1 < n && a[j + 1] > a[j]) j++
        if (a[i] >= a[j]) {
          push(a[i] + ' ≥ ' + a[j] + '，已满足大根堆条件。', '堆大小 = ' + n, i, undefined, undefined, j)
          break
        }
        swap(i, j)
        push('父结点与较大的孩子交换，继续向下调整。', '堆大小 = ' + n, i, undefined, undefined, j)
        i = j
      }
    }
    for (let i = Math.floor(a.length / 2) - 1; i >= 0; i--) sift(i, a.length)
    close('build', '建成大根堆')
    for (let i = a.length - 1; i > 0; i--) {
      swap(0, i)
      push(
        '将最大值 ' + a[i] + ' 放到下标 ' + i + '，右边是已排序区。',
        '堆大小 = ' + i,
        i,
        undefined,
        undefined,
        0,
      )
      sift(0, i)
      close('pass', '取出 ' + a[i], { heapSize: i })
    }
  } else if (kind === 'radix') {
    start('从个位开始，按带符号的数位稳定分桶，再从 −9 到 9 依次收集。', '基数排序 · LSD')
    const max = Math.max(...a.map(Math.abs))
    for (let place = 1; place <= Math.max(1, max); place *= 10) {
      const buckets = Array.from({ length: 19 }, () => [])
      for (let i = 0; i < a.length; i++) {
        const d = Math.trunc(a[i] / place) % 10
        buckets[d + 9].push(a[i])
        push(
          a[i] + ' 的当前数位是 ' + d + '。桶 ' + d + ' 为 [' + buckets[d + 9].join(', ') + ']。',
          '位权 = ' + place,
          i,
        )
        frames.at(-1).place = place
      }
      a.splice(0, a.length, ...buckets.flat())
      push('按桶号从小到大收集，桶内保持进入顺序。', '位权 = ' + place)
      close('pass', '位权 = ' + place, { place })
    }
  } else if (kind === 'bubble') {
    start('从左到右比较相邻元素，每轮把最大值送到未排序区的末尾。', 'i = 0')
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
            (left > right ? '，交换相邻元素。' : '，保留原顺序。'),
          '比较 a[' + j + '] 与 a[' + (j + 1) + ']',
          j + 1,
        )
      }
      close('pass', '比较 ' + end + ' 对，' + (swaps ? '归位 ' + a[end] : '无交换，结束'), {
        comparisons: end,
        swaps,
      })
      if (!swaps) break
    }
  }
  push('排序完成，所有元素按从小到大的顺序排列。', '结束')
  close('complete', '排序完成')
  return run
}

export function steps(kind, input) {
  return sortRun(kind, input).frames
}

function unit(kind) {
  if (kind === 'quick') return '次分区'
  if (kind === 'merge') return '次归并'
  if (kind === 'heap') return '次取顶'
  return '趟'
}

export function sortStage(kind, sequence, index) {
  const { phase, pass } = sequence[index]
  if (!phase) return ''
  if (phase === 'initial')
    return sequence[index].values.length === 1 ? '初始已有序 · 0 ' + unit(kind) : '初始状态'
  if (phase === 'build') return '建堆'
  return (phase === 'complete' ? '共 ' : '第 ') + pass + ' ' + unit(kind)
}

export function sortTotal(run) {
  return '共 ' + run.count + ' ' + run.unit
}

function overview(run) {
  return run.stages
    .filter((s) => s.phase !== 'complete')
    .map(({ phase, from, values, note }) => ({
      badge: phase === 'initial' ? '初始' : sortStage(run.kind, run.frames, from),
      note,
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
    !/^(初始|原始|排序前)/.test(p.steps[0].note)
  )
    return
  const matches = sorts.filter((k) => spec.title.includes(sortNames[k]))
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
