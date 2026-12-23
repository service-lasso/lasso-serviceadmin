// Transport proof with real Chromium, packaged proxy implementation and native
// gateway. The complete catalog Admin rendering journey belongs to Core #2289.
import { chromium } from '@playwright/test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { isAbsolute, join } from 'node:path'
import { createInterface } from 'node:readline'
import { startServiceAdminServer } from '../runtime/server.js'

const bin = process.argv[2]
assert.ok(bin && isAbsolute(bin) && process.platform === 'linux')
const root = await mkdtemp(join(tmpdir(), 'admin-native-'))
const services = join(root, 'services')
const work = join(root, 'work')
const distDir = join(root, 'dist')
const admin = randomBytes(32).toString('hex')
const observer = randomBytes(32).toString('hex')
let browser
let previous
let clean = true
try {
  await mkdir(join(services, 'demo'), { recursive: true })
  await mkdir(work, { mode: 0o700 })
  await mkdir(distDir)
  await writeFile(
    join(distDir, 'index.html'),
    '<!doctype html><title>Native session transport</title>'
  )
  await writeFile(
    join(services, 'demo/service.json'),
    JSON.stringify({
      id: 'demo',
      name: 'Demo',
      executable: join(bin, 'examples/log-emitter'),
      args: [],
    })
  )
  browser = await chromium.launch()
  for (let launch = 0; launch < 2; launch++) {
    const gateway = spawn(
      join(bin, 'lasso-gateway'),
      [
        work,
        services,
        join(bin, 'lasso-process-custodian'),
        join(bin, 'lasso-api'),
      ],
      {
        env: {
          PATH: '',
          SERVICE_LASSO_API_TOKEN: admin,
          LASSO_OBSERVER_TOKEN: observer,
        },
        stdio: ['pipe', 'pipe', 'ignore'],
      }
    )
    clean = false
    const exited = new Promise((resolve) => {
      gateway.once('error', () => resolve(false))
      gateway.once('exit', (code) => resolve(code === 0))
    })
    gateway.stdin.on('error', () => {})
    let server
    try {
      const lines = createInterface({ input: gateway.stdout })
      const [line] = await Promise.race([
        once(lines, 'line', { signal: AbortSignal.timeout(15000) }),
        exited.then(() => {
          throw new Error('Native launch refused')
        }),
      ])
      const { api, event } = JSON.parse(line)
      assert.equal(event, 'ready')
      server = await startServiceAdminServer({
        port: 0,
        host: '127.0.0.1',
        nativeSessions: true,
        runtimeApiBaseUrl: api,
        distDir,
      })
      const page = await browser.newPage()
      await page.goto('http://127.0.0.1:' + server.address().port)
      const call = async (path, method, status, token, body) => {
        const result = await page.evaluate(
          async ({ path, method, token, body }) => {
            const response = await fetch(path, {
              method,
              headers: {
                'content-type': 'application/json',
                ...(token ? { 'x-service-lasso-admin-token': token } : {}),
              },
              body: body && JSON.stringify(body),
              signal: AbortSignal.timeout(5000),
            })
            return { status: response.status, data: await response.json() }
          },
          { path, method, token, body }
        )
        assert.equal(result.status, status, path)
        return result.data
      }
      await call('/api/services', 'GET', 401, previous)
      const login = async (token) => {
        const response = await call(
          '/api/runtime/auth/local',
          'POST',
          200,
          null,
          { method: 'token', token }
        )
        assert.ok(response.session.token && response.session.token !== token)
        return response.session.token
      }
      const session = await login(observer)
      assert.ok(
        JSON.stringify(
          await call('/api/services', 'GET', 200, session)
        ).includes('demo')
      )
      await call('/api/services/demo/start', 'POST', 403, session)
      await call('/api/runtime/auth/logout', 'POST', 200, session)
      await call('/api/services', 'GET', 401, session)
      previous = await login(admin)
      await call('/api/services', 'GET', 200, previous)
      await page.close()
    } finally {
      server?.closeAllConnections()
      if (server) await new Promise((resolve) => server.close(resolve))
      gateway.stdin.end()
      const timer = setTimeout(() => gateway.kill('SIGKILL'), 10000)
      try {
        clean = await exited
      } finally {
        clearTimeout(timer)
      }
      assert.ok(clean, 'Native gateway failed to exit')
    }
  }
} finally {
  await browser?.close()
  if (clean) await rm(root, { recursive: true, force: true })
}
process.stdout.write(
  JSON.stringify({
    ok: true,
    launches: 2,
    logout: true,
    observerDenied: true,
    restartRevoked: true,
  }) + '\n'
)
