import test from 'node:test'
import assert from 'node:assert/strict'
import { capabilityRoute } from '../index.js'

test('concurrent requests share a load, only successful handlers are cached', async () => {
  let ms = 0,
    calls = 0,
    warnings = 0
  const route = capabilityRoute(
    (retry) => {
      assert.equal(retry, calls > 0)
      if (++calls === 1) throw Error('temporary')
      if (calls === 2) return Promise.reject(Error('not ready'))
      return (req) => Response.json({ status: req })
    },
    () => warnings++,
    () => ms,
  )
  const results = await Promise.all([route(), route(), route()])
  for (const response of results) {
    assert.equal(response.headers.get('cache-control'), 'no-store')
    assert.deepEqual(await response.json(), { status: 'unknown', unavailable: true })
  }
  ms = 499
  await route()
  assert.equal(calls, 1)
  ms = 750
  await route()
  ms = 2749
  await route()
  assert.equal(calls, 2)
  ms = 3250
  assert.deepEqual(await (await route('hidden')).json(), { status: 'hidden' })
  assert.deepEqual(await (await route('enabled')).json(), { status: 'enabled' })
  assert.equal(warnings, 2)
  assert.equal(calls, 3)
})
test('a failed inspection never evicts a working handler or retries a normal unknown mode', async () => {
  let calls = 0
  const route = capabilityRoute(() => {
    calls++
    return (req) => {
      if (!req) throw Error('request error')
      return Response.json({ status: 'unknown' })
    }
  })
  await assert.rejects(route(), /request error/)
  assert.deepEqual(await (await route('custom')).json(), { status: 'unknown' })
  assert.equal(calls, 1)
})
