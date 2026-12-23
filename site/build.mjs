import { mkdir, readFile, writeFile, copyFile } from 'node:fs/promises'
import { build } from 'esbuild'
import { examples } from './content.mjs'
import { homepage } from './home.mjs'
import { landscape } from './illustration.mjs'

const pageOnly = process.argv.includes('--page-only')
const out = pageOnly ? '.local/site-preview' : '.local/pages'
await mkdir(out, { recursive: true })
await writeFile(out + '/landscape.svg', landscape())
for (const file of ['icon.svg', 'LICENSE', 'site/site.css'])
  await copyFile(file, out + '/' + file.split('/').pop())
await build({ entryPoints: ['site/site.js'], bundle: true, outdir: out })

const cards = pageOnly ? null : await import('./cards.mjs')
let version
if (cards) {
  version = JSON.parse(await readFile('package.json')).version
  await copyFile('dist/THIRD-PARTY.txt', out + '/THIRD-PARTY.txt')
  await build({ entryPoints: ['site/viewer.js'], bundle: true, outdir: out })
}
for (const lang of ['zh', 'en']) {
  const t = (zh, en) => (lang === 'zh' ? zh : en)
  const groups = examples(t)
  await writeFile(out + '/' + t('index', 'en') + '.html', homepage(t, groups, version))
  await cards?.renderCards(out, t, groups)
}
