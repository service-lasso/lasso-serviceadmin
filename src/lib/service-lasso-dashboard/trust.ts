import type {
  ServiceApprovalStatus,
  ServiceTrustApprovalRecord,
  TrustCertificateKind,
  TrustCertificateRecord,
  TrustCertificateStatus,
  TrustCertificatesSnapshot,
  TrustExpiryState,
} from './types'

const DAY_MS = 86_400_000

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function readString(
  record: Record<string, unknown>,
  ...keys: string[]
): string | undefined {
  for (const key of keys) {
    const value = record[key]
    if (typeof value === 'string' && value.trim().length > 0) {
      return value.trim()
    }
  }
  return undefined
}

function readBoolean(
  record: Record<string, unknown>,
  ...keys: string[]
): boolean | undefined {
  for (const key of keys) {
    const value = record[key]
    if (typeof value === 'boolean') return value
  }
  return undefined
}

function readStringArray(
  record: Record<string, unknown>,
  ...keys: string[]
): string[] {
  for (const key of keys) {
    const value = record[key]
    if (Array.isArray(value)) {
      return value
        .filter((entry): entry is string => typeof entry === 'string')
        .map((entry) => entry.trim())
        .filter((entry) => entry.length > 0)
    }
    if (typeof value === 'string' && value.trim().length > 0) {
      return value
        .split(',')
        .map((entry) => entry.trim())
        .filter((entry) => entry.length > 0)
    }
  }
  return []
}

export function computeRemainingDays(
  expiresAt: string | undefined,
  now: Date = new Date()
): number {
  if (!expiresAt) return -1
  const expiresAtMs = Date.parse(expiresAt)
  if (!Number.isFinite(expiresAtMs)) return -1
  return Math.floor((expiresAtMs - now.getTime()) / DAY_MS)
}

export function computeExpiryState(
  status: TrustCertificateStatus,
  remainingDays: number
): TrustExpiryState {
  if (remainingDays < 0 || status === 'expired') return 'expired'
  if (remainingDays <= 30) return 'expiring_soon'
  return 'valid'
}

export function normalizeFingerprint(fingerprint: string): string {
  return fingerprint.replace(/\s+/g, '').replace(/:/g, '').toLowerCase()
}

export function formatTruncatedFingerprint(
  fingerprint: string,
  head = 12,
  tail = 8
): string {
  const normalized = normalizeFingerprint(fingerprint)
  if (!normalized) return ''
  if (normalized.length <= head + tail + 1) return normalized
  return `${normalized.slice(0, head)}…${normalized.slice(-tail)}`
}

function normalizeCertificateKind(
  record: Record<string, unknown>
): TrustCertificateKind {
  const explicit = readString(record, 'kind', 'type', 'certificateKind')
  const haystack = [
    explicit,
    readString(record, 'name', 'displayName', 'subject', 'commonName'),
  ]
    .filter((entry): entry is string => Boolean(entry))
    .join(' ')
    .toLowerCase()
    .replace(/[-/]+/g, '_')

  if (
    haystack.includes('vault_tls_ca') ||
    haystack.includes('vault tls root') ||
    haystack.includes('root_ca') ||
    (haystack.includes('vault') && haystack.includes('root'))
  ) {
    return 'vault_tls_ca'
  }
  if (
    haystack.includes('vault_tls_leaf') ||
    haystack.includes('vault tls leaf') ||
    haystack.includes('leaf') ||
    haystack.includes('vault')
  ) {
    return 'vault_tls_leaf'
  }
  if (haystack.includes('vault_tls')) return 'vault_tls_leaf'
  return 'publisher'
}

function normalizeCertificateStatus(
  record: Record<string, unknown>,
  expiryState: TrustExpiryState
): TrustCertificateStatus {
  const raw = readString(record, 'status', 'state')?.toLowerCase()
  if (raw === 'revoked') return 'revoked'
  if (
    raw === 'disabled' ||
    raw === 'inactive' ||
    raw === 'pending' ||
    raw === 'awaiting_approval'
  ) {
    return 'disabled'
  }
  if (raw === 'expired') return 'expired'
  if (expiryState === 'expired') return 'expired'
  return 'active'
}

