import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'

export async function systemLessons({ page, frame, card, stream, button, naturalHeight }) {
  const scenarios = [
    [
      '信号量 · P 与 V 的阻塞和唤醒',
      {
        kind: 'pv',
        initial: 1,
        ops: [
          ['A', 'P'],
          ['B', 'P'],
          ['C', 'P'],
          ['A', 'V'],
          ['B', 'V'],
          ['C', 'V'],
        ],
      },
    ],
    [
      '进程调度 · 比较平均等待时间',
      {
        kind: 'schedule',
        jobs: [
          ['A', 0, 5],
          ['B', 1, 3],
          ['C', 2, 1],
        ],
        policy: 'rr',
        quantum: 2,
      },
    ],
    [
      '页面置换 · 局部性与缺页率',
      { kind: 'paging', slots: 3, refs: [7, 0, 1, 2, 0, 3, 0, 4, 2, 3, 0, 3, 2], policy: 'lru' },
    ],
    [
      '五级流水线 · 数据相关与转发',
      {
        kind: 'pipeline',
        instructions: ['LW R1, 0(R2)', 'ADD R3, R1, R4', 'SUB R5, R3, R6', 'SW R5, 0(R2)'],
        forwarding: true,
      },
    ],
  ]
  const show = async ([title, content]) => {
    await stream(JSON.stringify({ type: 'lesson', title, content }), false)
    await page.getByText(title, { exact: true }).waitFor()
    await page.locator('.vr-loading').waitFor({ state: 'hidden' })
    await frame.locator('.systems').waitFor()
    await naturalHeight()
  }
  const shot = async (kind, exportDemo = true) => {
    await page.mouse.move(3, 4)
    await naturalHeight()
    await card.screenshot({ path: '.local/shots/sys-' + kind + '.png' })
    if (!exportDemo) return
    const step = Number(await seek.inputValue())
    const download = page.waitForEvent('download')
    await button('HTML').click()
    const path = '.local/shots/sys-' + kind + '.html'
    await (await download).saveAs(path)
    const offline = await page.context().browser().newPage()
    try {
      await offline.context().setOffline(true)
      await offline.goto(pathToFileURL(path).href)
      const f = offline.frameLocator('iframe')
      const saved = f.locator('#seek')
      assert.equal(await saved.inputValue(), String(step))
      await f.getByLabel('上一步').click()
      assert.equal(await saved.inputValue(), String(step - 1))
      await f.getByLabel('下一步').click()
      assert.equal(await saved.inputValue(), String(step))
    } finally {
      await offline.close()
    }
  }
  const seek = frame.locator('#seek')
  const position = async (expected) => {
    assert.equal(await frame.locator('#counter').textContent(), expected)
    assert.equal(await seek.getAttribute('aria-valuetext'), expected)
  }
  const go = async (n) => {
    await seek.press('Home')
    for (let j = 0; j < n; j++) await seek.press('ArrowRight')
  }
  await show(scenarios[0])
  await position('操作 0 / 6')
  await go(4)
  await position('操作 4 / 6')
  await frame.getByText(/唤醒队首 B/).waitFor()
  await shot('pv')
  await frame.getByLabel('上一步').click()
  await frame.getByLabel('进程名').fill('B')
  await frame.getByText('V 释放').click()
  await frame.getByText(/仍在等待/).waitFor()
  await position('操作 4 / 4')
  await frame.getByText(/实际执行 3 次/).waitFor()
  assert.equal(await seek.getAttribute('max'), '4')
  await show(scenarios[1])
  await seek.press('End')
  await position('时刻 9 / 9')
  assert.deepEqual(await frame.locator('.results b').allTextContents(), ['9', '3.33', '6.33'])
  await shot('schedule')
  await frame.getByLabel('调度策略').selectOption('srtf')
  assert.equal(await seek.inputValue(), '0')
  await seek.press('End')
  assert.deepEqual(await frame.locator('.strip>div').allTextContents(), [...'ABCBBAAAA'])
  await show(scenarios[2])
  await seek.press('End')
  await position('访问 13 / 13')
  await frame.getByText(/装入空框 3 次 · 置换 6 次/).waitFor()
  assert.equal(await frame.locator('.results b').first().textContent(), '9')
  await shot('paging')
  const predict = frame.getByRole('button', { name: '预测下一步' })
  await go(5)
  await predict.click()
  await frame.getByText(/下次访问页 3/).waitFor()
  assert.equal(await frame.locator('.grade').count(), 0)
  await button('追问').click()
  const message = await page.getByLabel('追问内容').inputValue()
  assert.match(message, /预测题/)
  assert.doesNotMatch(message, /淘汰页 1/)
  await button('关闭').click()
  const reply = (text) => frame.locator('.answers').getByText(text, { exact: true }).click()
  await reply('命中')
  await frame.locator('.grade.wrong').getByText(/再想/).waitFor()
  assert.match(await frame.locator('.grade').innerText(), /没有页 3/)
  await shot('prediction', false)
  await show(scenarios[1])
  await show(scenarios[2])
  assert.match(await frame.locator('.grade').innerText(), /没有页 3/)
  await reply('淘汰页 1')
  await frame.locator('.grade.right').waitFor()
  await frame.getByText('查看下一步').click()
  assert.equal(await seek.inputValue(), '6')
  assert.equal(await frame.locator('.practice').count(), 0)
  await predict.click()
  await seek.press('End')
  assert.equal(await frame.locator('.practice').count(), 0)
  assert(await predict.isDisabled())
  await frame.getByLabel('置换策略').selectOption('opt')
  await position('访问 13 / 13')
  await frame.getByText(/装入空框 3 次 · 置换 4 次/).waitFor()
  assert.equal(await frame.locator('.results b').first().textContent(), '7')
  await frame.getByLabel('页框数').selectOption('4')
  await frame.getByText('OPT · 4 个页框').waitFor()
  await page.waitForFunction(() =>
    Object.keys(localStorage).some(
      (key) =>
        key.startsWith('dsh-visual-response:1:') &&
        JSON.parse(localStorage.getItem(key)).state?.slots === 4,
    ),
  )
  await show(scenarios[3])
  await go(4)
  await position('周期 4 / 9')
  await frame.getByText(/加载结果/).waitFor()
  await shot('pipeline')
  await go(3)
  await predict.click()
  await reply('执行')
  await frame.locator('.grade.wrong').waitFor()
  assert.match(await frame.locator('.grade').innerText(), /停顿一拍/)
  await frame.getByText('数据转发已开启').click()
  assert.equal(await frame.locator('.practice').count(), 0)
  assert.equal(await seek.getAttribute('max'), '14')
  await seek.press('End')
  await frame.getByText(/数据相关引入 6 拍停顿/).waitFor()
  await button('追问').click()
  assert.match(await page.getByLabel('追问内容').inputValue(), /无转发/)
  await button('关闭').click()
  await show(scenarios[2])
  assert.equal(await frame.getByLabel('页框数').inputValue(), '4')
  assert.equal(await frame.getByLabel('置换策略').inputValue(), 'opt')
  assert.equal(await seek.inputValue(), '13')
  const size = page.viewportSize()
  await page.setViewportSize({ width: 375, height: 690 })
  for (const scenario of scenarios) {
    await show(scenario)
    await seek.press('End')
    await naturalHeight()
  }
  await shot('narrow', false)
  await go(2)
  await predict.click()
  await naturalHeight()
  await page.setViewportSize(size)
  await stream(
    JSON.stringify({
      type: 'lesson',
      title: '判断阻塞条件',
      content: {
        kind: 'quiz',
        question: 'S 初始为 1，执行 P(S) 后会阻塞吗？',
        options: ['会阻塞', '不会阻塞'],
        answer: 1,
        feedback: ['混淆了小于零和小于等于零。', ''],
        why: 'P 操作先减 1，仅在结果小于 0 时阻塞。此时 S = 0，申请成功。',
      },
    }),
    false,
  )
  await frame.getByText('会阻塞', { exact: true }).waitFor()
  await naturalHeight()
  await frame.getByText('会阻塞', { exact: true }).click()
  await frame.getByText(/混淆了/).waitFor()
  await shot('quiz', false)
  await frame.getByText('不会阻塞', { exact: true }).click()
  await frame.getByText(/答对了/).waitFor()
  assert.equal(await frame.getByText(/混淆了/).count(), 0)
  console.log(
    'PASS instant feedback, wrong-choice rationale, replay, spoiler-free prompt and narrow practice',
  )
  console.log(
    'PASS signed semaphore, RR/SRTF, LRU/OPT, bypass and hazards, state and four offline lessons',
  )
}
