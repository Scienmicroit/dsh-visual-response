import { readFile, writeFile } from 'node:fs/promises'
import { randomBytes } from 'node:crypto'
import { build } from 'esbuild'
import { validate } from '../spec.js'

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

function cardSpecs(t) {
  return {
    trends: {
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
    commute: {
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
    launch: {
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
    budget: {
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
    sine: {
      type: 'interactive',
      content: sine,
      controls: [{ key: 'deg', label: t('角度 θ', 'Angle θ'), min: 0, max: 360, step: 1, value: 57 }],
    },
    sort: { type: 'lesson', content: JSON.stringify({ kind: 'insertion' }), numbers: [8, 4, 3, 6] },
    tree: {
      type: 'lesson',
      content: JSON.stringify({ kind: 'tree', nodes: ['A', 'B', 'C', 'D', 'E', 'F', 'G'] }),
    },
    quiz: {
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
  }
}

export async function renderCards(out, t, groups) {
  const lang = t('zh', 'en')
  const specs = cardSpecs(t)
  for (const card of groups.flatMap((group) => group.cards)) {
    // Use the compiled plugin's frame protocol, with no DSH or model connection.
    const spec = validate({ title: card.title, language: lang, ...specs[card.id] })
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
}