function normalizeExpiryStateFromStatus(
  status: TrustCertificateStatus,
  remainingDays: number
): TrustExpiryState {
  return computeExpiryState(status, remainingDays)
}

function normalizeCertificate(
  input: unknown,
  source: TrustCertificateRecord['source'],
  now: Date,
  index: number
): TrustCertificateRecord {
  if (!isRecord(input)) {
    throw new Error(
      `Invalid trust certificates response: certificate at index ${index} must be an object.`
    )
  }

  const name = readString(input, 'name', 'displayName', 'subject', 'commonName')
  const id = readString(input, 'id', 'certificateId', 'certId') ?? name
  const fingerprint = readString(
    input,
    'fingerprintSha256',
    'fingerprint_sha256',
    'fingerprint',
    'sha256',
    'thumbprint'
  )
  const expiresAt = readString(
    input,
    'expiresAt',
    'expires_at',
    'notAfter',
    'not_after',
    'expiry'
  )

  if (!id) {
    throw new Error(
      `Invalid trust certificates response: certificate at index ${index} is missing an id or name.`
    )
  }
  if (!fingerprint) {
    throw new Error(
      `Invalid trust certificates response: certificate ${id} is missing a SHA-256 fingerprint.`
    )
  }
  if (!expiresAt || !Number.isFinite(Date.parse(expiresAt))) {
    throw new Error(
      `Invalid trust certificates response: certificate ${id} has an invalid expiry date.`
    )
  }

  const kind = normalizeCertificateKind(input)
  const rawStatus = readString(input, 'status', 'state')?.toLowerCase()
  const remainingDays = computeRemainingDays(expiresAt, now)
  const preliminaryStatus: TrustCertificateStatus =
    rawStatus === 'revoked'
      ? 'revoked'
      : rawStatus === 'disabled' ||
          rawStatus === 'inactive' ||
          rawStatus === 'pending' ||
          rawStatus === 'awaiting_approval'
        ? 'disabled'
        : rawStatus === 'expired'
          ? 'expired'
          : 'active'
  const expiryState = normalizeExpiryStateFromStatus(
    preliminaryStatus,
    remainingDays
  )
  const status = normalizeCertificateStatus(input, expiryState)
  const finalExpiryState = computeExpiryState(status, remainingDays)
  const publisherId =
    readString(input, 'publisherId', 'publisher_id', 'publisher') ??
    (kind === 'publisher' && source === 'trust_api' ? id : undefined)
  const builtIn =
    readBoolean(input, 'builtIn', 'built_in', 'official', 'pinned') ??
    publisherId === 'service-lasso'
  const approvalMethod =
    readString(
      input,
      'approvalMethod',
      'approval_method',
      'approval',
      'trustMethod',
      'trust_method'
    ) ??
    (source === 'legacy_certificates_api'
      ? 'legacy_certificate'
      : 'unspecified')

  return {
    id,
    name: name ?? id,
    ...(publisherId ? { publisherId } : {}),
    ...(readString(input, 'keyId', 'key_id')
      ? { keyId: readString(input, 'keyId', 'key_id') }
      : {}),
    kind,
    fingerprintSha256: normalizeFingerprint(fingerprint),
    scope: readStringArray(
      input,
      'scope',
      'scopes',
      'sanDomains',
      'san_domains',
      'domains',
      'repositories',
      'services'
    ),
    ...(readString(input, 'validFrom', 'valid_from', 'notBefore', 'not_before')
      ? {
          validFrom: readString(
            input,
            'validFrom',
            'valid_from',
            'notBefore',
            'not_before'
          ),
        }
      : {}),
    expiresAt,
    remainingDays,
    expiryState: finalExpiryState,
    status,
    approvalMethod,
    ...(builtIn ? { builtIn: true } : {}),
    ...(source ? { source } : {}),
  }
}

