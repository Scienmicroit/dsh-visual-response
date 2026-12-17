// Exercise the real DSH preset picker and actual outbound model requests.
// Only the loopback provider is simulated. Replies below are rendering fixtures.
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { chromium } from 'playwright'

const host = 'http://127.0.0.1:' + (process.env.DSH_PORT || '19425')
const providerPort = Number(process.env.PROVIDER_PORT || 19426)
const log = readFileSync(process.env.DSH_LOG || '.local/dsh-presets.log', 'utf8')
const url = log.split(/\s+/).find((s) => s.startsWith(host))
assert(url && new URL(url).origin === host)
assert.equal(process.env.DEEPSEEK_BASE_URL, 'http://127.0.0.1:' + providerPort)

const chat = '可视化对话'
const learning = '可视化学习'
const standard = '标准模式'
const measure = process.env.MEASURE_PRESETS === '1'
const fence = String.fromCharCode(96).repeat(3)
const figure = (title, content, options = {}) =>
  '\n\n' +
  fence +
  'dsh-visual\n' +
  JSON.stringify({ type: 'lesson', title, ...options, content }) +
  '\n' +
  fence +
  '\n\n'

// Each preset gets the same fresh question in a new session. Keep the user
// turns independent from the mock replies and their rendering assertions.
const cases = [
  {
    title: '订单与明细的组合关系',
    prompt: '请详细讲解 UML 类图里的组合关系。以订单和订单明细为例，实心菱形应该画在哪一端？',
    strategy: /概念详解/,
    answer:
      '实心菱形画在订单这一端，它标出组合关系中的整体。' +
      figure('已提交订单及其明细', {
        kind: 'uml',
        classes: [
          { name: '订单', fields: ['订单号'] },
          { name: '订单明细', fields: ['商品编号', '数量'] },
        ],
        relations: [['订单', '订单明细', 'composition', '包含', '1', '1..*']],
      }) +
      '假设每张已提交订单至少有一条明细，每条明细只属于一张订单。删除订单时，其明细也随之删除。',
    selector: '.software svg[data-diagram="uml"]',
  },
  {
    title: '冒泡排序第一趟',
    prompt: '冒泡排序为什么第一趟就能把最大值放到末尾？拿 [7, 2, 9, 4] 带我一步步看。',
    strategy: /原题分步/,
    answer:
      '每次比较相邻两个数，都把其中较大的留在右边，继续参加下一次比较。' +
      figure('从左到右比较相邻元素', { kind: 'bubble' }, { numbers: [7, 2, 9, 4] }) +
      '第一次交换 7 和 2。**第 3 步 · 比较 7 和 9**，顺序正确，保持不动。最后交换 9 和 4，最大值 9 就到了末尾。',
    selector: '.cell b',
  },
  {
    title: '抛物线的两种平移',
    prompt: '把抛物线 y = x² 分别向右和向上平移两个单位，函数表达式和顶点位置有什么区别？',
    strategy: /对比辨析/,
    answer:
      '向右平移改变顶点的横坐标，向上平移改变顶点的纵坐标。' +
      figure(
        '同一条抛物线的两种平移',
        {
          x: [-2, 4],
          curves: [
            { name: '原曲线', expr: 'x**2' },
            { name: '向右', expr: '(x-h)**2' },
            { name: '向上', expr: 'x**2+k' },
          ],
        },
        {
          type: 'function',
          controls: [
            { key: 'h', label: '向右平移', min: 0, max: 3, step: 0.1, value: 2 },
            { key: 'k', label: '向上平移', min: 0, max: 3, step: 0.1, value: 2 },
          ],
        },
      ) +
      '向右得到 y = (x − 2)²，顶点是 (2, 0)。向上得到 y = x² + 2，顶点是 (0, 2)。',
    selector: 'canvas',
  },
]
const budget = {
  title: '月度预算',
  prompt: '每月有 2000 元生活费，住宿费另算，怎么分配？',
  answer:
    '可以先留出 300 元作为应急金，剩下 1700 元用于日常开支。' +
    figure(
      '每月生活费分配示例',
      {
        kind: 'bar',
        unit: '元',
        labels: ['餐饮', '交通', '日用品', '休闲', '应急金'],
        series: [{ name: '每月预算', data: [1100, 150, 250, 200, 300] }],
      },
      { type: 'chart', static: true },
    ) +
    '餐饮按 30 天算，每天约 37 元。如果食堂价格较低，月末可以把结余转入应急金。',
  selector: 'canvas',
}
const quiz = {
  title: '信号量练习',
  prompt: '信号量减到零会怎样？给我一道自测题。',
  answer:
    '先试着判断下面的情形。' +
    figure('判断阻塞条件', {
      kind: 'quiz',
      question: 'S 从 1 减为 0，会阻塞吗？',
      options: ['阻塞', '不阻塞'],
      answer: 1,
      why: 'P 操作减 1 后，只有 S 严格小于 0 才阻塞。',
      feedback: ['先检查是否严格小于零。', ''],
    }),
  selector: '.quiz',
}

