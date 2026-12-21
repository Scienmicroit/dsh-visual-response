import assert from 'node:assert/strict'

const symbols = {
  kind: 'ns',
  notation: 'textbook',
  blocks: [
    { if: '采样器待机', then: [{ call: '唤醒' }] },
    { until: '采样完成', body: ['读取湿度', '保存样本'] },
    {
      switch: '湿度等级',
      cases: [
        ['低', ['开启喷雾']],
        ['中', ['保持现状']],
        ['高', ['启动通风']],
      ],
    },
  ],
}

const playback = {
  kind: 'trace',
  diagram: {
    kind: 'ns',
    notation: 'textbook',
    blocks: ['level = 1', { if: 'level ≥ 3', then: [{ call: '保持亮度' }], else: ['level = 3'] }],
  },
  lines: ['level = 1', 'if level >= 3', '    hold()', 'else level = 3'],
  names: ['level'],
  steps: [
    { note: '读取灯具当前亮度', line: 1, block: 1, values: [1] },
    { note: '当前亮度未达到下限，条件为假', line: 2, block: 2, values: [1] },
    { note: '亮度调至最低允许值', line: 4, block: 4, values: [3] },
  ],
}

export async function textbook({ page, card, frame, stream, naturalHeight, button }) {
  const show = async (title, content) => {
    await stream(JSON.stringify({ type: 'lesson', title, content }), false)
    await page.getByText(title, { exact: true }).first().waitFor()
    await page.locator('.vr-loading').waitFor({ state: 'hidden' })
    assert.equal(await page.locator('.vr-alert,.vr-invalid').count(), 0)
    await frame.locator('.ns.textbook').waitFor()
    await naturalHeight()
  }
  const checkSymbols = async () => {
    const ns = frame.locator('.ns')
    assert.deepEqual(await ns.locator('.sides span').allTextContents(), ['F', 'T'])
    assert.deepEqual(await ns.locator('.halves .stmt').allTextContents(), ['', '唤醒'])
    assert(await ns.locator('.skip svg[data-glyph="down"]').isVisible())
    assert.equal(await ns.locator('.skip').getAttribute('aria-label'), '空操作，继续下一步')
    assert.equal(await ns.locator('.skip[data-block]').count(), 0)
    const call = ns.locator('.call[data-block="2"] span')
    assert.equal(await call.evaluate((e) => getComputedStyle(e).borderRadius), '50%')
    const until = ns.locator('.repeat > .loop.right')
    assert.match(await ns.locator('.repeat > .loop.right + .test').textContent(), /采样完成/)
    assert(
      await until.evaluate((e) => {
        const loop = e.getBoundingClientRect()
        const body = e.firstElementChild.getBoundingClientRect()
        return Math.abs(body.left - loop.left) < 1 && loop.right - body.right > 8
      }),
    )
    assert.equal(await ns.locator('.select svg path').count(), 1)
    assert.deepEqual(await ns.locator('.case-title').allTextContents(), ['低', '中', '高'])
    assert(await frame.locator('#timeline').isHidden())
  }
  const seek = frame.locator('#seek')
  const checkStep = async (i) => {
    const { block, line, values, note } = playback.steps[i]
    await frame.locator(`.ns [data-block="${block}"][aria-current=step]`).waitFor()
    await frame.locator(`.program [data-line="${line}"][aria-current=step]`).waitFor()
    assert.equal(await seek.inputValue(), String(i))
    assert.equal(await frame.locator('.ns [aria-current=step]').count(), 1)
    assert.equal(await frame.locator('.program [aria-current=step]').count(), 1)
    const variables = await frame.locator('.variables').innerText()
    assert(variables.includes(playback.names[0]) && variables.includes(String(values[0])))
    assert((await frame.locator('#root').innerText()).includes(note))
    await naturalHeight()
  }

  const viewport = page.viewportSize()
  try {
    await show('温室采样与通风', symbols)
    await checkSymbols()
    await page.mouse.move(1, 1)
    await card.screenshot({ path: '.local/shots/textbook-symbols.png' })
    await page.setViewportSize({ width: 380, height: 680 })
    await naturalHeight()
    await checkSymbols()
    await page.setViewportSize(viewport)

    await show('灯具亮度下限', playback)
    // The false branch is on the left, but block numbers follow semantic order.
    assert.deepEqual(
      await frame
        .locator('.halves [data-block]')
        .evaluateAll((nodes) => nodes.map((n) => n.dataset.block)),
      ['4', '3'],
    )
    await checkStep(0)
    await frame.getByLabel('下一步', { exact: true }).click()
    await checkStep(1)
    await frame.getByRole('button', { name: '预测下一步', exact: true }).click()
    const answers = frame.locator('.practice .answers button')
    await answers.first().waitFor()
    assert((await answers.count()) > 1)
    await answers.first().click()
    await frame.locator('.practice .grade').waitFor()
    await checkStep(1)
    await frame.getByRole('button', { name: '查看下一步', exact: true }).click()
    await checkStep(2)
    assert.equal(await frame.locator('.practice').count(), 0)
    await frame.getByLabel('上一步', { exact: true }).click()
    await checkStep(1)
    await seek.press('Home')
    await checkStep(0)
    await seek.press('End')
    await checkStep(2)
    await page.mouse.move(1, 1)
    await card.screenshot({ path: '.local/shots/textbook-linked.png' })
    await page.setViewportSize({ width: 380, height: 680 })
    await checkStep(2)
    await button('重置').click()
    await checkStep(0)
  } finally {
    await page.setViewportSize(viewport)
  }
  console.log('PASS textbook symbols, mirrored branches, linked code and variables, prediction and seek')
}