function normalizeApprovalStatus(
  raw: string | undefined
): ServiceApprovalStatus {
  const normalized = raw
    ?.trim()
    .toLowerCase()
    .replace(/[-\s]+/g, '_')
  if (normalized === 'approved') return 'approved'
  if (
    normalized === 'awaiting_approval' ||
    normalized === 'awaiting' ||
    normalized === 'pending' ||
    normalized === 'pending_approval'
  ) {
    return 'awaiting_approval'
  }
  if (normalized === 'insecure_override' || normalized === 'insecure') {
    return 'insecure_override'
  }
  if (normalized === 'revoked') return 'revoked'
  if (normalized === 'expired') return 'expired'
  return 'awaiting_approval'
}

function normalizeServiceApproval(
  input: unknown,
  index: number
): ServiceTrustApprovalRecord {
  if (!isRecord(input)) {
    throw new Error(
      `Invalid trust certificates response: service approval at index ${index} must be an object.`
    )
  }

  const serviceId = readString(
    input,
    'serviceId',
    'service_id',
    'id',
    'service'
  )
  if (!serviceId) {
    throw new Error(
      `Invalid trust certificates response: service approval at index ${index} is missing a service id.`
    )
  }

  const publisherId = readString(
    input,
    'publisherId',
    'publisher_id',
    'publisher'
  )
  const publisherName = readString(input, 'publisherName', 'publisher_name')
  const certificateId = readString(input, 'certificateId', 'certificate_id')
  const fingerprintSha256 = readString(
    input,
    'certFingerprint',
    'fingerprintSha256',
    'fingerprint_sha256',
    'fingerprint',
    'sha256'
  )
  const expiresAt = readString(
    input,
    'certExpiresAt',
    'expiresAt',
    'expires_at',
    'notAfter',
    'not_after'
  )
  const allowInsecureExecution =
    readBoolean(input, 'allowInsecureExecution', 'allow_insecure_execution') ??
    false
  const allowInsecureUpdates =
    readBoolean(input, 'allowInsecureUpdates', 'allow_insecure_updates') ??
    false
  const rawStatus = readString(input, 'status', 'approvalStatus', 'state')
  const status =
    rawStatus === undefined && allowInsecureExecution
      ? 'insecure_override'
      : normalizeApprovalStatus(rawStatus)

  return {
    serviceId,
    serviceName:
      readString(input, 'serviceName', 'service_name', 'name') ?? serviceId,
    status,
    ...(publisherId ? { publisherId } : {}),
    ...(publisherName ? { publisherName } : {}),
    ...(certificateId ? { certificateId } : {}),
    ...(fingerprintSha256
      ? { fingerprintSha256: normalizeFingerprint(fingerprintSha256) }
      : {}),
    ...(expiresAt ? { expiresAt } : {}),
    allowInsecureExecution,
    allowInsecureUpdates,
    ...(readString(input, 'insecureReason', 'insecure_reason')
      ? {
          insecureReason: readString(
            input,
            'insecureReason',
            'insecure_reason'
          ),
        }
      : {}),
    ...(readString(input, 'insecureUpdatedBy', 'insecure_updated_by')
      ? {
          insecureUpdatedBy: readString(
            input,
            'insecureUpdatedBy',
            'insecure_updated_by'
          ),
        }
      : {}),
    ...(readString(input, 'insecureUpdatedAt', 'insecure_updated_at')
      ? {
          insecureUpdatedAt: readString(
            input,
            'insecureUpdatedAt',
            'insecure_updated_at'
          ),
        }
      : {}),
  }
}

