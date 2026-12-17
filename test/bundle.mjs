// Test the packed plugin as the sole additional dependency. No user profiles
// are touched, and clicking a mode never submits a message.
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdirSync, mkdtempSync, readFileSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { chromium } from 'playwright'

const { name, version } = JSON.parse(readFileSync('package.json'))
const archive = resolve('outputs', name + '-' + version + '.tgz')
const output = resolve('.local/shots')
mkdirSync(output, { recursive: true })
const home = mkdtempSync(resolve('.local/bundle-test-'))
const root = join(home, '.dsh')
const profile = join(root, 'profiles/web')
const env = {
  ...process.env,
  HOME: home,
  DSH_HOME: root,
  DEEPSEEK_API_KEY: 'sk-' + '0'.repeat(32),
  DEEPSEEK_BASE_URL: 'http://127.0.0.1:1',
}
const [bin, ...prefix] = process.env.DSH_CLI ? [process.execPath, resolve(process.env.DSH_CLI)] : ['dsh']
const options = { env, cwd: home }
const modes = ['可视化对话', '可视化学习']
function changePackage(action) {
  const args = action === 'add' ? [archive, '--offline', '--ignore-scripts'] : [name]
  execFileSync(bin, [...prefix, 'plugin', '--profile', 'web', action, ...args], options)
}
const browser = await chromium.launch({ channel: 'chrome', headless: true })
async function check(stage, enabled) {
  const child = spawn(
    bin,
    [...prefix, 'web', '--host', '127.0.0.1', '--port', '0', '--no-open'],
    options,
  )
  const done = once(child, 'exit')
  let log = ''
  for (const stream of [child.stdout, child.stderr])
    stream.on('data', (chunk) => {
      log += chunk
    })
  const page = await browser.newPage({ reducedMotion: 'reduce', viewport: { width: 1280, height: 930 } })
  page.setDefaultTimeout(7500)
  try {
    for (let i = 0; i < 150 && !log.includes('dsh web: http://') && child.exitCode === null; i++)
      await delay(100)
    const url = log.match(/dsh web: (http:\/\/127\.0\.0\.1:\d+\S*)/)?.[1]
    assert(url, 'DSH web failed to start in isolated profile')
    const manifest = JSON.parse(readFileSync(join(profile, 'package.json')))
    assert.deepEqual(Object.keys(manifest.dependencies || {}), enabled ? [name] : [])
    assert.equal(manifest.dsh.profile.bundles.filter((b) => b === name).length, Number(enabled))
    await page.goto(url)
    await page
      .getByText('继续', { exact: true })
      .first()
      .click({ timeout: 1700 })
      .catch(() => {})
    const picker = page
      .locator('button[aria-haspopup=menu]:enabled')
      .filter({ hasText: /标准模式|可视化对话|可视化学习/ })
      .first()
    await picker.waitFor()
    // Wait for the new workspace to finish loading before opening its mode menu.
    await page.waitForLoadState('networkidle')
    assert.equal((await picker.innerText()).trim(), '标准模式')
    const preferences = page.getByRole('button', { name: '会话可视化偏好', exact: true })
    if (enabled) await preferences.waitFor()
    assert.equal(await preferences.count(), Number(enabled))
    await picker.click()
    const menu = page.getByRole('menu')
    await menu.getByText('标准模式', { exact: true }).waitFor()
    for (const mode of modes) {
      const item = menu.getByText(mode, { exact: true })
      if (enabled) await item.waitFor()
      assert.equal(await item.count(), Number(enabled), mode + ' ' + stage)
    }
    // Wait for the popover to reach its final position before cropping.
    await page.mouse.move(0, 0)
    await menu.evaluate(async (el) => {
      await new Promise(requestAnimationFrame)
      await new Promise(requestAnimationFrame)
      await Promise.all(el.getAnimations().map((a) => a.finished.catch(() => {})))
    })
    await menu.screenshot({ animations: 'disabled', path: join(output, 'bundle-' + stage + '.png') })
    await page.keyboard.press('Escape')
    await menu.waitFor({ state: 'hidden' })
    if (enabled)
      for (const mode of [...modes, '标准模式']) {
        await picker.click()
        await menu.getByText(mode, { exact: true }).click()
        await menu.waitFor({ state: 'hidden' })
        await picker.filter({ hasText: mode }).waitFor()
      }
    console.log('PASS', stage, enabled ? modes.join(' + ') : 'no visual presets', '/ default unchanged')
  } finally {
    await page.close()
    child.kill()
    await done
  }
}
try {
  await check('before', false)
  changePackage('add')
  await check('installed', true)
  changePackage('add')
  await check('reinstalled', true)
  changePackage('remove')
  await check('removed', false)
} finally {
  await browser.close()
}
