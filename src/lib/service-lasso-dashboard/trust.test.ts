import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  approveServiceTrust,
  fetchTrustCertificates,
  revokePublisherTrust,
  updateServiceInsecurePolicy,
} from './client'
import {
  computeExpiryState,
  computeRemainingDays,
  createTrustCertificatesStubSnapshot,
  formatTruncatedFingerprint,
  parseLegacyCertificatesPayload,
  parseOperatorCertificatesPayload,
  parseTrustCertificatesPayload,
  resetTrustStubStateForTests,
} from './trust'

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

describe('trust certificate helpers', () => {
  beforeEach(() => {
    resetTrustStubStateForTests()
    vi.unstubAllEnvs()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('computes remaining days and expiry states across valid, expiring, and expired boundaries', () => {
    const now = new Date('2026-01-01T00:00:00.000Z')

    expect(computeRemainingDays('2026-01-31T00:00:00.000Z', now)).toBe(30)
    expect(computeRemainingDays('2025-12-31T00:00:00.000Z', now)).toBe(-1)
    expect(computeExpiryState('active', 31)).toBe('valid')
    expect(computeExpiryState('active', 30)).toBe('expiring_soon')
    expect(computeExpiryState('active', -1)).toBe('expired')
    expect(computeExpiryState('expired', 100)).toBe('expired')
  })

  it('formats truncated SHA-256 fingerprints without colons', () => {
    const fingerprint = `AA:BB:CC:DD:${'11'.repeat(26)}:EE:FF`
    const formatted = formatTruncatedFingerprint(fingerprint, 8, 4)

    expect(formatted).toBe('aabbccdd…eeff')
    expect(formatted).not.toContain(':')
  })

  it('parses trust API certificates and service approvals into normalized records', () => {
    const now = new Date('2026-12-31T00:00:00.000Z')
    const snapshot = parseTrustCertificatesPayload(
      {
        certificates: [
          {
            id: 'publisher-acme',
            name: 'Acme Signing Cert',
            publisherId: 'acme',
            keyId: 'acme-2026',
            kind: 'publisher',
            fingerprintSha256: `AB:CD:${'12'.repeat(30)}`,
            scope: ['repos/acme/*'],
            expiresAt: '2027-06-30T00:00:00.000Z',
            status: 'active',
            approvalMethod: 'pinned',
            builtIn: true,
          },
          {
            id: 'vault-leaf-soon',
            name: 'Vault TLS Leaf Cert',
            kind: 'vault_tls_leaf',
            fingerprintSha256: 'CD'.repeat(32),
            scope: ['vault.service-lasso.local'],
            expiresAt: '2027-01-10T00:00:00.000Z',
            status: 'active',
            approvalMethod: 'system_issued',
          },
          {
            id: 'vault-leaf-expired',
            name: 'Vault TLS Leaf Cert (Old)',
            kind: 'vault_tls_leaf',
            fingerprintSha256: 'EF'.repeat(32),
            scope: ['vault-old.service-lasso.local'],
            expiresAt: '2026-12-20T00:00:00.000Z',
            status: 'active',
            approvalMethod: 'system_issued',
          },
        ],
        serviceApprovals: [
          {
            serviceId: 'echo-service',
            serviceName: 'Echo Service',
            status: 'awaiting_approval',
            publisherId: 'acme',
            publisherName: 'Acme',
            certificateId: 'publisher-acme',
            fingerprintSha256: 'ab'.repeat(32),
            expiresAt: '2027-06-30T00:00:00.000Z',
            allowInsecureExecution: false,
            allowInsecureUpdates: true,
            insecureReason: 'manual updates',
          },
        ],
      },
      { now }
    )

    expect(snapshot.fallbackUsed).toBe(false)
    expect(snapshot.certificates).toHaveLength(3)
    expect(snapshot.certificates[0]).toMatchObject({
      id: 'publisher-acme',
      kind: 'publisher',
      expiryState: 'valid',
      status: 'active',
      builtIn: true,
      source: 'trust_api',
      fingerprintSha256: `abcd${'12'.repeat(30)}`,
    })
    expect(snapshot.certificates[1].expiryState).toBe('expiring_soon')
    expect(snapshot.certificates[2].expiryState).toBe('expired')
    expect(snapshot.certificates[2].status).toBe('expired')
    expect(snapshot.serviceApprovals[0]).toMatchObject({
      serviceId: 'echo-service',
      status: 'awaiting_approval',
      allowInsecureExecution: false,
      allowInsecureUpdates: true,
      insecureReason: 'manual updates',
    })
  })

  it('normalizes legacy certificate payloads with fallback metadata', () => {
    const now = new Date('2026-12-31T00:00:00.000Z')
    const snapshot = parseLegacyCertificatesPayload(
      [
        {
          id: 'legacy-publisher',
          name: 'Legacy Publisher',
          fingerprint: 'FA'.repeat(32),
          expiresAt: '2027-12-31T00:00:00.000Z',
          status: 'active',
        },
      ],
      {
        now,
        fallbackReason: 'Older Core does not expose /api/v1/trust endpoints.',
      }
    )

    expect(snapshot.fallbackUsed).toBe(true)
    expect(snapshot.fallbackReason).toContain('Older Core')
    expect(snapshot.certificates[0]).toMatchObject({
      id: 'legacy-publisher',
      kind: 'publisher',
      source: 'legacy_certificates_api',
    })
    expect(snapshot.serviceApprovals).toEqual([])
  })

  it('creates realistic stub certificates and service approval states', () => {
    const snapshot = createTrustCertificatesStubSnapshot(
      new Date('2026-12-31T00:00:00.000Z')
    )
    const kinds = new Set(snapshot.certificates.map((cert) => cert.kind))
    const statuses = new Set(
      snapshot.serviceApprovals.map((approval) => approval.status)
    )

    expect(kinds.has('publisher')).toBe(true)
    expect(kinds.has('vault_tls_ca')).toBe(true)
    expect(kinds.has('vault_tls_leaf')).toBe(true)
    expect(
      snapshot.certificates.some((cert) => cert.expiryState === 'valid')
    ).toBe(true)
    expect(
      snapshot.certificates.some((cert) => cert.expiryState === 'expiring_soon')
    ).toBe(true)
    expect(
      snapshot.certificates.some((cert) => cert.expiryState === 'expired')
    ).toBe(true)
    expect(statuses.has('approved')).toBe(true)
    expect(statuses.has('awaiting_approval')).toBe(true)
    expect(statuses.has('insecure_override')).toBe(true)
    expect(statuses.has('revoked')).toBe(true)
  })

  it('fetches the trust API and falls back to legacy certificates on 404 or 501', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    for (const status of [404, 501]) {
      fetchMock.mockReset()
      fetchMock
        .mockResolvedValueOnce(jsonResponse({ message: 'missing' }, status))
        .mockResolvedValueOnce(
          jsonResponse({
            data: {
              rows: [
                {
                  kind: 'authority',
                  status: 'valid',
                  days: 42,
                  algorithm: 'RSA',
                },
              ],
            },
          })
        )

      const snapshot = await fetchTrustCertificates()

      expect(snapshot.fallbackUsed).toBe(true)
      expect(snapshot.fallbackReason).toContain('/api/v1/trust/certificates')
      expect(snapshot.fallbackReason).toContain('/api/operator/v2/certificates')
      expect(snapshot.legacyPublicCertificates).toEqual([
        { kind: 'authority', status: 'valid', days: 42, algorithm: 'RSA' },
      ])
      expect(String(fetchMock.mock.calls[0][0])).toContain(
        '/api/v1/trust/certificates'
      )
      expect(String(fetchMock.mock.calls[1][0])).toContain(
        '/api/operator/v2/certificates'
      )
    }
  })

  it('loads the separate Core inventories and maps Core publisher and service fields', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({
          certificates: [
            {
              id: 'acme',
              kind: 'publisher',
              fingerprint: 'ab'.repeat(32),
              expiresAt: '2028-01-01T00:00:00Z',
            },
          ],
        })
      )
      .mockResolvedValueOnce(
        jsonResponse({
          services: [
            {
              serviceId: 'svc',
              approvalStatus: 'awaiting_approval',
              publisherId: 'acme',
              certFingerprint: 'ab'.repeat(32),
              certExpiresAt: '2028-01-01T00:00:00Z',
              allowInsecureExecution: false,
              allowInsecureUpdates: false,
            },
          ],
        })
      )
    vi.stubGlobal('fetch', fetchMock)
    const snapshot = await fetchTrustCertificates()
    expect(snapshot.certificates[0].publisherId).toBe('acme')
    expect(snapshot.serviceApprovals[0]).toMatchObject({
      serviceId: 'svc',
      status: 'awaiting_approval',
      fingerprintSha256: 'ab'.repeat(32),
      expiresAt: '2028-01-01T00:00:00Z',
    })
    expect(String(fetchMock.mock.calls[1][0])).toContain(
      '/api/v1/trust/services'
    )
  })

  it('accepts an empty v2 public inventory and rejects malformed rows', () => {
    expect(
      parseOperatorCertificatesPayload({ data: { rows: [] } }, 'fallback')
        .legacyPublicCertificates
    ).toEqual([])
    expect(() =>
      parseOperatorCertificatesPayload(
        { data: { rows: [{ kind: 'leaf' }] } },
        'fallback'
      )
    ).toThrow(/malformed row/)
  })

  it('surfaces service inventory errors instead of treating them as empty', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(jsonResponse({ certificates: [] }))
        .mockResolvedValueOnce(jsonResponse({}, 500))
    )
    await expect(fetchTrustCertificates()).rejects.toThrow(
      /trust services API returned 500/
    )
  })

  it('does not swallow non-fallback trust API 500 errors', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({ message: 'trust store offline' }, 500)
      )
    vi.stubGlobal('fetch', fetchMock)

    await expect(fetchTrustCertificates()).rejects.toThrow(
      /trust API returned 500: trust store offline/i
    )
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('reports both primary and legacy failures with a clear error', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({}, 404))
      .mockResolvedValueOnce(jsonResponse({ message: 'forbidden' }, 403))
    vi.stubGlobal('fetch', fetchMock)

    await expect(fetchTrustCertificates()).rejects.toThrow(
      /\/api\/v1\/trust\/certificates returned 404.*\/api\/operator\/v2\/certificates returned 403: forbidden/i
    )
  })

  it('rejects malformed trust API payloads instead of rendering garbage', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ certificates: 'not-an-array' }))
    vi.stubGlobal('fetch', fetchMock)

    await expect(fetchTrustCertificates()).rejects.toThrow(
      /certificates must be an array/i
    )

    expect(() => parseTrustCertificatesPayload({})).toThrow(
      /certificates must be an array/i
    )
    expect(() =>
      parseTrustCertificatesPayload({
        certificates: [{ id: 'missing-fingerprint', name: 'Broken' }],
      })
    ).toThrow(/missing a SHA-256 fingerprint/i)
  })

  it('posts approve, revoke, and insecure policy requests to the trust endpoints', async () => {
    const fetchMock = vi
      .fn()
      .mockImplementation(() => jsonResponse({ ok: true }))
    vi.stubGlobal('fetch', fetchMock)

    await approveServiceTrust('echo-service', {
      publisherId: 'acme',
      fingerprintSha256: 'ab'.repeat(32),
    })

    expect(String(fetchMock.mock.calls[0][0])).toContain(
      '/api/v1/trust/services/echo-service/approve'
    )
    expect(fetchMock.mock.calls[0][1]).toMatchObject({
      method: 'POST',
      body: JSON.stringify({
        publisherId: 'acme',
        fingerprint: 'ab'.repeat(32),
      }),
    })

    await revokePublisherTrust('acme/tools', { reason: 'compromised key' })

    expect(String(fetchMock.mock.calls[1][0])).toContain(
      '/api/v1/trust/publishers/acme%2Ftools/revoke'
    )
    expect(fetchMock.mock.calls[1][1]).toMatchObject({
      method: 'POST',
      body: JSON.stringify({ reason: 'compromised key' }),
    })

    await updateServiceInsecurePolicy('echo-service', {
      allowInsecureExecution: true,
      allowInsecureUpdates: true,
      reason: 'migration window',
    })

    expect(String(fetchMock.mock.calls[2][0])).toContain(
      '/api/v1/trust/services/echo-service/insecure'
    )
    expect(fetchMock.mock.calls[2][1]).toMatchObject({
      method: 'POST',
      body: JSON.stringify({
        allowInsecureExecution: true,
        allowInsecureUpdates: true,
        reason: 'migration window',
      }),
    })
  })

  it('propagates mutation errors without swallowing them', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ message: 'approval blocked' }, 409))
    vi.stubGlobal('fetch', fetchMock)

    await expect(approveServiceTrust('echo-service')).rejects.toThrow(
      /approval API returned 409: approval blocked/i
    )
  })
})