function unwrapPayload(payload: unknown): Record<string, unknown> | unknown[] {
  if (Array.isArray(payload)) return payload
  if (!isRecord(payload)) {
    throw new Error(
      'Invalid trust certificates response: expected a JSON object.'
    )
  }
  if (
    !('certificates' in payload) &&
    !('trustCertificates' in payload) &&
    !('trust_certificates' in payload) &&
    isRecord(payload.data)
  ) {
    return payload.data
  }
  return payload
}

function readCertificateArray(root: Record<string, unknown>): unknown[] {
  const raw =
    root.certificates ?? root.trustCertificates ?? root.trust_certificates
  if (!Array.isArray(raw)) {
    throw new Error(
      'Invalid trust certificates response: certificates must be an array.'
    )
  }
  return raw
}

function readApprovalArray(
  root: Record<string, unknown>,
  required: boolean
): unknown[] {
  const key = ['serviceApprovals', 'service_approvals', 'services'].find(
    (candidate) => candidate in root
  )
  if (!key) {
    if (required) {
      throw new Error(
        'Invalid trust certificates response: serviceApprovals must be an array.'
      )
    }
    return []
  }
  const raw = root[key]
  if (!Array.isArray(raw)) {
    throw new Error(
      'Invalid trust certificates response: serviceApprovals must be an array.'
    )
  }
  return raw
}

export function parseTrustCertificatesPayload(
  payload: unknown,
  options: { now?: Date; source?: TrustCertificateRecord['source'] } = {}
): TrustCertificatesSnapshot {
  const now = options.now ?? new Date()
  const source = options.source ?? 'trust_api'
  const unwrapped = unwrapPayload(payload)
  if (!isRecord(unwrapped)) {
    throw new Error(
      'Invalid trust certificates response: expected an object with certificates.'
    )
  }
  const certificates = readCertificateArray(unwrapped).map((entry, index) =>
    normalizeCertificate(entry, source, now, index)
  )
  const serviceApprovals = readApprovalArray(unwrapped, false).map(
    (entry, index) => normalizeServiceApproval(entry, index)
  )

  return {
    certificates,
    serviceApprovals,
    fallbackUsed: false,
  }
}

export function parseTrustServicesPayload(
  payload: unknown
): ServiceTrustApprovalRecord[] {
  const unwrapped = unwrapPayload(payload)
  if (!isRecord(unwrapped)) {
    throw new Error(
      'Invalid trust services response: expected an object with services.'
    )
  }
  return readApprovalArray(unwrapped, true).map((entry, index) =>
    normalizeServiceApproval(entry, index)
  )
}

export function parseOperatorCertificatesPayload(
  payload: unknown,
  fallbackReason: string
): TrustCertificatesSnapshot {
  const root =
    isRecord(payload) && isRecord(payload.data) ? payload.data : payload
  if (!isRecord(root) || !Array.isArray(root.rows))
    throw new Error(
      'Invalid operator certificates response: rows must be an array.'
    )
  const rows = root.rows.map((row) => {
    if (
      !isRecord(row) ||
      typeof row.kind !== 'string' ||
      typeof row.status !== 'string' ||
      !(
        row.days === null ||
        (typeof row.days === 'number' && Number.isFinite(row.days))
      ) ||
      !(row.algorithm === null || typeof row.algorithm === 'string')
    )
      throw new Error('Invalid operator certificates response: malformed row.')
    return {
      kind: row.kind,
      status: row.status,
      days: row.days as number | null,
      algorithm: row.algorithm as string | null,
    }
  })
  return {
    certificates: [],
    serviceApprovals: [],
    legacyPublicCertificates: rows,
    fallbackUsed: true,
    fallbackReason,
  }
}

