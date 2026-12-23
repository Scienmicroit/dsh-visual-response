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
  const cards = [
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
  for (const card of cards) {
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
  await writeFile(`${out}/${t('index', 'en')}.html`, homepage(t, cards, version))
}
