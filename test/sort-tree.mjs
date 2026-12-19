import assert from 'node:assert/strict'

export async function sortTrees({ page, frame, records, show }) {
  for (const kind of ['merge', 'quick']) {
    const numbers = [8, 3, 6, 1, 5]
    const id =
      records.push({
        type: 'lesson',
        title: '递归树 ' + kind,
        static: true,
        numbers,
        content: JSON.stringify({ kind, view: 'tree' }),
      }) - 1
    await show(id)
    const chart = frame.locator('.sort-tree')
    await chart.waitFor()
    if (kind === 'merge')
      assert.deepEqual(
        await chart
          .locator(':scope > .sort-branch > .sort-children > .sort-branch > .sort-label b')
          .allTextContents(),
        ['8, 3, 6', '1, 5'],
      )
    else
      assert.equal(
        await chart
          .locator('.sort-pivot')
          .first()
          .innerText()
          .then((s) => s.includes('枢轴')),
        true,
      )
    const size = page.viewportSize()
    for (const width of [850, 360]) {
      await page.setViewportSize({ width, height: 720 })
      await chart.evaluate(
        () =>
          new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
      )
      assert(await chart.evaluate((n) => n.scrollWidth <= n.clientWidth + 1))
      const layout = await chart
        .locator('.sort-children')
        .first()
        .evaluate((n) => getComputedStyle(n).flexDirection)
      assert.equal(layout, width > 500 ? 'row' : 'column')
      await chart.screenshot({ path: '.local/shots/sort-tree-' + kind + '-' + width + '.png' })
    }
    await page.setViewportSize(size)
  }
  console.log('PASS merge and quick recursion trees in wide and narrow cards')
}
