// One grammar for the model, stored cards, in-message JSON and the local player.
export const systems = ['pv', 'schedule', 'paging', 'pipeline']
export const schedulers = ['fcfs', 'sjf', 'srtf', 'rr', 'hrrn']
export const replacement = ['fifo', 'lru', 'opt', 'clock']
export const integer = (v, min, max) => Number.isSafeInteger(v) && v >= min && v <= max
const label = (v) =>
  typeof v === 'string' && v.trim() === v && v.length > 0 && v.length <= 8 && !/\s/.test(v)
export const pvOp = (op) =>
  Array.isArray(op) && op.length === 2 && label(op[0]) && ['P', 'V'].includes(op[1])
const list = (v, max) => Array.isArray(v) && v.length > 0 && v.length <= max

export function checkSystem(p, only, check) {
  switch (p.kind) {
    case 'pv':
      only('initial', 'ops')
      check(
        p.initial === undefined || integer(p.initial, 0, 99),
        'Use an initial semaphore value of 0–99',
      )
      check(
        p.ops === undefined || (Array.isArray(p.ops) && p.ops.length <= 60 && p.ops.every(pvOp)),
        'Use up to 60 operations like ["A","P"] or ["B","V"]',
      )
      break
    case 'schedule':
      only('jobs', 'policy', 'quantum')
      check(
        list(p.jobs, 8) &&
          p.jobs.every(
            (j) =>
              Array.isArray(j) &&
              j.length === 3 &&
              label(j[0]) &&
              integer(j[1], 0, 60) &&
              integer(j[2], 1, 60),
          ) &&
          new Set(p.jobs.map((j) => j[0])).size === p.jobs.length &&
          p.jobs.reduce((t, j) => t + j[2], 0) <= 120,
        'Use 1–8 [unique name, arrival 0–60, burst 1–60] jobs, up to 120 total CPU units',
      )
      check(p.policy === undefined || schedulers.includes(p.policy), 'Use fcfs, sjf, srtf, rr or hrrn')
      check(p.quantum === undefined || integer(p.quantum, 1, 60), 'Use an integer time slice 1–60')
      break
    case 'paging':
      only('refs', 'slots', 'policy')
      check(list(p.refs, 48) && p.refs.every((v) => integer(v, 0, 999)), 'Use 1–48 page numbers (0–999)')
      check(p.slots === undefined || integer(p.slots, 1, 6), 'Use 1–6 page frames')
      check(p.policy === undefined || replacement.includes(p.policy), 'Use fifo, lru, opt or clock')
      break
    case 'pipeline':
      only('instructions', 'forwarding')
      check(list(p.instructions, 8), 'Use 1–8 instructions, e.g. LW R1, 0(R2) and ADD R3, R1, R4')
      p.instructions.forEach(instruction)
      check(
        p.forwarding === undefined || typeof p.forwarding === 'boolean',
        'Expected boolean forwarding',
      )
      break
  }
}

// A straight-line teaching ISA. Each read is needed by EX, stores included.
// Keep the ISA explicit so unsupported control flow can't give a false timing.
export function instruction(text) {
  function invalid() {
    throw Error(
      'Use LW R1, 0(R2), SW R1, 0(R2), ADD R3, R1, R4, ADDI R2, R1, 1, NOP or independent I1, I2…',
    )
  }
  if (typeof text !== 'string' || text.length > 52) invalid()
  const line = text.trim().toUpperCase()
  if (/^(I\d{1,3}|NOP)$/.test(line)) return { reads: [], load: false }
  const [op, ...args] = line.split(/[\s,]+/)
  function reg(r) {
    if (typeof r !== 'string' || !/^\$?(?:[RX]\d{1,2}|[A-Z]\d?|\d{1,2}|ZERO|SP|RA|GP|FP)$/.test(r))
      invalid()
    const key = r.replace(/^\$/, '')
    return /^(?:[RX]?0|ZERO)$/.test(key) ? null : key
  }
  let reads,
    write,
    load = false
  if (['LW', 'LD', 'SW', 'SD'].includes(op)) {
    const addr = args
      .slice(1)
      .join('')
      .match(/^(?:[+-]?\d+)?\(([^()]+)\)$/)
    if (!addr) invalid()
    reads = [reg(addr[1])]
    load = op[0] === 'L'
    if (load) write = reg(args[0])
    else reads.push(reg(args[0]))
  } else {
    if (args.length !== 3) invalid()
    write = reg(args[0])
    reads = [reg(args[1])]
    if (['ADD', 'SUB', 'AND', 'OR', 'XOR', 'SLT', 'DADD', 'DSUB'].includes(op)) reads.push(reg(args[2]))
    else if (
      !['ADDI', 'SUBI', 'ANDI', 'ORI', 'XORI', 'SLTI', 'SLL', 'SRL'].includes(op) ||
      !/^#?[+-]?\d+$/.test(args[2])
    )
      invalid()
  }
  return { reads: reads.filter(Boolean), write, load }
}
