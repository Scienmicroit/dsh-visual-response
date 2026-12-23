// Exercise the real npm file list and ESM graph away from the source tree.
// --ignore-scripts avoids re-entering prepack. Nothing is downloaded or published.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { kinds } from '../spec.js'
const home = await mkdtemp(join(tmpdir(), 'vr-package-'))
const { name, version } = JSON.parse(await readFile('package.json'))
const npm = (args, cwd) =>
  execFileSync(
    process.execPath,
    [
      process.env.npm_execpath,
      ...args,
      '--cache',
      join(home, 'cache'),
      '--offline',
      '--ignore-scripts',
      '--no-audit',
      '--no-fund',
    ],
    { cwd, encoding: 'utf8' },
  )
try {
  const [pack] = JSON.parse(npm(['pack', '--json', '--pack-destination', home], process.cwd()))
  await writeFile(join(home, 'package.json'), '{"private":true}')
  npm(['install', '--no-save', join(home, pack.filename)], home)
  const root = join(home, 'node_modules', name)
  const {
    exports: entries,
    version: installed,
    dsh,
  } = JSON.parse(await readFile(join(root, 'package.json')))
  assert.equal(installed, version)
  assert.deepEqual(
    (await readdir(join(root, 'dist'))).sort(),
    [...kinds.map((k) => k + '.js'), 'capabilities.js', 'THIRD-PARTY.txt'].sort(),
  )
  for (const file of [
    'README.md',
    'README.en.md',
    'ACKNOWLEDGEMENTS.md',
    entries['.'],
    entries['./client'],
    entries['./icon'],
    dsh.bundle.patch,
    'mermaid-check.js',
    ...(await readdir('locale')).filter((f) => f.endsWith('.json')).map((f) => 'locale/' + f),
    ...pack.files.filter(({ path }) => path.startsWith('dist/')).map((f) => f.path),
  ]) {
    const actual = await readFile(join(root, file))
    assert(actual.length && actual.equals(await readFile(file)), 'Unexpected artifact ' + file)
  }
  const load = (file) => import(pathToFileURL(join(root, file)))
  assert.equal(typeof (await load(entries['.'])).apply, 'function')
  assert.equal(typeof (await load('dist/capabilities.js')).createCapabilities, 'function')
  const { checkDiagrams } = await load('repair.js')
  assert.deepEqual(await checkDiagrams(['flowchart TD\nA-->B', 'flowchart TD\nA --> B[未闭合']), [1])
  console.log('PASS offline npm install, plugin entry points, runtime assets and worker')
} finally {
  await rm(home, { recursive: true, force: true })
}
