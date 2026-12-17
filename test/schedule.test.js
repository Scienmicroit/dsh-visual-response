import assert from 'node:assert/strict'
import test from 'node:test'
import { calendarSelection, checkSchedule, scheduleData } from '../schedule.js'

const valid = { name: '计划', start: '2024-02-28', end: '2024-03-01', progress: 50 }
const day = { name: '会议', date: '2024-02-29' }

test('gantt checks real calendar days and progress without shifting invalid tasks', () => {
  const tasks = [
    valid,
    { ...valid, start: '2025-02-29' },
    { ...valid, start: '2024-02-30' },
    { ...valid, start: '2024-03-10', end: '2024-03-11', progress: 0 },
    { ...valid, start: '2024-03-02' },
    { ...valid, start: '2024-03-01', progress: 100 },
    { ...valid, progress: -1 },
    { ...valid, progress: 101 },
    { ...valid, progress: '100%' },
    { ...valid, end: '2024-03-02T00:00' },
    { ...valid, start: '0000-01-01' },
    { ...valid, start: '2023-12-31', end: '2024-01-01' },
  ]
  const input = { kind: 'gantt', tasks }
  const { rows, issues } = scheduleData(input)
  assert.deepEqual(
    rows.map(({ index, first, last }) => [index, last - first + 1]),
    [
      [0, 3],
      [3, 2],
      [5, 1],
      [11, 2],
    ],
  )
  assert.equal(issues.length, 8)
  assert.deepEqual(checkSchedule(input), issues)
})

test('calendar detects overlapping appointments but not reminders, adjacent times or different days', () => {
  const events = [
    { ...day, start: '09:00', end: '10:00' },
    { ...day, start: '10:00', end: '11:00', done: true },
    { ...day, start: '09:45', end: '09:50' },
    { ...day, start: '09:10' },
    day,
    { ...day, start: '09:20', date: '2024-03-01' },
    { ...day, start: '23:30', end: '24:00' },
    { ...day, start: '11:00' },
    { ...day, start: '11:00' },
  ]
  const before = structuredClone(events)
  const { rows, issues } = scheduleData({ kind: 'calendar', events })
  assert.deepEqual(issues, [])
  assert.deepEqual(
    rows.map((r) => r.index),
    [4, 0, 3, 2, 1, 7, 8, 6, 5],
  )
  assert.deepEqual(
    rows.filter((r) => r.overlap).map((r) => r.index),
    [0, 3, 2, 7, 8],
  )
  assert.deepEqual(events, before)
})

test('calendar checks time syntax, stable positions and saved state isolation', () => {
  const events = [
    { ...day, start: '24:00' },
    { ...day, start: '00:00', end: '00:00' },
    { ...day, done: true },
    { ...day, start: '02:60' },
    { ...day, start: '7:00' },
    { ...day, end: '17:00' },
    { ...day, start: '23:00', end: '02:00' },
    { ...day, done: 'false' },
    { ...day, html: 'bad' },
    { ...day, date: '2023-02-29' },
    day,
  ]
  const { rows, issues } = scheduleData({ kind: 'calendar', events })
  assert.equal(issues.length, 9)
  assert.deepEqual([...calendarSelection(rows, [])], [])
  assert.deepEqual([...calendarSelection(rows, [10])], [10])
  for (const invalid of [undefined, '', [-1], [99], ['10'], [0], [10, 10]])
    assert.deepEqual([...calendarSelection(rows, invalid)], [2])
  for (const item of [
    {},
    null,
    { kind: 'calendar', events: [] },
    { kind: 'gantt', tasks: Array(49).fill(valid) },
    { kind: 'gantt', tasks: [null, 'bad', {}] },
    { kind: 'calendar', events: [day], onclick: 'bad' },
  ])
    assert.throws(() => checkSchedule(item))
})
