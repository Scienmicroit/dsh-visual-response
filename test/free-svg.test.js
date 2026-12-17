import test from 'node:test'
import assert from 'node:assert/strict'
import { svgViewBox, validate } from '../spec.js'
import { sceneText, sceneFor } from '../scenes.js'
const draw = (content) => validate({ type: 'svg', title: '光路', content })
test('SVG accepts explicit pixel sizes or a real viewBox, preserving negative origins', () => {
  for (const attrs of ['width="72px" height="50"', "height='50' width='72'"])
    assert.deepEqual(svgViewBox(draw('<svg ' + attrs + '><path/></svg>').content), [0, 0, 72, 50])
  assert.deepEqual(
    svgViewBox("<svg aria-label='a>b' viewBox='-1 -2 80 40'><rect/></svg>"),
    [-1, -2, 80, 40],
  )
  for (const bad of [
    'data-viewBox="0 0 60 40"',
    'width="10%" height="30"',
    'width="60" height="10" viewBox="0 0 0 0"',
    'title=\'fake viewBox="0 0 50 50"\'',
  ])
    assert.throws(() => draw('<svg ' + bad + '><rect/></svg>'))
  const s = '<svg width="30" height="80"><rect fill="url(#paint)"/></svg>'
  draw(s)
  assert.throws(() => draw(s + s))
  assert.throws(() => draw(s.replace('#paint', 'https://example.org/a.svg#paint')))
  assert.match(sceneText(sceneFor('用 SVG 画光路图')), /data-arrow/)
})
