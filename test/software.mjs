import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'

export const softwareExamples = [
  [
    'uml',
    'UML 类图 · 订单与订单项',
    {
      kind: 'uml',
      classes: [
        {
          name: '订单',
          fields: ['- 订单号: String', '- 创建时间: Date'],
          methods: ['+ 计算总额(): Money'],
        },
        { name: '订单项', fields: ['- 数量: int', '- 单价: Money'], methods: ['+ 小计(): Money'] },
        { name: '商品', fields: ['- 编号: String', '- 名称: String'], methods: ['+ 获取价格(): Money'] },
      ],
      relations: [
        ['订单', '订单项', 'composition', '包含', '1', '1..*'],
        ['订单项', '商品', 'association', '对应', '0..*', '1'],
      ],
    },
  ],
  [
    'usecase',
    'UML 用例图 · 图书借阅',
    {
      kind: 'usecase',
      system: '图书借阅系统',
      actors: ['读者', '图书管理员'],
      cases: ['查询馆藏', '借阅图书', '校验借阅资格', '归还图书', '处理逾期'],
      relations: [
        ['读者', '查询馆藏'],
        ['读者', '借阅图书'],
        ['图书管理员', '归还图书'],
        ['借阅图书', '校验借阅资格', 'include'],
        ['处理逾期', '归还图书', 'extend'],
      ],
    },
  ],
  [
    'er',
    'E-R 图 · 院系与学生的联系',
    {
      kind: 'er',
      notation: 'chen',
      entities: [
        { name: '院系', fields: ['PK 系号', '系名'] },
        { name: '学生', fields: ['PK 学号', '姓名', '年级'] },
      ],
      relations: [['院系', '学生', '招收', '1', 'N']],
    },
  ],
  [
    'chen',
    'E-R 图 · 选修联系的属性',
    {
      kind: 'er',
      notation: 'chen',
      entities: [
        { name: '学生', fields: ['PK 学号', '姓名'] },
        { name: '课程', fields: ['PK 课程号', '课程名'] },
      ],
      relations: [['学生', '课程', '选修', 'M', 'N', ['成绩']]],
    },
  ],
  [
    'table',
    '关系模型 · 选课记录里的复合主键',
    {
      kind: 'er',
      notation: 'table',
      entities: [
        { name: '学生', fields: ['PK 学号', '姓名'] },
        { name: '选课', fields: ['PK/FK 学号', 'PK/FK 课程号', '成绩'] },
        { name: '课程', fields: ['PK 课程号', '学分'] },
      ],
      relations: [
        ['学生', '选课', '选修', '1', '0..*'],
        ['选课', '课程', '属于', '0..*', '1'],
      ],
    },
  ],
  [
    'dfd',
    '数据流图 · 选课申请的处理',
    {
      kind: 'dfd',
      external: ['学生'],
      processes: ['1.0 核对资格', '2.0 登记选课'],
      stores: ['D1 学籍档案', 'D2 选课记录'],
      flows: [
        ['学生', '1.0 核对资格', '选课申请'],
        ['D1 学籍档案', '1.0 核对资格', '学籍信息'],
        ['1.0 核对资格', '学生', '驳回原因'],
        ['1.0 核对资格', '2.0 登记选课', '有效申请'],
        ['2.0 登记选课', 'D2 选课记录', '选课明细'],
        ['2.0 登记选课', '学生', '选课结果'],
      ],
    },
  ],
  [
    'ns',
    'N-S 盒图 · 统计不同等级的人数',
    {
      kind: 'ns',
      blocks: [
        '各等级计数清零',
        {
          for: '依次读取每位学生的成绩 x',
          body: [
            {
              if: '0 ≤ x ≤ 100',
              then: [
                {
                  switch: '成绩区间',
                  cases: [
                    ['x ≥ 90', ['优秀数 +1']],
                    ['60 ≤ x < 90', ['合格数 +1']],
                    ['x < 60', ['未通过数 +1']],
                  ],
                },
              ],
              else: ['记录无效成绩'],
            },
          ],
        },
        '输出各等级人数和无效记录',
      ],
    },
  ],
]
export async function software({ page, frame, card, stream, button, naturalHeight }) {
  const display = async ([kind, title, content]) => {
    await stream(JSON.stringify({ type: 'lesson', title, content }), false)
    await page.getByText(title, { exact: true }).waitFor()
    await page.locator('.vr-loading').waitFor({ state: 'hidden' })
    await frame
      .locator(kind === 'ns' ? '.ns .case' : '.software svg')
      .first()
      .waitFor()
    await naturalHeight()
    if (kind === 'ns') {
      assert.equal(await frame.locator('.case').count(), 3)
      assert(
        await frame.locator('.halves').evaluate((halves) => {
          const [left, right] = halves.children
          const cases = left.querySelectorAll('.case')
          return [...cases].every(
            (c) =>
              c.getBoundingClientRect().right <= right.getBoundingClientRect().left + 1 &&
              c.scrollWidth <= c.clientWidth + 1,
          )
        }),
      )
    } else {
      const svg = frame.locator('.software svg')
      assert.equal(await svg.getAttribute('data-diagram'), content.kind)
      const errors = await svg.evaluate((el) => {
        const view = el.getBoundingClientRect()
        const labels = [...el.querySelectorAll('text')].map((t) => ({
          t: t.textContent,
          r: t.getBoundingClientRect(),
        }))
        const errors = []
        for (const { r, t } of labels) {
          if (
            !r.width ||
            r.left < view.left - 1 ||
            r.right > view.right + 1 ||
            r.top < view.top - 1 ||
            r.bottom > view.bottom + 1
          )
            errors.push(t + ' outside')
          for (const b of labels)
            if (
              r !== b.r &&
              Math.min(r.right, b.r.right) - Math.max(r.left, b.r.left) > 1 &&
              Math.min(r.bottom, b.r.bottom) - Math.max(r.top, b.r.top) > 1
            )
              errors.push([t, b.t])
        }
        return errors
      })
      assert.deepEqual(errors, [], kind + ' ' + JSON.stringify(errors))
    }
    assert.equal(await frame.locator('#error').innerText(), '')
  }
  for (const sample of softwareExamples) {
    const [kind] = sample
    console.log('Check', kind)
    await display(sample)
    await page.mouse.move(2, 2)
    const path = '.local/shots/soft-' + kind
    await card.screenshot({ path: path + '.png' })
    for (const format of ['PNG', 'HTML']) {
      const downloading = page.waitForEvent('download')
      await button(format).click()
      await (await downloading).saveAs(path + (format === 'PNG' ? '-export.png' : '.html'))
    }
    if (kind === 'dfd' || kind === 'chen') {
      await button('追问').click()
      assert.match(
        await page.getByLabel('追问内容').inputValue(),
        kind === 'dfd' ? /学生 → 1.0 核对资格（选课申请）/ : /学生（M）— 选修〔成绩〕 — 课程（N）/,
      )
      await button('关闭').click()
    }
    const offline = await page.context().browser().newPage()
    try {
      await offline.context().setOffline(true)
      await offline.goto(pathToFileURL(path + '.html').href)
      const f = offline.frameLocator('iframe')
      await f.locator(kind === 'ns' ? '.ns' : '.software svg').waitFor({ timeout: 4000 })
      assert.equal(await f.locator('#error').innerText(), '')
    } finally {
      await offline.close()
    }
  }
  const viewport = page.viewportSize()
  const original = await page.evaluate(() => {
    const s = document.body.style.cssText
    document.body.style = 'background:#14171b;color:white;padding:4px'
    return s
  })
  await page.setViewportSize({ width: 380, height: 670 })
  for (const sample of softwareExamples) {
    await display(sample)
    assert.equal(await card.getAttribute('data-dark'), 'true')
    await card.screenshot({ path: '.local/shots/soft-narrow-' + sample[0] + '.png' })
  }
  await page.setViewportSize(viewport)
  await page.evaluate((s) => (document.body.style.cssText = s), original)
  console.log('PASS software desktop, narrow, dark, text bounds, PNG and offline HTML')
}
