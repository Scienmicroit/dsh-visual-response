import test from 'node:test'
import assert from 'node:assert/strict'
import { geography, projection, placeBadges } from '../geography.js'
import { inlineSpec } from '../ui/inline.js'
import { sceneFor, sceneText } from '../scenes.js'
test('map validates coordinates, fits the date line and avoids stacked number labels', () => {
  const points = [
    { lon: -179, lat: -4, name: 'west' },
    { lon: 179, lat: 5, name: 'east' },
  ]
  const { project } = projection(points, 480, 260)
  assert(Math.abs(project(points[0])[0] - project(points[1])[0]) < 60)
  const positions = placeBadges(
    Array.from({ length: 24 }, () => [40, 40]),
    270,
    224,
  )
  for (const [i, [x, y]] of positions.entries()) {
    assert(x >= 14 && y >= 14 && x <= 256 && y <= 210)
    assert(positions.slice(0, i).every(([u, v]) => Math.hypot(x - u, y - v) >= 23))
  }
  assert.equal(geography({ kind: 'map', points: [...points, { lon: 778, lat: 91 }] }).issues.length, 1)
  assert.throws(() => geography({ kind: 'map', points: [{ lon: 12, lat: 91, name: 'invalid' }] }))
  for (const q of ['旅行路线', '项目排期', '日程表']) {
    const hint = sceneText(sceneFor(q))
    const content = JSON.parse(hint.match(/content 如 (\{[^\n]*?\})。/)[1])
    inlineSpec({ title: q, type: 'board', content })
  }
})
test('joint quiz reuses strict single-question checks and respects opt-out', () => {
  const q = { question: '答案', options: ['a', 'b'], answer: 1, why: 'because' }
  const quiz = (questions) =>
    inlineSpec({ type: 'lesson', content: { kind: 'quizSet', questions }, title: 't' })
  quiz([q, q])
  for (const set of [
    [q],
    [q, { ...q, answer: 3 }],
    Array(13).fill(q),
    [q, { kind: 'quizSet', questions: [q, q] }],
  ])
    assert.throws(() => quiz(set))
  assert.match(sceneText(sceneFor('出三道选择题，统一交卷')), /quizSet/)
  assert.doesNotMatch(sceneText(sceneFor('这道选择题怎么做？', undefined, true), true, true), /quizSet/)
})
test('cross-continent route takes the shorter longitudinal path across the chosen seam', async () => {
  const { routeLegs } = await import('../geography.js')
  const points = [-74, 2, 116, 139, -122].map((lon) => ({ lon, lat: 30 }))
  const { project, scale } = projection(points, 752, 370)
  for (const [i, delta] of [76, 114, 23, 99].entries()) {
    const legs = routeLegs(project(points[i]), project(points[i + 1]), scale)
    for (const [x1, , x2] of legs) assert.equal(Math.round((x2 - x1) / scale), delta)
    assert.equal(legs.length, i === 1 ? 2 : 1)
  }
})
