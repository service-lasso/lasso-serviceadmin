import { useState } from 'react'
import { Check, Copy, ShieldOff } from 'lucide-react'
import { formatTruncatedFingerprint } from '@/lib/service-lasso-dashboard/trust'
import type {
  TrustCertificateKind,
  TrustCertificateRecord,
  TrustExpiryState,
} from '@/lib/service-lasso-dashboard/types'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { formatRemainingDays, formatTrustDate } from './trust-format'

type KindFilter = 'all' | 'publishers' | 'vault-tls'
type StatusFilter = 'all' | 'awaiting_approval' | 'expiring_expired' | 'revoked'

const kindLabels: Record<TrustCertificateKind, string> = {
  publisher: 'Publisher',
  vault_tls_ca: 'Vault TLS CA',
  vault_tls_leaf: 'Vault TLS Leaf',
}

function ExpiryBadge({ expiryState }: { expiryState: TrustExpiryState }) {
  if (expiryState === 'expired') {
    return <Badge variant='destructive'>Expired</Badge>
  }
  if (expiryState === 'expiring_soon') {
    return (
      <Badge className='bg-amber-600 hover:bg-amber-600'>Expiring Soon</Badge>
    )
  }
  return <Badge className='bg-emerald-600 hover:bg-emerald-600'>Valid</Badge>
}

function CertificateStatusBadge({
  certificate,
}: {
  certificate: TrustCertificateRecord
}) {
  if (certificate.status === 'revoked') {
    return (
      <div className='flex flex-wrap gap-1'>
        <Badge variant='destructive'>Revoked</Badge>
        <Badge variant='destructive'>Blocked</Badge>
      </div>
    )
  }
  if (certificate.status === 'expired') {
    return (
      <div className='flex flex-wrap gap-1'>
        <Badge variant='destructive'>Expired</Badge>
        <Badge variant='destructive'>Blocked</Badge>
      </div>
    )
  }
  if (certificate.status === 'disabled') {
    return <Badge variant='secondary'>Disabled</Badge>
  }
  return <Badge className='bg-emerald-600 hover:bg-emerald-600'>Active</Badge>
}

