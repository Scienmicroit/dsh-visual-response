import { mkdir, readFile, writeFile, copyFile } from 'node:fs/promises'
import { randomBytes } from 'node:crypto'
import { build } from 'esbuild'
import { validate } from '../spec.js'
import { homepage } from './home.mjs'

const out = '.local/pages'
const { version } = JSON.parse(await readFile('package.json'))
const controls = await build({
  entryPoints: ['site/controls.js'],
  bundle: true,
  minify: true,
  write: false,
  format: 'iife',
})
// Keep the unit circle and sine curve side by side on narrow screens.
const template = (await readFile('engine/frame.html', 'utf8')).replace(
  '</style>',
  `
${await readFile('site/controls.css', 'utf8')}
@media(max-width: 540px) {
  [data-kind=interactive] #root {padding:10px 3px}
  [data-kind=interactive] text {font-size:23px}
  [data-kind=interactive] text[font-weight="650"] {font-size:29px}
}
</style>`,
)
const sine = await readFile('site/sine.txt', 'utf8')
await mkdir(out, { recursive: true })
await build({ entryPoints: ['site/site.js'], bundle: true, format: 'iife', outfile: out + '/site.js' })
for (const file of ['icon.svg', 'LICENSE', 'dist/THIRD-PARTY.txt', 'site/site.css'])
  await copyFile(file, out + '/' + file.split('/').pop())

