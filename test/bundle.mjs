// Test the packed plugin as the sole additional dependency. No user profiles
// are touched, and clicking a mode never submits a message.
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { appendFileSync, mkdirSync, mkdtempSync, readFileSync } from 'node:fs'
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
const custom = [
  [
    '自定义甲',
    'vr-denied',
    [{ id: 'root', name: '@deepseek-ai/dsh-tool-registry-native', config: { allow: [] } }],
  ],
  [
    '自定义乙',
    'vr-full',
    [
      {
        id: 'role',
        name: '@deepseek-ai/dsh-persona',
        config: { prefix: 'Test', complete: true, includeRuntimeContext: false },
      },
    ],
  ],
  [
    '自定义丙',
    'vr-open',
    [{ id: 'root', name: '@deepseek-ai/dsh-tool-registry-native', config: { allow: ['visualize'] } }],
  ],
]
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
      .filter({ hasText: /标准模式|聊天模式|PTC 模式|极简模式|可视化对话|可视化学习|自定义[甲乙丙]/ })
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
      for (const mode of [
        '聊天模式',
        'PTC 模式',
        '极简模式',
        ...modes,
        '自定义甲',
        '自定义丙',
        '自定义乙',
        '标准模式',
      ]) {
        await picker.click()
        await menu.getByText(mode, { exact: true }).click()
        await menu.waitFor({ state: 'hidden' })
        await picker.filter({ hasText: mode }).waitFor()
        if (['聊天模式', '自定义甲', '自定义乙'].includes(mode)) {
          await page.locator('.vr-mode').waitFor({ state: 'detached', timeout: 4500 })
          if (mode !== '聊天模式') continue
          await page.keyboard.press('ControlOrMeta+Alt+Comma')
          const tab = page.getByRole('button', { name: '可视化偏好', exact: true })
          await tab.click({ timeout: 5000 })
          const defaults = page.locator('.vr-defaults')
          await defaults.getByRole('heading', { name: '全局默认' }).waitFor()
          assert.equal(await defaults.getByRole('button').count(), 3)
          const storage = defaults.locator('.vr-storage')
          const title = defaults.getByRole('heading', { name: '本地图卡存储空间', exact: true })
          assert((await title.evaluate((el) => parseFloat(getComputedStyle(el).marginTop))) >= 20)
          assert.equal(await storage.getByRole('status').count(), 0)
          await storage.getByRole('button', { name: '查看用量' }).click()
          const refresh = storage.getByRole('button', { name: '刷新用量' })
          await refresh.waitFor({ timeout: 6000 })
          const usage = storage.getByRole('status')
          assert.deepEqual(await usage.locator('dt').allTextContents(), [
            '已用空间',
            '图卡记录',
            '已压缩',
            '过期临时文件',
            '异常记录',
            '已跳过的文件',
          ])
          assert.match(await usage.locator('dd').first().innerText(), /^\d+(\.\d+)? (B|KiB|MiB|GiB)$/)
          const response = page.waitForResponse(
            (r) =>
              r.url().endsWith('/api/dsh-visual-response/storage') && r.request().method() === 'GET',
          )
          await refresh.click()
          assert((await response).ok())
          await refresh.waitFor()
          assert.equal(await storage.getByRole('button', { name: '查看用量' }).count(), 0)
          await storage.getByRole('button', { name: '压缩并清理' }).click()
          await storage.getByRole('button', { name: '确认压缩并清理' }).waitFor()
          await storage.getByText(/如需降级插件/).waitFor()
          await storage.getByRole('button', { name: '取消' }).click()
          await storage.getByRole('button', { name: '压缩并清理' }).waitFor()
          const visual = defaults.getByRole('button', { name: /^配图偏好/ })
          const detail = defaults.getByRole('button', { name: /^回答详尽度/ })
          async function select(button, target) {
            await button.click()
            const item = menu.getByText(target, { exact: true })
            await item.waitFor()
            if (stage === 'installed' && button === visual)
              await page.screenshot({
                animations: 'disabled',
                path: join(output, 'visual-settings.png'),
              })
            await item.click()
            await menu.waitFor({ state: 'hidden' })
            await button.filter({ hasText: target }).waitFor()
          }
          // Settings stay accessible without a chat trigger. Changing one
          // default must not reset the other one or modify a chat override.
          const target = stage === 'installed' ? '关闭' : '自动'
          const level = stage === 'installed' ? '详尽' : '适中'
          await select(detail, level)
          await select(visual, target)
          await page.getByRole('button', { name: '通用设置', exact: true }).click()
          await defaults.waitFor({ state: 'hidden' })
          assert.equal(await page.getByRole('button', { name: '全局可视化偏好' }).count(), 0)
          await tab.click()
          await visual.filter({ hasText: target }).waitFor()
          await detail.filter({ hasText: level }).waitFor()
          await page.keyboard.press('Escape')
          await tab.waitFor({ state: 'hidden' })
          continue
        }
        await preferences
          .filter({ hasText: stage === 'installed' ? '关闭' : '自动' })
          .click({ timeout: 4500 })
        await menu.waitFor()
        const text = await menu.innerText()
        assert(!text.includes('暂时无法确认'), mode)
        assert.equal(text.includes('自适应讲解'), mode === '可视化学习', text)
        assert.equal(text.includes('本会话工具'), modes.includes(mode), text)
        await page.keyboard.press('Escape')
        await menu.waitFor({ state: 'hidden' })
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
  // Isolated HOME only. Exercise real, differently named presets with the
  // same picker and tool registry as the bundled presets.
  const insert = custom.map(([name, id, plugins]) => ({
    id: 'preset-' + id,
    name: '@deepseek-ai/dsh-agent-preset',
    config: { id, name, plugins },
  }))
  appendFileSync(join(profile, 'cordis.patch.yml'), '\n- ' + JSON.stringify({ insert }) + '\n')
  await check('installed', true)
  changePackage('add')
  await check('reinstalled', true)
  changePackage('remove')
  await check('removed', false)
} finally {
  await browser.close()
}