export function parseLegacyCertificatesPayload(
  payload: unknown,
  options: { now?: Date; fallbackReason?: string } = {}
): TrustCertificatesSnapshot {
  const now = options.now ?? new Date()
  let root: Record<string, unknown>
  if (Array.isArray(payload)) {
    root = { certificates: payload }
  } else {
    const unwrapped = unwrapPayload(payload)
    if (!isRecord(unwrapped)) {
      throw new Error(
        'Invalid legacy certificates response: expected an object with certificates.'
      )
    }
    root = unwrapped
  }

  const certificates = readCertificateArray(root).map((entry, index) =>
    normalizeCertificate(entry, 'legacy_certificates_api', now, index)
  )
  const serviceApprovals = readApprovalArray(root, false).map((entry, index) =>
    normalizeServiceApproval(entry, index)
  )

  return {
    certificates,
    serviceApprovals,
    fallbackUsed: true,
    fallbackReason:
      options.fallbackReason ??
      'Trust API is unavailable on this Core version; showing legacy certificate data.',
  }
}

function hexFingerprint(seed: string): string {
  let output = ''
  for (let index = 0; index < 64; index += 1) {
    const code = seed.charCodeAt(index % seed.length) + index * 7
    output += (code % 16).toString(16)
  }
  return output
}

