import { renderRoute } from '@/test/render-route'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { TrustCertificatesSnapshot } from '@/lib/service-lasso-dashboard/types'

const DAY_MS = 86_400_000
const request = vi.fn()
let state: TrustCertificatesSnapshot
let legacyMode = false
let failAction: 'approve' | 'revoke' | 'insecure' | null = null

function isoAt(days: number) {
  return new Date(
    Date.now() + days * DAY_MS + 12 * 60 * 60 * 1000
  ).toISOString()
}

function fingerprint(character: string) {
  return character.repeat(64)
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

function makeSnapshot(): TrustCertificatesSnapshot {
  const official = fingerprint('a')
  const acme = fingerprint('b')
  const northwind = fingerprint('c')
  const revoked = fingerprint('e')
  const vaultRoot = fingerprint('f')
  const vaultLeaf = fingerprint('1')
  const vaultLeafExpiring = fingerprint('2')
  const vaultLeafExpired = fingerprint('3')
  const pending = fingerprint('4')

  return {
    fallbackUsed: false,
    certificates: [
      {
        id: 'publisher-service-lasso-official',
        name: 'Service Lasso Official Publisher',
        publisherId: 'service-lasso',
        keyId: 'service-lasso-2026',
        kind: 'publisher',
        fingerprintSha256: official,
        scope: ['services/*'],
        expiresAt: isoAt(365),
        remainingDays: 365,
        expiryState: 'valid',
        status: 'active',
        approvalMethod: 'pinned',
        builtIn: true,
      },
      {
        id: 'publisher-acme-active',
        name: 'Acme Analytics Signing Cert',
        publisherId: 'acme-analytics',
        keyId: 'acme-2026',
        kind: 'publisher',
        fingerprintSha256: acme,
        scope: ['repos/acme-analytics/*'],
        expiresAt: isoAt(180),
        remainingDays: 180,
        expiryState: 'valid',
        status: 'active',
        approvalMethod: 'operator_approved',
      },
      {
        id: 'publisher-northwind-expiring',
        name: 'Northwind Tools Signing Cert',
        publisherId: 'northwind-tools',
        keyId: 'northwind-2025',
        kind: 'publisher',
        fingerprintSha256: northwind,
        scope: ['repos/northwind-tools/*'],
        expiresAt: isoAt(12),
        remainingDays: 12,
        expiryState: 'expiring_soon',
        status: 'active',
        approvalMethod: 'operator_approved',
      },
      {
        id: 'publisher-pending-vendor',
        name: 'Pending Vendor Signing Cert',
        publisherId: 'pending-vendor',
        kind: 'publisher',
        fingerprintSha256: pending,
        scope: ['repos/pending-vendor/*'],
        expiresAt: isoAt(300),
        remainingDays: 300,
        expiryState: 'valid',
        status: 'disabled',
        approvalMethod: 'awaiting_operator_approval',
      },
      {
        id: 'publisher-legacy-vendor-revoked',
        name: 'Legacy Vendor Signing Cert',
        publisherId: 'legacy-vendor',
        kind: 'publisher',
        fingerprintSha256: revoked,
        scope: ['repos/legacy-vendor/*'],
        expiresAt: isoAt(90),
        remainingDays: 90,
        expiryState: 'valid',
        status: 'revoked',
        approvalMethod: 'operator_approved',
      },
      {
        id: 'vault-tls-root-ca',
        name: 'Vault TLS Root CA',
        kind: 'vault_tls_ca',
        fingerprintSha256: vaultRoot,
        scope: ['vault.service-lasso.local'],
        expiresAt: isoAt(800),
        remainingDays: 800,
        expiryState: 'valid',
        status: 'active',
        approvalMethod: 'system_root',
        builtIn: true,
      },
      {
        id: 'vault-tls-leaf-valid',
        name: 'Vault TLS Leaf Cert',
        kind: 'vault_tls_leaf',
        fingerprintSha256: vaultLeaf,
        scope: ['vault.service-lasso.local'],
        expiresAt: isoAt(60),
        remainingDays: 60,
        expiryState: 'valid',
        status: 'active',
        approvalMethod: 'system_issued',
      },
      {
        id: 'vault-tls-leaf-expiring',
        name: 'Vault TLS Leaf Cert (Rotation Pending)',
        kind: 'vault_tls_leaf',
        fingerprintSha256: vaultLeafExpiring,
        scope: ['vault-internal.service-lasso.local'],
        expiresAt: isoAt(9),
        remainingDays: 9,
        expiryState: 'expiring_soon',
        status: 'active',
        approvalMethod: 'system_issued',
      },
      {
        id: 'vault-tls-leaf-expired',
        name: 'Vault TLS Leaf Cert (Expired)',
        kind: 'vault_tls_leaf',
        fingerprintSha256: vaultLeafExpired,
        scope: ['vault-old.service-lasso.local'],
        expiresAt: isoAt(-3),
        remainingDays: -3,
        expiryState: 'expired',
        status: 'expired',
        approvalMethod: 'system_issued',
      },
    ],
    serviceApprovals: [
      {
        serviceId: '@serviceadmin',
        serviceName: 'Service Admin UI',
        status: 'approved',
        publisherId: 'service-lasso',
        publisherName: 'Service Lasso',
        certificateId: 'publisher-service-lasso-official',
        fingerprintSha256: official,
        expiresAt: isoAt(365),
        allowInsecureExecution: false,
        allowInsecureUpdates: false,
      },
      {
        serviceId: 'echo-service',
        serviceName: 'Echo Service',
        status: 'awaiting_approval',
        publisherId: 'acme-analytics',
        publisherName: 'Acme Analytics',
        certificateId: 'publisher-acme-active',
        fingerprintSha256: acme,
        expiresAt: isoAt(180),
        allowInsecureExecution: false,
        allowInsecureUpdates: false,
      },
      {
        serviceId: 'legacy-worker',
        serviceName: 'Legacy Worker',
        status: 'insecure_override',
        publisherId: 'northwind-tools',
        publisherName: 'Northwind Tools',
        certificateId: 'publisher-northwind-expiring',
        fingerprintSha256: northwind,
        expiresAt: isoAt(12),
        allowInsecureExecution: true,
        allowInsecureUpdates: false,
        insecureReason: 'Temporary offline execution during migration.',
        insecureUpdatedBy: 'local-operator',
        insecureUpdatedAt: isoAt(-1),
      },
      {
        serviceId: 'broken-app',
        serviceName: 'Broken App',
        status: 'revoked',
        publisherId: 'legacy-vendor',
        publisherName: 'Legacy Vendor',
        certificateId: 'publisher-legacy-vendor-revoked',
        fingerprintSha256: revoked,
        expiresAt: isoAt(90),
        allowInsecureExecution: false,
        allowInsecureUpdates: false,
      },
    ],
  }
}

function legacyCertificatePayload() {
  return {
    certificates: [
      {
        id: 'legacy-core-cert',
        name: 'Legacy Core Publisher Cert',
        fingerprint: fingerprint('9'),
        scope: ['services/*'],
        expiresAt: isoAt(120),
        status: 'active',
      },
    ],
  }
}

function installFetchMock() {
  request.mockImplementation(
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      const method = init?.method ?? 'GET'

      if (url.includes('/api/v1/trust/certificates')) {
        if (legacyMode) {
          return jsonResponse({ message: 'not found' }, 404)
        }
        return jsonResponse({ certificates: state.certificates })
      }

      if (url.endsWith('/api/v1/trust/services') && method === 'GET') {
        return jsonResponse({ services: state.serviceApprovals })
      }

      if (url.includes('/api/v1/certificates')) {
        if (legacyMode) {
          return jsonResponse(legacyCertificatePayload())
        }
        return jsonResponse({}, 404)
      }

      if (url.includes('/api/operator/inbox/counts')) {
        return new Response(null, { status: 404 })
      }

      const approveMatch = url.match(
        /\/api\/v1\/trust\/services\/([^/]+)\/approve$/
      )
      if (approveMatch && method === 'POST') {
        if (failAction === 'approve') {
          return jsonResponse({ message: 'approval blocked' }, 500)
        }
        const serviceId = decodeURIComponent(approveMatch[1])
        const record = state.serviceApprovals.find(
          (approval) => approval.serviceId === serviceId
        )
        if (record) {
          const body = JSON.parse(String(init?.body ?? '{}')) as {
            publisherId?: string
            fingerprintSha256?: string
          }
          record.status = 'approved'
          if (body.publisherId) record.publisherId = body.publisherId
          if (body.fingerprintSha256) {
            record.fingerprintSha256 = body.fingerprintSha256
          }
        }
        return jsonResponse({ ok: true })
      }

      const revokeMatch = url.match(
        /\/api\/v1\/trust\/publishers\/([^/]+)\/revoke$/
      )
      if (revokeMatch && method === 'POST') {
        if (failAction === 'revoke') {
          return jsonResponse({ message: 'revocation blocked' }, 500)
        }
        const publisherId = decodeURIComponent(revokeMatch[1])
        for (const certificate of state.certificates) {
          if (certificate.publisherId === publisherId) {
            certificate.status = 'revoked'
          }
        }
        for (const approval of state.serviceApprovals) {
          if (approval.publisherId === publisherId) {
            approval.status = 'revoked'
          }
        }
        return jsonResponse({ ok: true })
      }

      const insecureMatch = url.match(
        /\/api\/v1\/trust\/services\/([^/]+)\/insecure$/
      )
      if (insecureMatch && method === 'POST') {
        if (failAction === 'insecure') {
          return jsonResponse({ message: 'override blocked' }, 500)
        }
        const serviceId = decodeURIComponent(insecureMatch[1])
        const record = state.serviceApprovals.find(
          (approval) => approval.serviceId === serviceId
        )
        if (record) {
          const body = JSON.parse(String(init?.body ?? '{}')) as {
            allowInsecureExecution: boolean
            allowInsecureUpdates: boolean
            reason: string
          }
          record.allowInsecureExecution = body.allowInsecureExecution
          record.allowInsecureUpdates = body.allowInsecureUpdates
          record.insecureReason = body.reason
          record.status =
            body.allowInsecureExecution || body.allowInsecureUpdates
              ? 'insecure_override'
              : record.status === 'insecure_override'
                ? 'approved'
                : record.status
        }
        return jsonResponse({ ok: true })
      }

      return new Response('not found', { status: 404 })
    }
  )
}

