import assert from 'node:assert/strict'
const tasks = [
  { name: '需求调研', start: '2026-12-14', end: '2026-12-16', progress: 100 },
  { name: '原型设计', start: '2026-12-16', end: '2026-12-20', progress: 60 },
  { name: '接口联调', start: '2026-12-19', end: '2026-12-22', progress: 0 },
  { name: '验收', start: '2026-12-23', end: '2026-12-23' },
]
const events = [
  { name: '团队评审', date: '2026-12-18', start: '09:00', end: '10:00' },
  { name: '整理调研结果', date: '2026-12-17', start: '08:30', end: '09:30', done: true },
  { name: '走查登录页原型', date: '2026-12-17', start: '10:00', end: '11:30' },
  { name: '与开发确认接口', date: '2026-12-17', start: '11:00', end: '12:00' },
  { name: '提交设计稿', date: '2026-12-18' },
]

export async function schedule({ page, frame, stream, naturalHeight, card }) {
  const show = async (title, tasks, events, fixed = false) => {
    const items = [
      { kind: 'gantt', title: '项目排期', tasks },
      { kind: 'calendar', title: '每日安排', events },
    ]
    await stream(JSON.stringify({ type: 'board', title, content: { items }, static: fixed }), false)
    await card.getByText(title, { exact: true }).waitFor()
    await frame.locator('.sc-event').first().waitFor()
    await page.locator('.vr-loading').waitFor({ state: 'hidden' })
    await naturalHeight()
    assert.equal(await frame.locator('.item-error').count(), 0)
    assert(
      await frame.locator('.sc-axis').evaluate((axis) => {
        const r = axis.getBoundingClientRect()
        const ticks = [...axis.querySelectorAll('time')]
          .map((t) => t.getBoundingClientRect())
          .filter((b) => b.width)
        return ticks.every(
          (b, i) =>
            b.left >= r.left - 1 && b.right <= r.right + 1 && (!i || ticks[i - 1].right <= b.left),
        )
      }),
    )
  }
  await show('版本交付计划', tasks, events)
  assert.deepEqual(await frame.locator('.sc-time').allTextContents(), [
    '08:30 – 09:30',
    '10:00 – 11:30',
    '11:00 – 12:00',
    '全天',
    '09:00 – 10:00',
  ])
  assert.equal(await frame.locator('.sc-overlap').count(), 2)
  assert.deepEqual(await frame.locator('.sc-progress').allTextContents(), ['100%', '60%', '0%', '—'])
  assert.deepEqual(
    await frame.locator('.sc-bar').evaluateAll((bars) => bars.map((b) => [b.style.left, b.style.width])),
    [
      ['0%', '30%'],
      ['20%', '50%'],
      ['50%', '40%'],
      ['90%', '10%'],
    ],
  )
  assert.equal(
    await frame
      .locator('.sc-fill')
      .nth(1)
      .evaluate((f) => f.style.width),
    '60%',
  )
  const first = frame.getByRole('checkbox', { name: /整理调研结果/ })
  const next = frame.getByRole('checkbox', { name: /走查登录页原型/ })
  assert(await first.isChecked())
  assert(!(await next.isChecked()))
  await card.screenshot({ path: '.local/shots/schedule.png' })
  await next.press('Space')
  assert(await next.isChecked())
  assert.equal(await frame.locator('.sc-count').innerText(), '已完成 2 / 5')
  await card.getByRole('button', { name: '重新规划' }).click()
  const draft = card.getByRole('textbox', { name: '追问内容' })
  assert.match(await draft.inputValue(), /"completed":\[2,3\]/)
  await card.getByRole('button', { name: '关闭', exact: true }).click()
  await frame.getByText('走查登录页原型', { exact: true }).click()
  assert(!(await next.isChecked()))
  await naturalHeight()

  const size = page.viewportSize()
  const style = await page.evaluate(() => {
    const old = document.body.style.cssText
    document.body.style = 'background:#14171b;color:white;padding:4px'
    return old
  })
  await page.setViewportSize({ width: 390, height: 750 })
  await show(
    '排期预览',
    [
      ...tasks,
      { name: '上线后复盘与跨年计划回顾', start: '2027-01-02', end: '2027-01-04', progress: 25 },
    ],
    [...events, { name: '无效', date: '2027-02-29' }],
    true,
  )
  assert.equal(await card.getAttribute('data-dark'), 'true')
  assert.equal(await frame.locator('.sc-event').count(), 5)
  assert.equal(await frame.getByRole('checkbox').count(), 0)
  assert.match(await frame.locator('.sc-issues').innerText(), /略过 1 项/)
  await card.screenshot({ path: '.local/shots/schedule-narrow.png' })
  await page.setViewportSize(size)
  await page.evaluate((s) => (document.body.style.cssText = s), style)
  console.log(
    'PASS gantt, local agenda checks, overlapping events, static dark narrow and date fallback',
  )
}