function FingerprintCell({
  fingerprint,
  name,
}: {
  fingerprint: string
  name: string
}) {
  const [showFull, setShowFull] = useState(false)
  const [copied, setCopied] = useState(false)

  const copyFingerprint = async () => {
    try {
      await navigator.clipboard?.writeText(fingerprint)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }

  return (
    <div className='space-y-2'>
      <div className='font-mono text-xs break-all'>
        {showFull ? fingerprint : formatTruncatedFingerprint(fingerprint)}
      </div>
      <div className='flex flex-wrap gap-2'>
        <Button
          type='button'
          size='sm'
          variant='outline'
          aria-label={`Copy fingerprint for ${name}`}
          onClick={() => void copyFingerprint()}
        >
          {copied ? (
            <Check className='size-3.5' />
          ) : (
            <Copy className='size-3.5' />
          )}
          {copied ? 'Copied' : 'Copy'}
        </Button>
        <Button
          type='button'
          size='sm'
          variant='outline'
          aria-label={`${showFull ? 'Hide' : 'Show'} full fingerprint for ${name}`}
          onClick={() => setShowFull((current) => !current)}
        >
          {showFull ? 'Hide full' : 'Show full'}
        </Button>
      </div>
    </div>
  )
}

function matchesCertificateStatus(
  certificate: TrustCertificateRecord,
  filter: StatusFilter
) {
  if (filter === 'all') return true
  if (filter === 'revoked') return certificate.status === 'revoked'
  if (filter === 'expiring_expired') {
    return (
      certificate.expiryState === 'expiring_soon' ||
      certificate.expiryState === 'expired' ||
      certificate.status === 'expired'
    )
  }
  const method = certificate.approvalMethod.toLowerCase()
  return (
    certificate.status === 'disabled' ||
    method.includes('await') ||
    method.includes('pending') ||
    method.includes('unapproved')
  )
}

export function CertificatesSection({
  certificates,
  pendingPublisherId,
  onRevoke,
}: {
  certificates: TrustCertificateRecord[]
  pendingPublisherId?: string
  onRevoke: (certificate: TrustCertificateRecord) => void
}) {
  const [kindFilter, setKindFilter] = useState<KindFilter>('all')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')

  const filtered = certificates.filter((certificate) => {
    const matchesKind =
      kindFilter === 'all' ||
      (kindFilter === 'publishers' && certificate.kind === 'publisher') ||
      (kindFilter === 'vault-tls' && certificate.kind !== 'publisher')
    return matchesKind && matchesCertificateStatus(certificate, statusFilter)
  })

  const statusFilters: Array<{ value: StatusFilter; label: string }> = [
    { value: 'all', label: 'All' },
    { value: 'awaiting_approval', label: 'Awaiting Approval' },
    { value: 'expiring_expired', label: 'Expiring / Expired' },
    { value: 'revoked', label: 'Revoked' },
  ]

  return (
    <Card>
      <CardHeader>
        <CardTitle>Publisher and Vault TLS Certificates</CardTitle>
        <CardDescription>
          Publisher signing certificates and Vault TLS Root CA / leaf
          certificates with expiry tracking and trust actions.
        </CardDescription>
      </CardHeader>
      <CardContent className='space-y-4'>
        <Tabs
          value={kindFilter}
          onValueChange={(value) => {
            if (
              value === 'all' ||
              value === 'publishers' ||
              value === 'vault-tls'
            ) {
              setKindFilter(value)
            }
          }}
        >
          <TabsList>
            <TabsTrigger value='all'>All</TabsTrigger>
            <TabsTrigger value='publishers'>Publishers</TabsTrigger>
            <TabsTrigger value='vault-tls'>Vault TLS</TabsTrigger>
          </TabsList>
        </Tabs>

        <div
          className='flex flex-wrap gap-2'
          aria-label='Certificate status filters'
        >
          {statusFilters.map((filter) => (
            <Button
              key={filter.value}
              type='button'
              size='sm'
              variant={statusFilter === filter.value ? 'default' : 'outline'}
              aria-pressed={statusFilter === filter.value}
              onClick={() => setStatusFilter(filter.value)}
            >
              {filter.label}
            </Button>
          ))}
        </div>

        <div className='overflow-hidden rounded-md border'>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name / Publisher</TableHead>
                <TableHead>Kind</TableHead>
                <TableHead>SHA-256 Fingerprint</TableHead>
                <TableHead>Scope</TableHead>
                <TableHead>Expiry Date &amp; Remaining</TableHead>
                <TableHead>Trust Status</TableHead>
                <TableHead>Approval Method</TableHead>
                <TableHead>Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={8}
                    className='text-sm text-muted-foreground'
                  >
                    No certificates match these filters.
                  </TableCell>
                </TableRow>
              ) : (
                filtered.map((certificate) => {
                  const canRevoke =
                    certificate.kind === 'publisher' &&
                    certificate.status === 'active' &&
                    !certificate.builtIn &&
                    Boolean(certificate.publisherId)
                  const isPending =
                    certificate.publisherId === pendingPublisherId

                  return (
                    <TableRow key={certificate.id}>
                      <TableCell className='min-w-[220px] align-top'>
                        <div className='space-y-1'>
                          <div className='font-medium'>{certificate.name}</div>
                          <div className='text-sm text-muted-foreground'>
                            {certificate.publisherId ??
                              kindLabels[certificate.kind]}
                          </div>
                          <div className='flex flex-wrap gap-1'>
                            {certificate.builtIn ? (
                              <Badge variant='secondary'>Built-in</Badge>
                            ) : null}
                            {certificate.keyId ? (
                              <Badge variant='outline'>
                                {certificate.keyId}
                              </Badge>
                            ) : null}
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className='align-top'>
                        {kindLabels[certificate.kind]}
                      </TableCell>
                      <TableCell className='min-w-[240px] align-top'>
                        <FingerprintCell
                          fingerprint={certificate.fingerprintSha256}
                          name={certificate.name}
                        />
                      </TableCell>
                      <TableCell className='min-w-[180px] align-top'>
                        <div className='flex max-w-[260px] flex-wrap gap-1'>
                          {certificate.scope.length > 0 ? (
                            certificate.scope.map((scope) => (
                              <Badge key={scope} variant='outline'>
                                {scope}
                              </Badge>
                            ))
                          ) : (
                            <span className='text-sm text-muted-foreground'>
                              —
                            </span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className='min-w-[180px] align-top'>
                        <div className='space-y-1'>
                          <div>{formatTrustDate(certificate.expiresAt)}</div>
                          <div className='text-xs text-muted-foreground'>
                            {formatRemainingDays(certificate.remainingDays)}
                          </div>
                          <ExpiryBadge expiryState={certificate.expiryState} />
                        </div>
                      </TableCell>
                      <TableCell className='align-top'>
                        <CertificateStatusBadge certificate={certificate} />
                      </TableCell>
                      <TableCell className='align-top'>
                        {certificate.approvalMethod}
                      </TableCell>
                      <TableCell className='align-top'>
                        {canRevoke ? (
                          <Button
                            type='button'
                            size='sm'
                            variant='destructive'
                            disabled={isPending}
                            aria-label={`Revoke ${certificate.name}`}
                            onClick={() => onRevoke(certificate)}
                          >
                            <ShieldOff className='size-3.5' />
                            Revoke
                          </Button>
                        ) : (
                          <span className='text-xs text-muted-foreground'>
                            {certificate.builtIn ? 'Protected' : '—'}
                          </span>
                        )}
                      </TableCell>
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  )
}