export function createTrustCertificatesStubSnapshot(
  now: Date = new Date()
): TrustCertificatesSnapshot {
  const dateAt = (days: number) =>
    new Date(now.getTime() + days * DAY_MS).toISOString()
  const certificate = (
    input: Omit<
      TrustCertificateRecord,
      'remainingDays' | 'expiryState' | 'fingerprintSha256'
    > & { fingerprintSha256?: string }
  ): TrustCertificateRecord => {
    const fingerprint = input.fingerprintSha256 ?? hexFingerprint(input.id)
    const remainingDays = computeRemainingDays(input.expiresAt, now)
    return {
      ...input,
      fingerprintSha256: fingerprint,
      remainingDays,
      expiryState: computeExpiryState(input.status, remainingDays),
      source: 'trust_api',
    }
  }

  const officialFingerprint = hexFingerprint('service-lasso-official')
  const acmeFingerprint = hexFingerprint('acme-analytics')
  const northwindFingerprint = hexFingerprint('northwind-tools')
  const legacyVendorFingerprint = hexFingerprint('legacy-vendor')
  const pendingVendorFingerprint = hexFingerprint('pending-vendor')
  const vaultRootFingerprint = hexFingerprint('vault-tls-root-ca')
  const vaultLeafFingerprint = hexFingerprint('vault-tls-leaf')
  const vaultLeafExpiringFingerprint = hexFingerprint('vault-tls-leaf-rotating')
  const vaultLeafExpiredFingerprint = hexFingerprint('vault-tls-leaf-old')

  const certificates: TrustCertificateRecord[] = [
    certificate({
      id: 'publisher-service-lasso-official',
      name: 'Service Lasso Official Publisher',
      publisherId: 'service-lasso',
      keyId: 'service-lasso-2026',
      kind: 'publisher',
      fingerprintSha256: officialFingerprint,
      scope: ['services/*', 'repos/service-lasso/*'],
      validFrom: dateAt(-300),
      expiresAt: dateAt(365),
      status: 'active',
      approvalMethod: 'pinned',
      builtIn: true,
    }),
    certificate({
      id: 'publisher-acme-active',
      name: 'Acme Analytics Signing Cert',
      publisherId: 'acme-analytics',
      keyId: 'acme-2026',
      kind: 'publisher',
      fingerprintSha256: acmeFingerprint,
      scope: ['repos/acme-analytics/*', 'services/echo-service'],
      validFrom: dateAt(-180),
      expiresAt: dateAt(180),
      status: 'active',
      approvalMethod: 'operator_approved',
    }),
    certificate({
      id: 'publisher-northwind-expiring',
      name: 'Northwind Tools Signing Cert',
      publisherId: 'northwind-tools',
      keyId: 'northwind-2025',
      kind: 'publisher',
      fingerprintSha256: northwindFingerprint,
      scope: ['repos/northwind-tools/*'],
      validFrom: dateAt(-340),
      expiresAt: dateAt(12),
      status: 'active',
      approvalMethod: 'operator_approved',
    }),
    certificate({
      id: 'publisher-pending-vendor',
      name: 'Pending Vendor Signing Cert',
      publisherId: 'pending-vendor',
      kind: 'publisher',
      fingerprintSha256: pendingVendorFingerprint,
      scope: ['repos/pending-vendor/*'],
      validFrom: dateAt(-10),
      expiresAt: dateAt(300),
      status: 'disabled',
      approvalMethod: 'awaiting_operator_approval',
    }),
    certificate({
      id: 'publisher-legacy-vendor-revoked',
      name: 'Legacy Vendor Signing Cert',
      publisherId: 'legacy-vendor',
      kind: 'publisher',
      fingerprintSha256: legacyVendorFingerprint,
      scope: ['repos/legacy-vendor/*'],
      validFrom: dateAt(-600),
      expiresAt: dateAt(90),
      status: 'revoked',
      approvalMethod: 'operator_approved',
    }),
    certificate({
      id: 'vault-tls-root-ca',
      name: 'Vault TLS Root CA',
      kind: 'vault_tls_ca',
      fingerprintSha256: vaultRootFingerprint,
      scope: ['vault.service-lasso.local', '*.vault.service-lasso.local'],
      validFrom: dateAt(-400),
      expiresAt: dateAt(800),
      status: 'active',
      approvalMethod: 'system_root',
      builtIn: true,
    }),
    certificate({
      id: 'vault-tls-leaf-valid',
      name: 'Vault TLS Leaf Cert',
      kind: 'vault_tls_leaf',
      fingerprintSha256: vaultLeafFingerprint,
      scope: ['vault.service-lasso.local'],
      validFrom: dateAt(-120),
      expiresAt: dateAt(60),
      status: 'active',
      approvalMethod: 'system_issued',
    }),
    certificate({
      id: 'vault-tls-leaf-expiring',
      name: 'Vault TLS Leaf Cert (Rotation Pending)',
      kind: 'vault_tls_leaf',
      fingerprintSha256: vaultLeafExpiringFingerprint,
      scope: ['vault-internal.service-lasso.local'],
      validFrom: dateAt(-81),
      expiresAt: dateAt(9),
      status: 'active',
      approvalMethod: 'system_issued',
    }),
    certificate({
      id: 'vault-tls-leaf-expired',
      name: 'Vault TLS Leaf Cert (Expired)',
      kind: 'vault_tls_leaf',
      fingerprintSha256: vaultLeafExpiredFingerprint,
      scope: ['vault-old.service-lasso.local'],
      validFrom: dateAt(-95),
      expiresAt: dateAt(-3),
      status: 'expired',
      approvalMethod: 'system_issued',
    }),
  ]

  const serviceApprovals: ServiceTrustApprovalRecord[] = [
    {
      serviceId: '@serviceadmin',
      serviceName: 'Service Admin UI',
      status: 'approved',
      publisherId: 'service-lasso',
      publisherName: 'Service Lasso',
      certificateId: 'publisher-service-lasso-official',
      fingerprintSha256: officialFingerprint,
      expiresAt: dateAt(365),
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
      fingerprintSha256: acmeFingerprint,
      expiresAt: dateAt(180),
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
      fingerprintSha256: northwindFingerprint,
      expiresAt: dateAt(12),
      allowInsecureExecution: true,
      allowInsecureUpdates: false,
      insecureReason: 'Temporary offline execution during migration.',
      insecureUpdatedBy: 'local-operator',
      insecureUpdatedAt: dateAt(-1),
    },
    {
      serviceId: 'broken-app',
      serviceName: 'Broken App',
      status: 'revoked',
      publisherId: 'legacy-vendor',
      publisherName: 'Legacy Vendor',
      certificateId: 'publisher-legacy-vendor-revoked',
      fingerprintSha256: legacyVendorFingerprint,
      expiresAt: dateAt(90),
      allowInsecureExecution: false,
      allowInsecureUpdates: false,
    },
    {
      serviceId: 'old-report',
      serviceName: 'Old Report Worker',
      status: 'expired',
      publisherId: 'acme-analytics',
      publisherName: 'Acme Analytics',
      certificateId: 'vault-tls-leaf-expired',
      fingerprintSha256: vaultLeafExpiredFingerprint,
      expiresAt: dateAt(-3),
      allowInsecureExecution: false,
      allowInsecureUpdates: false,
    },
  ]

  return {
    certificates,
    serviceApprovals,
    fallbackUsed: false,
  }
}