// Capture the tool list separately from the text. Tool schemas can contain
// sample phrases, so assertions about a first-turn hint must exclude them.
let pending
const requests = []
const server = createServer(async (req, res) => {
  const chunks = []
  for await (const part of req) chunks.push(part)
  const raw = Buffer.concat(chunks)
  const body = JSON.parse(raw.toString())
  const messages = body.messages || []
  const active = pending
  const index = active
    ? messages.findLastIndex((m) => m.role === 'user' && m.content.some((c) => c.text === active.prompt))
    : -1
  const userTurn = index !== -1
  if (userTurn)
    requests.push({
      effort: body.output_config?.effort,
      size: raw.length,
      toolBytes: Buffer.byteLength(JSON.stringify(body.tools || [])),
      names: (body.tools || []).map((t) => t.name).sort(),
      instructions: JSON.stringify([body.system, messages]),
      recent: JSON.stringify(messages.slice(index)),
    })
  // The host also requests a short title, with no tools or original user block.
  const text = userTurn ? active.answer : active?.title || '模式测试'
  res.writeHead(200, { 'Content-Type': 'text/event-stream' })
  function event(type, data = {}) {
    res.write('event: ' + type + '\ndata: ' + JSON.stringify({ type, ...data }) + '\n\n')
  }
  event('message_start', {
    message: {
      id: 'msg_' + requests.length,
      type: 'message',
      role: 'assistant',
      model: body.model,
      content: [],
      usage: { input_tokens: 80, output_tokens: 0 },
    },
  })
  event('content_block_start', { index: 0, content_block: { type: 'text', text: '' } })
  event('content_block_delta', { index: 0, delta: { type: 'text_delta', text } })
  event('content_block_stop', { index: 0 })
  event('message_delta', { delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 15 } })
  event('message_stop')
  res.end()
})
server.listen(providerPort, '127.0.0.1')
await once(server, 'listening')
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const page = await browser.newPage({ viewport: { width: 1320, height: 1040 } })
page.setDefaultTimeout(9500)
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
const learningCalls = []
page.on('request', (req) => {
  if (new URL(req.url()).pathname.endsWith('/learning')) learningCalls.push(req.method())
})
const picker = page
  .locator('button[aria-haspopup=menu]:enabled')
  .filter({ hasText: /标准模式|可视化对话|可视化学习/ })
  .first()
