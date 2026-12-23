import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  writeLocalOperatorSession,
  readLocalOperatorSession,
  signOutLocalOperator,
  writeLocalRootBreakGlass,
  readLocalRootBreakGlass,
  LOCAL_ADMIN_TOKEN_HEADER,
} from './local-operator-session'

afterEach(() => {
  sessionStorage.clear()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  vi.resetModules()
})
describe('local Inbox session', () => {
  it.each([true, false])(
    'confines the credential to same-origin requests (%s)',
    async (local) => {
      vi.stubEnv(
        'VITE_SERVICE_LASSO_API_BASE_URL',
        local ? location.origin : 'https://other.invalid'
      )
      vi.stubEnv('VITE_SERVICE_LASSO_ENABLE_STUB_DATA', 'false')
      const fetchMock = vi.fn(
        async (_url: RequestInfo | URL, _options?: RequestInit) =>
          new Response('', { status: 404 })
      )
      vi.stubGlobal('fetch', fetchMock)
      writeLocalOperatorSession('generated-session')
      const { fetchInbox, fetchInboxCounts, markInboxRead } =
        await import('./client')
      await fetchInbox()
      await fetchInboxCounts()
      await markInboxRead('test')
      expect(fetchMock).toHaveBeenCalledTimes(3)
      for (const [, init] of fetchMock.mock.calls) {
        expect(new Headers(init?.headers).get(LOCAL_ADMIN_TOKEN_HEADER)).toBe(
          local ? 'generated-session' : null
        )
        if (local)
          expect(init).toMatchObject({ redirect: 'error', mode: 'same-origin' })
      }
    }
  )
  it.each([200, 401, 503, 0])(
    'clears the tab before logout completes (%s)',
    async (status) => {
      writeLocalOperatorSession('generated-session')
      writeLocalRootBreakGlass()
      const fetchMock = vi.fn(async () => {
        if (!status) throw new Error('offline')
        return new Response('', { status })
      })
      vi.stubGlobal('fetch', fetchMock)
      const result = signOutLocalOperator()
      expect(readLocalOperatorSession()).toBeNull()
      expect(readLocalRootBreakGlass()).toBe(false)
      expect(await result).toBe(status === 200 || status === 401)
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/runtime/auth/logout',
        expect.objectContaining({
          method: 'POST',
          mode: 'same-origin',
          redirect: 'error',
          headers: { [LOCAL_ADMIN_TOKEN_HEADER]: 'generated-session' },
        })
      )
      await signOutLocalOperator()
      expect(fetchMock).toHaveBeenCalledTimes(1)
    }
  )
})
