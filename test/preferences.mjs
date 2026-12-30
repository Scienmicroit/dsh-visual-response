import assert from 'node:assert/strict'

export async function openPluginSettings(page) {
  await page.getByRole('button', { name: /^(插件|Plugins)$/ }).click()
  await page.locator('[data-plugin-package="dsh-visual-response"] > button').first().click()
  const detail = page.locator('[data-plugin-detail="dsh-visual-response"]')
  const defaults = detail.locator('[data-plugin-config] .vr-defaults')
  await defaults.waitFor()
  assert.equal(await page.locator('.vr-defaults').count(), 1)
  assert.equal(await detail.locator('[data-plugin-config] ~ * [data-plugin-rows]').count(), 1)
  return defaults
}

export function preferenceMenu(page) {
  const preferences = page.locator('.vr-preferences[role=menu]')
  // DSH portals the second level beside its parent, even in single-panel placement.
  const submenu = page.locator('[role=menu][data-submenu-layout]')
  // A secondary value (e.g. the inherited setting) can match a separate choice.
  const rowLabel = (label) =>
    page.locator('.vr-menu-line > span:first-child').and(page.getByText(label, { exact: true }))
  const section = (label) =>
    preferences.locator('[role=menuitem][aria-haspopup=menu]').filter({ has: rowLabel(label) })
  const option = (menu, label) =>
    menu.locator('[role=menuitem]:not([aria-haspopup=menu])').filter({ has: rowLabel(label) })
  async function openPreferences(group) {
    const trigger = page.getByRole('button', { name: '会话可视化偏好', exact: true }).first()
    await trigger.click()
    await preferences.waitFor()
    assert.equal(await trigger.getAttribute('aria-expanded'), 'true')
    if (!group) return preferences
    await section(group).click()
    await submenu.waitFor()
    return submenu
  }
  async function saveOption(menu, label) {
    await option(menu, label).click()
    await preferences.waitFor({ state: 'hidden' })
    await submenu.waitFor({ state: 'hidden' })
  }
  async function checkOption(menu, label, checked = true) {
    const row = option(menu, label)
    await row.waitFor()
    await row
      .locator('.vr-menu-line[data-checked=true]')
      .waitFor({ state: checked ? 'visible' : 'hidden' })
  }
  async function closePreferences() {
    if (await submenu.isVisible()) {
      await page.keyboard.press('Escape')
      await submenu.waitFor({ state: 'hidden' })
      assert(await preferences.isVisible())
    }
    await page.keyboard.press('Escape')
    await preferences.waitFor({ state: 'hidden' })
  }
  return {
    preferences,
    submenu,
    option,
    section,
    openPreferences,
    saveOption,
    checkOption,
    closePreferences,
  }
}