const box = page.locator('[data-composer-input]').first()
const button = (name) => page.getByRole('button', { name, exact: true }).first()
const dialog = page.locator('.vr-preferences[open]')
const shot = async (name) => {
  await page.mouse.move(2, 2)
  await page.screenshot({ animations: 'disabled', path: '.local/shots/preset-' + name + '.png' })
}
async function settled(f) {
  await f.owner().evaluate(async (node) => {
    let last,
      stable = 0
    for (let i = 0; i < 100; i++) {
      await new Promise(requestAnimationFrame)
      const { top, height } = node.getBoundingClientRect()
      const next = top + ':' + height
      stable = next === last ? stable + 1 : 0
      if (stable >= 6) return
      last = next
    }
    throw Error('Host layout did not settle')
  })
}
async function choose(mode) {
  if (requests.length) await page.getByText('新会话', { exact: true }).first().click()
  await picker.waitFor()
  if ((await box.getAttribute('contenteditable')) === 'false') await box.click()
  await page.locator('[data-composer-input][contenteditable=true]').first().waitFor()
  await picker.click()
  const menu = page.getByRole('menu')
  await menu.getByText(chat, { exact: true }).waitFor()
  await menu.getByText(learning, { exact: true }).waitFor()
  if (!requests.length) await shot('menu')
  await menu.getByText(mode, { exact: true }).click()
  await menu.waitFor({ state: 'hidden' })
  await picker.filter({ hasText: mode }).waitFor()
}
async function send(mode, item) {
  const start = requests.length
  pending = item
  await box.fill(item.prompt)
  await box.press('Enter')
  await page.getByText(item.answer.split('\n')[0], { exact: true }).first().waitFor()
  assert.equal(requests.length, start + 1, 'Expected one model request containing the exact prompt')
  const req = requests.at(-1)
  if (measure && cases.includes(item)) {
    console.log('SIZE', mode, item.title, req.names.length, req.toolBytes, req.size)
    if (mode === standard) {
      assert(req.names.includes('visualize'))
      assert(!req.instructions.includes('本轮自适应讲解'))
      return
    }
  }
  const inline =
    cases.includes(item) ||
    item === budget ||
    item === quiz ||
    item.off ||
    ['概念追问', '错因', '换例', '改正'].includes(item.title)
  const names = item.names ?? (inline ? [] : ['visualize'])
  assert.deepEqual(req.names, names, item.title + ' ' + req.names.join(','))
  assert(req.instructions.includes('当前为「' + mode + '」'), 'Missing role ' + mode)
  if (item.off) assert.match(req.instructions, /当前会话已关闭可视化回答/)
  else assert(req.instructions.includes('dsh-visual'), 'Missing inline visual guidance')
  const hint = req.recent.match(/本轮自适应讲解（.{1,10}）/)?.[0] || ''
  if (mode === chat)
    assert(!req.instructions.includes('本轮自适应讲解'), 'Chat leaked a learning suggestion')
  else if (item.strategy)
    assert(item.strategy.test(hint), 'Expected ' + item.strategy + ' for ' + item.title)
  if (cases.includes(item)) {
    const idx = cases.indexOf(item)
    assert(
      req.recent.includes(['aggregation/composition', '排序直接写', '曲线用 function'][idx]),
      'scene missing ' + item.title,
    )
    assert(!req.recent.includes('系统演示用 lesson'))
  }
  if (item.absent) assert(!item.absent.test(req.recent), 'Unexpected hint on ' + item.title)
  console.log('PASS', mode, item.title, req.names.join(','), hint)
  if (!item.selector) return
  const f = page.frameLocator('.vr-card iframe').last()
  await f.locator(item.selector).first().waitFor()
  await settled(f)
  assert.equal(await f.locator('#error').innerText(), '')
  return f
}

async function disableVisuals() {
  await dialog.locator('.vr-option').filter({ hasText: '关闭' }).click()
  await dialog.locator('.vr-option[aria-pressed=true]:enabled').filter({ hasText: '关闭' }).waitFor()
  await button('关闭设置').click()
}

