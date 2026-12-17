import assert from 'node:assert/strict'

export async function wrapping({ page, frame, stream, naturalHeight, card }) {
  async function show(title, content) {
    await stream(
      JSON.stringify({ title, type: typeof content === 'string' ? 'diagram' : 'lesson', content }),
      false,
    )
    await card.getByText(title, { exact: true }).waitFor()
    await page.locator('.vr-loading').waitFor({ state: 'hidden' })
    await frame.locator('main > *').first().waitFor()
    await naturalHeight()
  }

  const first = '连接已关闭，旧 SYN 仍在网络中'
  await show(
    '旧 SYN 迟到',
    [
      'sequenceDiagram',
      'participant C as 客户端',
      'participant S as 服务器',
      'Note over C,S: ' + first,
      'C->>S: 迟到的旧 SYN<br/>seq=x',
      'Note over S: 两次握手下<br/>服务端误以为连接已建立',
      'S->>C: SYN+ACK',
      'C->>S: RST',
      'Note over S: 释放半连接<br/>没有进入 ESTABLISHED',
    ].join('\n'),
  )
  const notes = frame.locator('[data-et="note"]')
  assert.deepEqual(
    await notes.evaluateAll((groups) =>
      groups.map((g) => [...g.querySelectorAll('text.noteText')].map((t) => t.textContent)),
    ),
    [[first], ['两次握手下', '服务端误以为连接已建立'], ['释放半连接', '没有进入 ESTABLISHED']],
  )
  const colors = await frame
    .locator('.messageText')
    .evaluateAll((nodes) => nodes.map((el) => getComputedStyle(el).fill))
  assert.equal(colors.length, 4)
  assert.equal(colors[0], colors[1])
  assert.notEqual(colors[1], colors[2])
  const viewport = page.viewportSize()
  for (const width of [viewport.width, 390]) {
    await page.setViewportSize({ ...viewport, width })
    await naturalHeight()
    assert(
      await notes.evaluateAll((groups) =>
        groups.every((g) => {
          const box = g.querySelector('rect.note').getBoundingClientRect()
          const rows = [...g.querySelectorAll('text.noteText')].map((t) => t.getBoundingClientRect())
          return rows.every(
            (r, i) =>
              r.x > box.x &&
              r.right < box.right &&
              r.y > box.y &&
              r.bottom < box.bottom &&
              (!i || r.y > rows[i - 1].bottom),
          )
        }),
      ),
    )
  }
  await page.setViewportSize(viewport)
  await show('分支说明', { kind: 'ns', blocks: [{ if: '检查状态\n允许连接？', then: ['保留\n记录'] }] })
  assert.equal(await frame.locator('.condition > div').first().innerText(), '检查状态\n允许连接？')
  assert.equal(await frame.locator('.stmt').first().innerText(), '保留\n记录')
  await show('服务分层', {
    kind: 'uml',
    classes: [{ name: '服务\n接口' }, { name: '客户端' }],
    relations: [['客户端', '服务\n接口', 'association', '发送\n请求']],
  })
  const lines = await frame.locator('svg text').allTextContents()
  for (const label of ['服务', '接口', '发送', '请求']) assert(lines.includes(label), label)
  console.log('PASS explicit line breaks in sequence, message, N-S and UML labels')
}
