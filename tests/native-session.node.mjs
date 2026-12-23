import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import http from 'node:http'
import test from 'node:test'
import { startServiceAdminServer } from '../runtime/server.js'

const url = (server) => 'http://127.0.0.1:' + server.address().port
function close(server) {
  server.closeAllConnections()
  return new Promise((resolve) => server.close(resolve))
}

test('native browser credentials are opt-in, same-origin and scoped to the configured Core', async (t) => {
  const received = []
  const core = http.createServer((request, response) => {
    received.push(request.headers)
    response.writeHead(200, { 'content-type': 'application/json' })
    response.end('{}')
  })
  core.listen(0, '127.0.0.1')
  await once(core, 'listening')
  t.after(() => close(core))
  const token = randomBytes(32).toString('hex')
  const header = 'x-service-lasso-admin-token'
  const headers = {
    'sec-fetch-site': 'same-origin',
    [header]: token,
    cookie: 'unrelated=1',
  }
  const opts = { port: 0, host: '127.0.0.1', runtimeApiBaseUrl: url(core) }
  await assert.rejects(
    startServiceAdminServer({
      ...opts,
      nativeSessions: true,
      runtimeApiBaseUrl: 'http://localhost:1234',
    })
  )
  for (const nativeSessions of [false, true]) {
    const admin = await startServiceAdminServer({ ...opts, nativeSessions })
    t.after(() => close(admin))
    const api = url(admin) + '/api/services'
    const call = async (changes, method = 'GET') => {
      const response = await fetch(api, {
        method,
        headers: { ...headers, ...changes },
        signal: AbortSignal.timeout(5000),
      })
      const text = await response.text()
      assert.ok(!text.includes(token))
      return response.status
    }
    assert.equal(await call({}), 200)
    assert.equal(received.at(-1)[header], nativeSessions ? token : undefined)
    assert.equal(received.at(-1).cookie, undefined)
    if (!nativeSessions) continue
    assert.equal(await call({ origin: url(admin) }, 'POST'), 200)
    assert.equal(received.at(-1)[header], token)
    const count = received.length
    for (const change of [
      { origin: url(core) },
      { 'sec-fetch-site': 'cross-site' },
      { authorization: 'Bearer unrelated' },
      { 'x-service-lasso-user': 'other' },
      { [header]: 'invalid' },
      { [header]: token + ', ' + token },
    ]) {
      assert.equal(await call(change), 403)
    }
    assert.equal(await call({}, 'POST'), 403)
    assert.equal(received.length, count)
  }
})