try {
  await page.goto(url)
  await page
    .getByText('继续', { exact: true })
    .first()
    .click({ timeout: 3000 })
    .catch(() => {})
  await choose(chat)
  await send(chat, budget)
  await shot('chat')
  await send(chat, {
    title: '日常交流',
    prompt: '今天有点累。',
    answer: '今天已经辛苦了。现在想聊一聊，还是先休息一会儿？',
  })
  await button('会话可视化偏好').click()
  await disableVisuals()
  await send(chat, {
    title: '关闭配图',
    prompt: '我想散步放松一下。',
    answer: '可以慢慢走一小圈，给自己留点安静的时间。',
    off: true,
  })
  await send(chat, {
    title: '明确查证',
    prompt: '请联网核对最新天气预报。',
    answer: '检索条件测试。',
    off: true,
    names: ['web_fetch', 'web_search'],
  })
  await send(chat, {
    title: '退出查证',
    prompt: '听起来不错。',
    answer: '继续聊天。',
    off: true,
    names: [],
  })
  // Ask identical questions in independent sessions under both presets.
  for (const mode of [chat, learning]) {
    for (const [i, item] of cases.entries()) {
      if (mode === learning && !i) assert.deepEqual(learningCalls, [], 'Chat accessed learning records')
      await choose(mode)
      const f = await send(mode, item)
      if (i === 0) {
        assert.equal(await f.locator('.software .se-node').count(), 2)
        await f.locator('.se-guide').getByText('实心菱形在整体端').waitFor()
        if (mode === learning) {
          await shot('learning')
          await send(mode, {
            title: '概念追问',
            prompt: '还是没听懂',
            answer: '再看一份试卷和它的答题栏。答题栏属于试卷，所以实心菱形放在试卷那一端。',
            strategy: /换例演示|换例拆解/,
          })
          await send(mode, {
            title: '切换到日常话题',
            prompt: '详细讲解怎么做月度预算。',
            answer: '先列出固定开销，再看可调节的支出。',
            names: [],
            absent: /把连线两端的角色/,
          })
        }
      }
      if (i === 1) {
        await f.getByLabel('下一步').click()
        await f.getByText(/7 > 2，交换相邻元素/).waitFor()
        assert.deepEqual(await f.locator('.cell b').allTextContents(), ['2', '7', '9', '4'])
        await f.getByLabel('下一步').click()
        await f.getByText(/7 ≤ 9，保留原顺序/).waitFor()
        assert.deepEqual(await f.locator('.cell b').allTextContents(), ['2', '7', '9', '4'])
        await f.getByLabel('下一步').click()
        await f.getByText(/9 > 4，交换相邻元素/).waitFor()
        assert.deepEqual(await f.locator('.cell b').allTextContents(), ['2', '7', '4', '9'])
        if (mode === learning) await shot('bubble')
        await f.getByLabel('上一步').click()
        await f.getByLabel('上一步').click()
        assert.equal(await f.locator('#seek').inputValue(), '1')
        if (mode === chat) {
          // A prediction is graded locally in chat, without any learning record.
          await f.getByText('预测下一步', { exact: true }).click()
          await f.locator('.answers button').first().click()
          await f.locator('.grade').waitFor()
          await button('会话可视化偏好').click()
          await dialog.locator('.vr-option:enabled').first().waitFor()
          assert.equal(await dialog.getByRole('switch', { name: '自适应讲解' }).count(), 0)
          await button('关闭设置').click()
        }
      }
      if (i === 2) {
        const horizontal = f.getByLabel('向右平移')
        const vertical = f.getByLabel('向上平移')
        assert.equal(await horizontal.inputValue(), '2')
        if (mode === learning) await shot('parabola')
        await horizontal.press('ArrowLeft')
        assert.equal(await horizontal.inputValue(), '1.9')
        assert.equal(await vertical.inputValue(), '2')
      }
    }
  }
  await choose(learning)
  const f = await send(learning, quiz)
  async function answer(label, correct) {
    const delivery = page.waitForResponse(
      (r) =>
        r.url().endsWith('/learning') &&
        r.request().method() === 'POST' &&
        r.request().postDataJSON()?.action === 'grade',
    )
    await settled(f)
    await f.getByText(label, { exact: true }).click()
    const response = await delivery
    assert.equal(response.status(), 204)
    const data = response.request().postDataJSON()
    assert.equal(data.correct, correct)
    assert.equal(data.kind, 'quiz')
    assert.deepEqual(Object.keys(data).sort(), ['action', 'card', 'correct', 'frame', 'kind', 'session'])
  }
  await answer('阻塞', false)
  await f.locator('.grade.wrong').waitFor()
  await send(learning, {
    title: '错因',
    prompt: '为什么？',
    answer: '这里的判断条件是 S < 0。减到 0 表示刚好用掉最后一个资源，这次申请仍然成功。',
    strategy: /辨析错因/,
  })
  assert.match(requests.at(-1).recent, /最近练习为选择题/)
  await send(learning, {
    title: '换例',
    prompt: '还是没听懂',
    answer: '想象停车场只剩一个空位。你把车停进去，空位变成 0，需要等待的是下一辆车。',
    strategy: /换例拆解/,
  })
  await answer('不阻塞', true)
  await f.locator('.grade.right').waitFor()
  await send(learning, {
    title: '改正',
    prompt: '再讲一下这题。',
    answer: '记住临界点。P 操作后 S 为 0 时申请成功，变成 −1 才需要阻塞。',
    strategy: /巩固关键条件/,
  })
  await button('会话可视化偏好').click()
  await dialog.getByText(/最近作答.*已改对.*巩固关键条件/).waitFor()
  await shot('settings')
  await button('清除讲解记录').click()
  await dialog.getByText('已清除本次讲解记录。').waitFor()
  const toggle = dialog.getByRole('switch', { name: '自适应讲解' })
  await toggle.click()
  await dialog.locator('[role=switch][aria-checked=false]:enabled').waitFor()
  await button('关闭设置').click()
  await send(learning, {
    title: '关闭建议',
    prompt: '我没听懂，举个例子',
    answer: '如果有两张票，售出最后一张后，余票就是零。',
    absent: /本轮自适应讲解/,
  })
  await button('会话可视化偏好').click()
  await toggle.click()
  await dialog.locator('[role=switch][aria-checked=true]:enabled').waitFor()
  await disableVisuals()
  await send(learning, {
    title: '关闭配图',
    prompt: '详细讲解一下信号量。',
    answer: '信号量记录资源的申请和归还情况。',
    off: true,
    absent: /本轮自适应讲解/,
  })
  await choose(learning)
  await send(learning, {
    title: '规划',
    prompt: '帮我安排考前两周的复习计划。',
    answer: '方案的重点是复习。',
    names: [],
  })
  assert.match(requests.at(-1).recent, /分阶段计划/)
  await button('会话可视化偏好').click()
  const webChoice = dialog.getByRole('button', { name: '按需联网', exact: true })
  const files = dialog.getByRole('checkbox', { name: /只读文件/ })
  await dialog.locator('.vr-detail').filter({ hasText: '详尽' }).click()
  await dialog.locator('.vr-option').filter({ hasText: '图文并茂' }).click()
  await dialog.locator('.vr-option:enabled').first().waitFor()
  const effort = dialog.locator('.vr-effort:enabled')
  console.log('Native effort choices', await effort.allTextContents())
  const low = effort.filter({ hasText: /^low$/i }),
    high = effort.filter({ hasText: /^high$/i })
  assert.equal(await low.count(), 1)
  assert.equal(await high.count(), 1)
  {
    await low.click()
    await dialog
      .locator('.vr-effort:enabled[aria-pressed=true]')
      .filter({ hasText: /^low$/i })
      .waitFor({ timeout: 4000 })
    await shot('rich-low')
    await button('关闭设置').click()
    await send(learning, {
      title: '请求判定',
      prompt: '如何理解多资源的安全序列？',
      answer: '寻找能依次完成所有进程的顺序。',
      names: [],
    })
    assert.match(requests.at(-1).recent, /试分配流程/)
    assert.match(requests.at(-1).instructions, /回答详尽度「详尽」/)
    assert.equal(requests.at(-1).effort, 'low')
    await button('会话可视化偏好').click()
    await high.first().waitFor()
    assert.equal(await dialog.locator('.vr-choice[aria-label="推理强度"]').count(), 1)
    await high.click()
    await page.waitForTimeout(400)
    console.log(
      'After toggle',
      await dialog
        .locator('.vr-effort')
        .evaluateAll((bs) => bs.map((e) => [e.innerText, e.getAttribute('aria-pressed'), e.disabled])),
    )
    await dialog
      .locator('.vr-effort:enabled[aria-pressed=true]')
      .filter({ hasText: /^high$/i })
      .waitFor({ timeout: 4000 })
    await button('关闭设置').click()
    await send(learning, {
      title: '概念检验',
      prompt: '怎样理解多个进程的死锁避免？',
      answer: '可用资源充足还要检查未来能否依次完成。',
      names: [],
    })
    assert.match(requests.at(-1).instructions, /回答详尽度「详尽」/)
    assert.equal(requests.at(-1).effort, 'high')
    await button('会话可视化偏好').click()
  }
  await dialog.locator('.vr-option').filter({ hasText: '简洁' }).click()
  await webChoice.click()
  await files.click()
  await dialog.locator('input[type=checkbox]:enabled:checked').waitFor()
  await shot('optional')
  await button('关闭设置').click()
  await send(learning, {
    title: '只读和搜索',
    prompt: '查证网址 https://example.com 的最新内容。',
    answer: '查看可用工具。',
    names: ['read', 'read_image', 'visualize', 'web_fetch', 'web_search'],
  })
  assert.match(requests.at(-1).instructions, /回答详尽度「详尽」/)
  assert.match(requests.at(-1).instructions, /当前会话选择「简洁」/)
  await button('会话可视化偏好').click()
  await files.click()
  await dialog.locator('input[type=checkbox]:enabled:not(:checked)').waitFor()
  await button('关闭设置').click()
  await send(learning, {
    title: '材料后关闭联网',
    prompt: '核实这条最新消息。\n```text\n示例文字\n```\n不要联网。',
    answer: '仅根据示例材料作答。',
    names: ['visualize'],
  })
  await send(learning, {
    title: '收回工具',
    prompt: '不用联网，请帮我权衡方案怎么选。',
    answer: '根据已有资料比较。',
    names: [],
  })
  assert.match(requests.at(-1).recent, /多方案取舍/)
  await send(learning, {
    title: '修订',
    prompt: '把上一张图的标题改成支出分布',
    answer: '复核修订路径。',
    names: ['visualize'],
  })
  if (measure) {
    for (const item of cases) {
      await choose(standard)
      await send(standard, item)
    }
  }
  assert.deepEqual(errors, [])
  console.log(
    'PASS DSH native preset picker, exact user prompts and tool allowlists, first turns and follow-ups, opt-out',
  )
} catch (e) {
  await shot('failure')
  throw e
} finally {
  await browser.close()
  server.close()
}
