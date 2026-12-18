import { build } from 'esbuild'
import { readFile, readdir, writeFile, mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { kinds } from '../spec.js'
await mkdir('dist', { recursive: true })
const options = {
  bundle: true,
  write: false,
  metafile: true,
  format: 'iife',
  minify: true,
  charset: 'utf8',
  target: 'es2022',
  legalComments: 'inline',
  platform: 'browser',
}
// Collect dependencies that contributed bytes, including nested versions bundled by Mermaid.
const packages = new Set()
async function bundle(config) {
  const result = await build({ ...options, ...config })
  for (const output of Object.values(result.metafile.outputs)) {
    for (const [file, input] of Object.entries(output.inputs)) {
      const root = file.match(/^.*node_modules\/(?:@[^/]+\/)?[^/]+/)?.[0]
      if (root && input.bytesInOutput > 0) packages.add(root)
    }
  }
  return result.outputFiles[0].text
}
for (const type of kinds) {
  let code = await bundle({
    entryPoints: ['engine/frame.js'],
    loader: { '.css': 'text' },
    alias: { renderer: resolve('engine', type + '.js') },
    external: ['node:*', 'fs', 'path', 'crypto', 'module'],
  })
  if (type === 'diagram') {
    // One copy for both isolated syntax checks and the browser frame.
    const lib = await bundle({
      stdin: {
        contents: 'import mermaid from "mermaid";globalThis.mermaid=mermaid',
        resolveDir: process.cwd(),
      },
    })
    code = lib + '\n;if(typeof document!=="undefined"){' + code + '}'
  }
  if (type === 'formula') {
    let css = await readFile('node_modules/katex/dist/katex.min.css', 'utf8')
    const files = [...css.matchAll(/url\((fonts\/[^)]+\.woff2)\)/g)]
    for (const [, font] of files)
      css = css.replace(
        'url(' + font + ')',
        'url(data:font/woff2;base64,' +
          (await readFile('node_modules/katex/dist/' + font)).toString('base64') +
          ')',
      )
    css = css.replace(/,url\(fonts\/[^)]+\) format\([^)]+\)/g, '')
    code =
      'document.head.appendChild(document.createElement("style")).textContent=' +
      JSON.stringify(css) +
      ';' +
      code
  }
  await writeFile('dist/' + type + '.js', code)
}
// The host exposes preset declarations as YAML. Keep the reader on the server.
await writeFile(
  'dist/capabilities.js',
  await bundle({
    entryPoints: ['capabilities.js'],
    format: 'esm',
    // Select yaml's ESM export so this module also loads without CommonJS require.
    platform: 'neutral',
  }),
)
const client = await bundle({
  entryPoints: ['ui/client.jsx'],
  external: ['react', '@deepseek-ai/dsh-client-ui-primitives/client'],
  loader: { '.html': 'text', '.css': 'text' },
  globalName: 'VR',
  jsx: 'transform',
  banner: { js: 'window.__ModuleLoader__.load({id:"dsh-visual-response",factory(require){' },
  footer: { js: 'return VR.plugin}})' },
})
await writeFile('client.js', client)
const notices = []
for (const root of [...packages].sort()) {
  const { name, version } = JSON.parse(await readFile(resolve(root, 'package.json'), 'utf8'))
  const files = (await readdir(root))
    .filter((file) => /^(licen[cs]e|notice|copying)(\.(md|txt))?$/i.test(file))
    .sort()
  if (!files.length) throw new Error('Missing third-party notice for ' + name)
  if (name === 'echarts') files.push('licenses/LICENSE-d3')
  if (name === 'elkjs')
    notices.push(
      `elkjs ${version} source (Eclipse Public License 2.0) – https://github.com/kieler/elkjs`,
    )
  for (const file of files) {
    const content = await readFile(resolve(root, file), 'utf8')
    notices.push(`${name} ${version} ${file}\n${content}`)
  }
}
notices.push(
  'Natural Earth · 1:110m land · public domain. Simplified to 4 decimal places.\nhttps://www.naturalearthdata.com/about/terms-of-use/\nhttps://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_110m_land.geojson\nSource blob 04811d72fff2701ec67587e30ad8942675b511e3',
)
await writeFile('dist/THIRD-PARTY.txt', notices.join('\n\n'))