let trustStubState: TrustCertificatesSnapshot | null = null

function getTrustStubState(): TrustCertificatesSnapshot {
  if (!trustStubState) {
    trustStubState = createTrustCertificatesStubSnapshot(new Date())
  }
  return trustStubState
}

export function resetTrustStubStateForTests() {
  trustStubState = null
}

export async function fetchStubTrustCertificates(): Promise<TrustCertificatesSnapshot> {
  return structuredClone(getTrustStubState())
}

export async function approveStubServiceTrust(
  serviceId: string,
  payload?: { publisherId?: string; fingerprintSha256?: string }
): Promise<TrustCertificatesSnapshot> {
  const state = getTrustStubState()
  const approval = state.serviceApprovals.find(
    (entry) => entry.serviceId === serviceId
  )
  if (!approval) {
    throw new Error(`Service ${serviceId} was not found in trust approvals.`)
  }
  approval.status = 'approved'
  if (payload?.publisherId) {
    approval.publisherId = payload.publisherId
  }
  if (payload?.fingerprintSha256) {
    approval.fingerprintSha256 = normalizeFingerprint(payload.fingerprintSha256)
  }
  return structuredClone(state)
}

export async function revokeStubPublisherTrust(
  publisherId: string,
  _payload?: { reason?: string }
): Promise<TrustCertificatesSnapshot> {
  const state = getTrustStubState()
  const certificates = state.certificates.filter(
    (certificate) =>
      certificate.kind === 'publisher' &&
      certificate.publisherId === publisherId
  )
  if (certificates.length === 0) {
    throw new Error(`Publisher ${publisherId} was not found.`)
  }
  if (certificates.some((certificate) => certificate.builtIn)) {
    throw new Error('Built-in publisher certificates cannot be revoked.')
  }
  for (const certificate of certificates) {
    certificate.status = 'revoked'
  }
  for (const approval of state.serviceApprovals) {
    if (approval.publisherId === publisherId) {
      approval.status = 'revoked'
    }
  }
  return structuredClone(state)
}

export async function updateStubServiceInsecurePolicy(
  serviceId: string,
  payload: {
    allowInsecureExecution: boolean
    allowInsecureUpdates: boolean
    reason: string
  }
): Promise<TrustCertificatesSnapshot> {
  const enabling =
    payload.allowInsecureExecution || payload.allowInsecureUpdates
  if (enabling && payload.reason.trim().length === 0) {
    throw new Error(
      'An explicit reason is required to enable insecure overrides.'
    )
  }
  const state = getTrustStubState()
  const approval = state.serviceApprovals.find(
    (entry) => entry.serviceId === serviceId
  )
  if (!approval) {
    throw new Error(`Service ${serviceId} was not found in trust approvals.`)
  }
  approval.allowInsecureExecution = payload.allowInsecureExecution
  approval.allowInsecureUpdates = payload.allowInsecureUpdates
  approval.insecureReason = payload.reason.trim() || undefined
  approval.insecureUpdatedBy = 'local-operator'
  approval.insecureUpdatedAt = new Date().toISOString()
  if (enabling) {
    approval.status = 'insecure_override'
  } else if (approval.status === 'insecure_override') {
    approval.status = 'approved'
  }
  return structuredClone(state)
}