for (const lang of ['zh', 'en']) {
  const t = (zh, en) => (lang === 'zh' ? zh : en)
  const chat = [
    {
      id: 'trends',
      name: t('数据分析', 'Sales trends'),
      hint: t('按渠道查看每日订单', 'Compare channels'),
      title: t('周末多出的订单来自哪里？', 'What drove the weekend rush?'),
      guide: t(
        '周末日均比工作日多 100 单，其中 80 单来自堂食。点击图例可单独查看一个渠道。',
        'The restaurant averaged 100 more orders per day on the weekend. Dine-in accounted for 80 of them. Select a legend item to toggle a channel.',
      ),
      prompt: t(
        '周一到周日，堂食订单分别为 86、104、90、106、124、196、168 单，外卖为 64、56、106、78、96、108、92 单。画双折线图，比较工作日和周末的日均订单量，看看增量主要来自哪个渠道。',
        'From Monday to Sunday we had 86, 104, 90, 106, 124, 196, 168 dine-in orders and 64, 56, 106, 78, 96, 108, 92 delivery orders. Plot both lines and compare daily averages on weekdays and weekends. Which channel drove the increase?',
      ),
      spec: {
        type: 'chart',
        content: JSON.stringify({
          kind: 'line',
          unit: t('订单数', 'Orders'),
          labels: t(
            ['周一', '周二', '周三', '周四', '周五', '周六', '周日'],
            ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
          ),
          series: [
            { name: t('堂食', 'Dine-in'), data: [86, 104, 90, 106, 124, 196, 168] },
            { name: t('外卖', 'Delivery'), data: [64, 56, 106, 78, 96, 108, 92] },
          ],
        }),
      },
    },
    {
      id: 'commute',
      name: t('方案比较', 'Compare'),
      hint: t('调整通勤偏好', 'Compare commutes'),
      title: t('上班骑车、坐地铁还是打车？', 'Bike, metro or taxi?'),
      guide: t(
        '以下是示例评分。把「省时」的权重调高，看看首选会不会变。',
        'These are sample scores. Give speed more weight and see which option comes out on top.',
      ),
      prompt: t(
        '按省钱、省时、舒适三个维度比较通勤方式，满分 10 分。骑车得分 10、6、8，地铁 8、9、6，打车 3、10、10。初始权重设为 50、30、20，让我拖动滑块看看结果怎么变。',
        'Compare my commute options on affordability, speed and comfort. Scores out of 10 are bike (10, 6, 8), metro (8, 9, 6) and taxi (3, 10, 10). Start with weights of 50, 30 and 20 and let me adjust them with sliders.',
      ),
      spec: {
        type: 'lesson',
        content: JSON.stringify({
          kind: 'decision',
          criteria: t(['省钱', '省时', '舒适'], ['Affordability', 'Speed', 'Comfort']),
          weights: [50, 30, 20],
          options: [
            { name: t('骑车', 'Bike'), scores: [10, 6, 8] },
            { name: t('地铁', 'Metro'), scores: [8, 9, 6] },
            { name: t('打车', 'Taxi'), scores: [3, 10, 10] },
          ],
        }),
      },
    },
    {
      id: 'launch',
      name: t('项目清单', 'Project plan'),
      hint: t('跟进网站上线进度', 'Track a launch'),
      title: t('新版网站上线清单', 'Website launch checklist'),
      guide: t(
        '勾选已完成的任务，查看各阶段和整个项目的进度。',
        'Check off a task to update progress for its phase and the whole project.',
      ),
      prompt: t(
        '周五要上线新版网站。请按上线前、发布当天、上线后三个阶段，各列两项最重要的任务，做成可以逐项勾选、显示进度的清单。',
        'We’re launching a new website on Friday. Give me an interactive checklist with two priorities for each phase, before launch, on launch day and after launch. Show progress as I check off tasks.',
      ),
      spec: {
        type: 'lesson',
        content: JSON.stringify({
          kind: 'plan',
          stages: [
            {
              name: t('上线前', 'Before launch'),
              tasks: t(
                ['检查手机和电脑上的页面布局', '备份当前版本，确认可以回退'],
                [
                  'Check the layout on phones and desktops',
                  'Back up the current site and test the rollback',
                ],
              ),
            },
            {
              name: t('发布当天', 'Launch day'),
              tasks: t(
                ['发布新版并打开正式网址', '走一遍注册和登录流程'],
                ['Publish the site and open the live URL', 'Test sign-up and sign-in'],
              ),
            },
            {
              name: t('上线后', 'After launch'),
              tasks: t(
                ['检查错误日志和页面加载时间', '汇总用户反馈，安排修复顺序'],
                ['Review errors and page load times', 'Collect feedback and prioritize fixes'],
              ),
            },
          ],
        }),
      },
    },
    {
      id: 'budget',
      name: t('日常预算', 'Budget'),
      hint: t('修改收支，查看结余', 'Adjust expenses'),
      title: t('这个月还能存下多少钱？', 'How much can I save this month?'),
      guide: t(
        '试着把房租改为 3,200 元，看看结余和各项支出占比的变化。',
        'Try raising rent to 3,200 CNY. Watch the balance and spending breakdown change.',
      ),
      prompt: t(
        '每月收入 8,000 元，房租 2,800 元，餐饮 1,600 元，交通 400 元，其他开销 600 元。做一张可编辑的月度预算表，算出每项支出占比和剩余金额。',
        'My monthly income is 8,000 CNY. I spend 2,800 on rent, 1,600 on food, 400 on transport and 600 on other expenses. Make an editable budget showing each category’s share of spending and the balance.',
      ),
      spec: {
        type: 'lesson',
        content: JSON.stringify({
          kind: 'budget',
          income: 8000,
          unit: t('元', 'CNY'),
          items: [
            [t('房租', 'Rent'), 2800],
            [t('餐饮', 'Food'), 1600],
            [t('交通', 'Transport'), 400],
            [t('其他', 'Other'), 600],
          ],
        }),
      },
    },
  ]
  const learning = [
    {
      id: 'sine',
      name: t('正弦曲线', 'Sine wave'),
      hint: t('拖动角度，观察投影', 'Adjust the angle'),
      title: t('单位圆与正弦曲线', 'The unit circle and the sine wave'),
      prompt: t(
        '为什么正弦曲线像波浪？把单位圆和正弦曲线画在一起，让我拖动角度，比较两个点的高度。',
        'Why does the sine curve look like a wave? Show the unit circle next to the curve and let me change the angle to compare the heights of the two points.',
      ),
      spec: {
        type: 'interactive',
        content: sine,
        controls: [{ key: 'deg', label: t('角度 θ', 'Angle θ'), min: 0, max: 360, step: 1, value: 57 }],
      },
    },
    {
      id: 'sort',
      name: t('插入排序', 'Insertion sort'),
      hint: t('逐步播放，自定义数组', 'Edit and play'),
      title: t('插入排序如何移动元素？', 'How does insertion sort move elements?'),
      prompt: t(
        '用插入排序将 8、4、3、6 从小到大排列。请逐步演示元素的移动和写回，让我能换一组数再试。',
        'Sort 8, 4, 3, 6 in ascending order using insertion sort. Show each shift and insertion, and let me try a different array.',
      ),
      spec: { type: 'lesson', content: JSON.stringify({ kind: 'insertion' }), numbers: [8, 4, 3, 6] },
    },
    {
      id: 'tree',
      name: t('二叉树遍历', 'Binary tree'),
      hint: t('切换顺序，预测下一步', 'Predict the next node'),
      title: t('同一棵树，四种遍历顺序', 'Four ways to traverse a binary tree'),
      prompt: t(
        '用同一棵二叉树演示前序、中序、后序和层序遍历，让我预测下一个访问的结点。',
        'Show preorder, inorder, postorder and level-order traversal on the same binary tree. Let me predict which node comes next.',
      ),
      spec: {
        type: 'lesson',
        content: JSON.stringify({ kind: 'tree', nodes: ['A', 'B', 'C', 'D', 'E', 'F', 'G'] }),
      },
    },
    {
      id: 'quiz',
      name: t('随堂小测', 'Quick quiz'),
      hint: t('选择答案，查看解析', 'Check your answer'),
      title: t('队列的先进先出规则', 'First in, first out'),
      prompt: t(
        '出一道关于队列先进先出的选择题，等我作答后再展示正确答案和解析。',
        'Give me a multiple-choice question about FIFO queues. Show the answer and explanation after I choose.',
      ),
      spec: {
        type: 'lesson',
        content: JSON.stringify({
          kind: 'quiz',
          question: t(
            '空队列依次入队 A、B、C。出队一次，再入队 D。接下来谁先出队？',
            'Enqueue A, B and C in an empty queue. Dequeue once, then enqueue D. Which item comes out next?',
          ),
          options: ['A', 'B', 'C', 'D'],
          answer: 1,
          why: t(
            'A 已出队，D 排在队尾。现在从队首到队尾依次是 B、C、D。',
            'A has left. D joins the back, leaving B, C and D in that order.',
          ),
        }),
      },
    },
  ]
  const groups = [
    { name: t('可视化对话', 'Visual Chat'), cards: chat },
    { name: t('可视化学习', 'Visual Learning'), cards: learning },
  ]
  for (const card of [...chat, ...learning]) {
    // Use the compiled plugin's frame protocol, with no DSH or model connection.
    const spec = validate({ title: card.title, language: lang, ...card.spec })
    const token = randomBytes(16).toString('hex')
    const code = await readFile(`dist/${spec.type}.js`, 'utf8')
    const fields = {
      LANG: lang,
      CONTENT_LANG: lang,
      TOKEN: token,
      DATA: JSON.stringify({ spec, token, dark: false, standalone: false }).replaceAll('<', '\\u003c'),
      RUNTIME: (code + '\n;' + controls.outputFiles[0].text).replace(/<\/script/gi, '<\\/script'),
    }
    const html = template.replace(/__([A-Z_]+)__/g, (_, key) => {
      if (!Object.hasOwn(fields, key)) throw Error('Unknown frame field ' + key)
      return fields[key]
    })
    await writeFile(`${out}/${card.id}-${lang}.html`, html)
  }
  await writeFile(`${out}/${t('index', 'en')}.html`, homepage(t, groups, version))
}