function findRowForText(text: string) {
  const row = screen.getByText(text).closest('tr')
  if (!row) throw new Error(`No table row found for ${text}`)
  return row
}

describe('Trust & Certificates page', () => {
  beforeEach(() => {
    state = makeSnapshot()
    legacyMode = false
    failAction = null
    request.mockReset()
    installFetchMock()
    vi.stubGlobal('fetch', request)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('renders publisher and Vault TLS certificate rows with expiry states and service approval badges', async () => {
    const user = userEvent.setup()
    await renderRoute('/trust', { stubData: false })

    expect(
      await screen.findByRole('heading', { name: /Trust & Certificates/i })
    ).toBeVisible()
    expect(
      await screen.findByText('Service Lasso Official Publisher')
    ).toBeVisible()
    expect(screen.getByText('Vault TLS Root CA')).toBeVisible()
    expect(screen.getByText('Vault TLS Leaf Cert')).toBeVisible()
    expect(screen.getAllByText('12 days remaining').length).toBeGreaterThan(0)
    expect(screen.getByText('60 days remaining')).toBeVisible()
    expect(screen.getByText('3 days ago')).toBeVisible()
    expect(screen.getAllByText('Valid').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Expiring Soon').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Expired').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Awaiting Approval').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Insecure').length).toBeGreaterThan(0)

    await user.click(screen.getByRole('tab', { name: 'Vault TLS' }))
    expect(screen.queryByText('Service Lasso Official Publisher')).toBeNull()
    expect(screen.getByText('Vault TLS Root CA')).toBeVisible()

    await user.click(screen.getByRole('tab', { name: 'Publishers' }))
    expect(screen.queryByText('Vault TLS Root CA')).toBeNull()
    expect(screen.getByText('Service Lasso Official Publisher')).toBeVisible()

    await user.click(screen.getByRole('button', { name: 'Expiring / Expired' }))
    expect(screen.getByText('Northwind Tools Signing Cert')).toBeVisible()
    expect(screen.queryByText('Acme Analytics Signing Cert')).toBeNull()

    await user.click(screen.getByRole('button', { name: 'Revoked' }))
    expect(screen.getByText('Legacy Vendor Signing Cert')).toBeVisible()
    expect(screen.queryByText('Northwind Tools Signing Cert')).toBeNull()

    await user.click(screen.getByRole('button', { name: 'Awaiting Approval' }))
    expect(screen.getByText('Pending Vendor Signing Cert')).toBeVisible()

    await user.click(screen.getByRole('button', { name: 'All' }))
    await user.click(screen.getByRole('tab', { name: 'All' }))
    expect(screen.getByText('Vault TLS Root CA')).toBeVisible()
  })

  it('does not approve when the displayed publisher fingerprint is unavailable', async () => {
    state.serviceApprovals[1].fingerprintSha256 = undefined
    const user = userEvent.setup()
    await renderRoute('/trust', { stubData: false })
    await screen.findByText('Echo Service')
    await user.click(
      screen.getByRole('button', { name: 'Approve Echo Service' })
    )
    const dialog = await screen.findByRole('dialog')
    await user.click(
      within(dialog).getByRole('button', { name: 'Approve service' })
    )
    expect(
      await screen.findByText(
        /Publisher identity or fingerprint is unavailable/
      )
    ).toBeVisible()
    expect(
      request.mock.calls.some(
        ([url, init]) =>
          String(url).includes('/echo-service/approve') &&
          init?.method === 'POST'
      )
    ).toBe(false)
  })

  it('approves a pending service after confirmation and updates its state', async () => {
    const user = userEvent.setup()
    await renderRoute('/trust', { stubData: false })

    await screen.findByText('Echo Service')
    await user.click(
      screen.getByRole('button', { name: 'Approve Echo Service' })
    )

    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText('Echo Service')).toBeVisible()
    expect(within(dialog).getByText('Acme Analytics')).toBeVisible()
    expect(within(dialog).getByText(fingerprint('b'))).toBeVisible()
    expect(
      within(dialog).getByText(/Expiry Date:/i).parentElement
    ).toHaveTextContent(/\d{4}-\d{2}-\d{2}/)

    await user.click(
      within(dialog).getByRole('button', { name: 'Approve service' })
    )

    await waitFor(() => {
      const approveCall = request.mock.calls.find(
        ([url, init]) =>
          String(url).includes('/api/v1/trust/services/echo-service/approve') &&
          init?.method === 'POST'
      )
      expect(approveCall).toBeDefined()
      expect(JSON.parse(String(approveCall?.[1]?.body))).toMatchObject({
        publisherId: 'acme-analytics',
        fingerprintSha256: fingerprint('b'),
      })
    })

    await waitFor(() => {
      expect(
        within(findRowForText('Echo Service')).getByText('Approved')
      ).toBeVisible()
    })
    expect(
      within(findRowForText('Echo Service')).queryByText('Awaiting Approval')
    ).toBeNull()
  })

  it('revokes a third-party publisher after confirmation', async () => {
    const user = userEvent.setup()
    await renderRoute('/trust', { stubData: false })

    await screen.findByText('Acme Analytics Signing Cert')
    const row = findRowForText('Acme Analytics Signing Cert')
    await user.click(within(row).getByRole('button', { name: /Revoke/i }))

    const dialog = await screen.findByRole('dialog')
    await user.type(
      within(dialog).getByLabelText('Revocation reason'),
      'key compromised'
    )
    await user.click(
      within(dialog).getByRole('button', { name: 'Revoke certificate' })
    )

    await waitFor(() => {
      const revokeCall = request.mock.calls.find(
        ([url, init]) =>
          String(url).includes(
            '/api/v1/trust/publishers/acme-analytics/revoke'
          ) && init?.method === 'POST'
      )
      expect(revokeCall).toBeDefined()
      expect(JSON.parse(String(revokeCall?.[1]?.body))).toEqual({
        reason: 'key compromised',
      })
    })

    await waitFor(() => {
      const updatedRow = findRowForText('Acme Analytics Signing Cert')
      expect(within(updatedRow).getByText('Revoked')).toBeVisible()
      expect(
        within(updatedRow).queryByRole('button', { name: /Revoke/i })
      ).toBeNull()
    })
  })

  it('requires a reason and displays a persistent Insecure badge for insecure overrides', async () => {
    const user = userEvent.setup()
    await renderRoute('/trust', { stubData: false })

    await screen.findByText('Service Admin UI')
    const row = findRowForText('Service Admin UI')
    await user.click(
      within(row).getByRole('button', {
        name: 'Insecure overrides for Service Admin UI',
      })
    )

    const dialog = await screen.findByRole('dialog')
    await user.click(
      within(dialog).getByRole('switch', {
        name: /Allow insecure execution/i,
      })
    )
    await user.click(
      within(dialog).getByRole('switch', { name: /Allow insecure updates/i })
    )
    await user.click(
      within(dialog).getByRole('button', { name: 'Save overrides' })
    )

    expect(
      await within(dialog).findByText(
        /A reason is required to enable insecure overrides/i
      )
    ).toBeVisible()
    expect(
      request.mock.calls.some(([url]) => String(url).includes('/insecure'))
    ).toBe(false)

    await user.type(
      within(dialog).getByLabelText('Insecure override reason'),
      'temporary migration window'
    )
    await user.click(
      within(dialog).getByRole('button', { name: 'Save overrides' })
    )

    await waitFor(() => {
      const insecureCall = request.mock.calls.find(
        ([url, init]) =>
          String(url).includes(
            '/api/v1/trust/services/%40serviceadmin/insecure'
          ) && init?.method === 'POST'
      )
      expect(insecureCall).toBeDefined()
      expect(JSON.parse(String(insecureCall?.[1]?.body))).toEqual({
        allowInsecureExecution: true,
        allowInsecureUpdates: true,
        reason: 'temporary migration window',
      })
    })

    await waitFor(() => {
      const updatedRow = findRowForText('Service Admin UI')
      expect(within(updatedRow).getByText('Insecure')).toBeVisible()
      expect(
        within(updatedRow).getByText(/temporary migration window/i)
      ).toBeVisible()
      expect(within(updatedRow).getByText(/Execution enabled/i)).toBeVisible()
      expect(within(updatedRow).getByText(/Updates enabled/i)).toBeVisible()
    })
  })

  it('shows a graceful fallback banner when older Core lacks trust endpoints', async () => {
    legacyMode = true
    await renderRoute('/trust', { stubData: false })

    expect(
      await screen.findByText('Legacy certificates API in use')
    ).toBeVisible()
    expect(
      screen.getByText(/\/api\/v1\/trust\/certificates is unavailable/i)
    ).toBeVisible()
    expect(screen.getByText('Legacy Core Publisher Cert')).toBeVisible()
    expect(
      request.mock.calls.some(([url]) =>
        String(url).includes('/api/v1/certificates')
      )
    ).toBe(true)
  })

  it('renders expired and revoked certificates as blocked and protects built-in publishers', async () => {
    await renderRoute('/trust', { stubData: false })

    await screen.findByText('Legacy Vendor Signing Cert')
    const revokedRow = findRowForText('Legacy Vendor Signing Cert')
    expect(within(revokedRow).getAllByText('Revoked').length).toBeGreaterThan(0)
    expect(within(revokedRow).getByText('Blocked')).toBeVisible()

    const expiredRow = findRowForText('Vault TLS Leaf Cert (Expired)')
    expect(within(expiredRow).getAllByText('Expired').length).toBeGreaterThan(0)
    expect(within(expiredRow).getByText('Blocked')).toBeVisible()

    const builtInRow = findRowForText('Service Lasso Official Publisher')
    expect(
      within(builtInRow).queryByRole('button', { name: /Revoke/i })
    ).toBeNull()
    expect(within(builtInRow).getByText('Protected')).toBeVisible()
  })

  it('shows an actionable error without marking the service approved when approval fails', async () => {
    failAction = 'approve'
    const user = userEvent.setup()
    await renderRoute('/trust', { stubData: false })

    await screen.findByText('Echo Service')
    await user.click(
      screen.getByRole('button', { name: 'Approve Echo Service' })
    )
    const dialog = await screen.findByRole('dialog')
    await user.click(
      within(dialog).getByRole('button', { name: 'Approve service' })
    )

    expect(await screen.findByText('Trust action failed')).toBeVisible()
    expect(screen.getByText(/No trust changes were applied/i)).toBeVisible()
    const row = findRowForText('Echo Service')
    expect(within(row).getByText('Awaiting Approval')).toBeVisible()
    expect(within(row).queryByText('Approved')).toBeNull()
  })

  it('shows an actionable error when publisher revocation fails', async () => {
    failAction = 'revoke'
    const user = userEvent.setup()
    await renderRoute('/trust', { stubData: false })

    await screen.findByText('Acme Analytics Signing Cert')
    const row = findRowForText('Acme Analytics Signing Cert')
    await user.click(within(row).getByRole('button', { name: /Revoke/i }))
    const dialog = await screen.findByRole('dialog')
    await user.click(
      within(dialog).getByRole('button', { name: 'Revoke certificate' })
    )

    expect(await screen.findByText('Trust action failed')).toBeVisible()
    const updatedRow = findRowForText('Acme Analytics Signing Cert')
    expect(within(updatedRow).getByText('Active')).toBeVisible()
    expect(
      within(updatedRow).getByRole('button', { name: /Revoke/i })
    ).toBeVisible()
  })

  it('shows an actionable error when insecure override update fails', async () => {
    failAction = 'insecure'
    const user = userEvent.setup()
    await renderRoute('/trust', { stubData: false })

    await screen.findByText('Echo Service')
    const row = findRowForText('Echo Service')
    await user.click(
      within(row).getByRole('button', {
        name: 'Insecure overrides for Echo Service',
      })
    )
    const dialog = await screen.findByRole('dialog')
    await user.click(
      within(dialog).getByRole('switch', {
        name: /Allow insecure execution/i,
      })
    )
    await user.type(
      within(dialog).getByLabelText('Insecure override reason'),
      'operator request'
    )
    await user.click(
      within(dialog).getByRole('button', { name: 'Save overrides' })
    )

    expect(await screen.findByText('Trust action failed')).toBeVisible()
    const updatedRow = findRowForText('Echo Service')
    expect(within(updatedRow).getByText('Awaiting Approval')).toBeVisible()
    expect(within(updatedRow).queryByText('Insecure')).toBeNull()
  })

  it('keeps the persistent Insecure warning badge visible while an override is active', async () => {
    const user = userEvent.setup()
    await renderRoute('/trust', { stubData: false })

    await screen.findByText('Legacy Worker')
    const row = findRowForText('Legacy Worker')
    expect(within(row).getByText('Insecure')).toBeVisible()

    await user.click(
      within(row).getByRole('button', {
        name: 'Insecure overrides for Legacy Worker',
      })
    )
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))

    const updatedRow = findRowForText('Legacy Worker')
    expect(within(updatedRow).getByText('Insecure')).toBeVisible()
    expect(
      within(updatedRow).getByText(/Temporary offline execution/i)
    ).toBeVisible()
  })
})
