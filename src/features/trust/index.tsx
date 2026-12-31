import { useState } from 'react'
import { AlertTriangle, Info, RefreshCw, ShieldCheck } from 'lucide-react'
import { usePageMetadata } from '@/lib/page-metadata'
import {
  useApproveServiceTrust,
  useRevokePublisherTrust,
  useTrustCertificates,
  useUpdateServiceInsecurePolicy,
} from '@/lib/service-lasso-dashboard/hooks'
import type {
  ServiceTrustApprovalRecord,
  TrustCertificateRecord,
} from '@/lib/service-lasso-dashboard/types'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { ConfigDrawer } from '@/components/config-drawer'
import { Header } from '@/components/layout/header'
import { Main } from '@/components/layout/main'
import { ProfileDropdown } from '@/components/profile-dropdown'
import { Search } from '@/components/search'
import { ThemeSwitch } from '@/components/theme-switch'
import { CertificatesSection } from './certificates-section'
import { ServiceApprovalsSection } from './service-approvals-section'
import { formatTrustDate } from './trust-format'

function errorMessage(error: unknown, fallback: string) {
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message.trim()
  }
  return fallback
}

function TrustLoading() {
  return (
    <Card>
      <CardHeader>
        <Skeleton className='h-6 w-48' />
        <Skeleton className='h-4 w-96' />
      </CardHeader>
      <CardContent>
        <Skeleton className='h-[460px] w-full' />
      </CardContent>
    </Card>
  )
}

export function Trust() {
  usePageMetadata({
    title: 'Service Admin - Trust & Certificates',
    description:
      'Service Admin publisher certificates, Vault TLS certificates, expiry tracking, and service approval status.',
  })

  const trustQuery = useTrustCertificates()
  const approveMutation = useApproveServiceTrust()
  const revokeMutation = useRevokePublisherTrust()
  const insecureMutation = useUpdateServiceInsecurePolicy()

  const [mutationError, setMutationError] = useState<string | null>(null)
  const [approveTarget, setApproveTarget] =
    useState<ServiceTrustApprovalRecord | null>(null)
  const [revokeTarget, setRevokeTarget] =
    useState<TrustCertificateRecord | null>(null)
  const [revokeReason, setRevokeReason] = useState('')
  const [overrideTarget, setOverrideTarget] =
    useState<ServiceTrustApprovalRecord | null>(null)
  const [allowInsecureExecution, setAllowInsecureExecution] = useState(false)
  const [allowInsecureUpdates, setAllowInsecureUpdates] = useState(false)
  const [overrideReason, setOverrideReason] = useState('')
  const [overrideValidation, setOverrideValidation] = useState<string | null>(
    null
  )

  const pendingPublisherId = revokeMutation.isPending
    ? revokeMutation.variables?.publisherId
    : undefined
  const pendingServiceId = approveMutation.isPending
    ? approveMutation.variables?.serviceId
    : insecureMutation.isPending
      ? insecureMutation.variables?.serviceId
      : undefined

  const openRevokeDialog = (certificate: TrustCertificateRecord) => {
    setRevokeReason('')
    setRevokeTarget(certificate)
  }

  const confirmApprove = async () => {
    const target = approveTarget
    if (!target) return
    if (!target.publisherId || !target.fingerprintSha256) {
      setApproveTarget(null)
      setMutationError(
        'Publisher identity or fingerprint is unavailable. Trust was not changed.'
      )
      return
    }
    setMutationError(null)
    try {
      await approveMutation.mutateAsync({
        serviceId: target.serviceId,
        publisherId: target.publisherId,
        fingerprintSha256: target.fingerprintSha256,
      })
      setApproveTarget(null)
    } catch (error) {
      setApproveTarget(null)
      setMutationError(errorMessage(error, 'Service trust approval failed.'))
    }
  }

  const confirmRevoke = async () => {
    const target = revokeTarget
    if (!target) return
    if (!target.publisherId) {
      setRevokeTarget(null)
      setMutationError(
        'Publisher id is unavailable for this certificate. Trust was not changed.'
      )
      return
    }
    setMutationError(null)
    try {
      await revokeMutation.mutateAsync({
        publisherId: target.publisherId,
        reason: revokeReason.trim() || undefined,
      })
      setRevokeTarget(null)
    } catch (error) {
      setRevokeTarget(null)
      setMutationError(
        errorMessage(error, 'Publisher trust revocation failed.')
      )
    }
  }

  const openOverrideDialog = (record: ServiceTrustApprovalRecord) => {
    setOverrideTarget(record)
    setAllowInsecureExecution(record.allowInsecureExecution)
    setAllowInsecureUpdates(record.allowInsecureUpdates)
    setOverrideReason(record.insecureReason ?? '')
    setOverrideValidation(null)
  }

  const saveOverrides = async () => {
    const target = overrideTarget
    if (!target) return
    const enabling = allowInsecureExecution || allowInsecureUpdates
    const trimmedReason = overrideReason.trim()
    if (enabling && trimmedReason.length === 0) {
      setOverrideValidation(
        'A reason is required to enable insecure overrides.'
      )
      return
    }
    setOverrideValidation(null)
    setMutationError(null)
    try {
      await insecureMutation.mutateAsync({
        serviceId: target.serviceId,
        allowInsecureExecution,
        allowInsecureUpdates,
        reason: trimmedReason,
      })
      setOverrideTarget(null)
    } catch (error) {
      setOverrideTarget(null)
      setMutationError(errorMessage(error, 'Insecure override update failed.'))
    }
  }

  const queryErrorMessage = trustQuery.isError
    ? errorMessage(trustQuery.error, 'Service Lasso trust API is unavailable.')
    : null

  return (
    <>
      <Header fixed>
        <Search />
        <div className='ms-auto flex items-center space-x-4'>
          <ThemeSwitch />
          <ConfigDrawer />
          <ProfileDropdown />
        </div>
      </Header>

      <Main className='flex flex-1 flex-col gap-4 sm:gap-6'>
        <div className='flex flex-wrap items-end justify-between gap-2'>
          <div>
            <h2 className='flex items-center gap-2 text-2xl font-bold tracking-tight'>
              <ShieldCheck className='size-6' />
              Trust &amp; Certificates
            </h2>
            <p className='text-muted-foreground'>
              Publisher signing certificates, Vault TLS certificates, expiry
              tracking, and service approval status.
            </p>
          </div>
          <Button
            type='button'
            variant='outline'
            size='sm'
            disabled={trustQuery.isFetching}
            onClick={() => void trustQuery.refetch()}
          >
            <RefreshCw className='size-4' />
            Refresh
          </Button>
        </div>

        {mutationError ? (
          <Alert variant='destructive'>
            <AlertTriangle className='size-4' />
            <AlertTitle>Trust action failed</AlertTitle>
            <AlertDescription>
              <div className='space-y-2'>
                <p>
                  {mutationError} No trust changes were applied. Check Core logs
                  and retry.
                </p>
                <Button
                  type='button'
                  variant='outline'
                  size='sm'
                  onClick={() => setMutationError(null)}
                >
                  Dismiss
                </Button>
              </div>
            </AlertDescription>
          </Alert>
        ) : null}

        {trustQuery.isLoading ? (
          <TrustLoading />
        ) : queryErrorMessage ? (
          <Alert variant='destructive'>
            <AlertTriangle className='size-4' />
            <AlertTitle>Trust &amp; Certificates unavailable</AlertTitle>
            <AlertDescription>
              <div className='space-y-2'>
                <p>{queryErrorMessage}</p>
                <p>Verify the Core trust API is reachable and retry.</p>
                <Button
                  type='button'
                  variant='outline'
                  size='sm'
                  disabled={trustQuery.isFetching}
                  onClick={() => void trustQuery.refetch()}
                >
                  <RefreshCw className='size-4' />
                  Retry
                </Button>
              </div>
            </AlertDescription>
          </Alert>
        ) : trustQuery.data ? (
          <>
            {trustQuery.data.fallbackUsed ? (
              <Alert>
                <Info className='size-4' />
                <AlertTitle>Legacy certificates API in use</AlertTitle>
                <AlertDescription>
                  {trustQuery.data.fallbackReason ??
                    'Core does not expose /api/v1/trust/certificates; showing legacy /api/operator/v2/certificates data.'}
                </AlertDescription>
              </Alert>
            ) : null}

            {trustQuery.data.legacyPublicCertificates ? (
              <section aria-label='Legacy certificate inventory'>
                <h2>Legacy certificate inventory</h2>
                {trustQuery.data.legacyPublicCertificates.length === 0 ? (
                  <p>No certificates reported.</p>
                ) : (
                  trustQuery.data.legacyPublicCertificates.map((row, index) => (
                    <p key={index}>
                      {row.kind} — {row.status} —{' '}
                      {row.days === null
                        ? 'Days unavailable'
                        : `${row.days} days`}{' '}
                      — {row.algorithm ?? 'Algorithm unavailable'}
                    </p>
                  ))
                )}
              </section>
            ) : null}
            {!trustQuery.data.fallbackUsed ? (
              <CertificatesSection
                certificates={trustQuery.data.certificates}
                pendingPublisherId={pendingPublisherId}
                onRevoke={openRevokeDialog}
              />
            ) : null}

            <ServiceApprovalsSection
              serviceApprovals={trustQuery.data.serviceApprovals}
              pendingServiceId={pendingServiceId}
              onApprove={setApproveTarget}
              onConfigureInsecure={openOverrideDialog}
            />
          </>
        ) : null}
      </Main>

      <Dialog
        open={Boolean(approveTarget)}
        onOpenChange={(open) => {
          if (!open) setApproveTarget(null)
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Approve service trust</DialogTitle>
            <DialogDescription>
              Review the publisher certificate details before approving this
              service.
            </DialogDescription>
          </DialogHeader>
          {approveTarget ? (
            <div className='space-y-2 text-sm'>
              <div>
                <span className='text-muted-foreground'>Service: </span>
                <span className='font-medium'>{approveTarget.serviceName}</span>
              </div>
              <div>
                <span className='text-muted-foreground'>Publisher: </span>
                <span className='font-medium'>
                  {approveTarget.publisherName ??
                    approveTarget.publisherId ??
                    'Unknown publisher'}
                </span>
              </div>
              <div>
                <span className='text-muted-foreground'>
                  SHA-256 Fingerprint:{' '}
                </span>
                <span className='font-mono text-xs break-all'>
                  {approveTarget.fingerprintSha256 ?? 'Unavailable'}
                </span>
              </div>
              <div>
                <span className='text-muted-foreground'>Expiry Date: </span>
                <span className='font-medium'>
                  {formatTrustDate(approveTarget.expiresAt)}
                </span>
              </div>
            </div>
          ) : null}
          <DialogFooter>
            <Button
              type='button'
              variant='outline'
              onClick={() => setApproveTarget(null)}
            >
              Cancel
            </Button>
            <Button
              type='button'
              disabled={approveMutation.isPending}
              onClick={() => void confirmApprove()}
            >
              {approveMutation.isPending ? 'Approving...' : 'Approve service'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(revokeTarget)}
        onOpenChange={(open) => {
          if (!open) setRevokeTarget(null)
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Revoke publisher trust</DialogTitle>
            <DialogDescription>
              Revoke trust for{' '}
              {revokeTarget
                ? `${revokeTarget.name} (${revokeTarget.publisherId ?? revokeTarget.id})`
                : 'this publisher'}
              ? Services signed by this publisher will no longer be trusted.
            </DialogDescription>
          </DialogHeader>
          <div className='space-y-2'>
            <Label htmlFor='trust-revoke-reason'>Revocation reason</Label>
            <Input
              id='trust-revoke-reason'
              value={revokeReason}
              onChange={(event) => setRevokeReason(event.target.value)}
              placeholder='Optional reason for revoking this publisher'
            />
          </div>
          <DialogFooter>
            <Button
              type='button'
              variant='outline'
              onClick={() => setRevokeTarget(null)}
            >
              Cancel
            </Button>
            <Button
              type='button'
              variant='destructive'
              disabled={revokeMutation.isPending}
              onClick={() => void confirmRevoke()}
            >
              {revokeMutation.isPending ? 'Revoking...' : 'Revoke certificate'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(overrideTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setOverrideTarget(null)
            setOverrideValidation(null)
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Insecure overrides</DialogTitle>
            <DialogDescription>
              Configure persistent insecure execution or update overrides for{' '}
              {overrideTarget?.serviceName ?? 'this service'}. An explicit
              reason is required whenever an override is enabled.
            </DialogDescription>
          </DialogHeader>
          <div className='space-y-4'>
            <div className='flex items-center justify-between gap-3 rounded-md border p-3'>
              <div className='space-y-1'>
                <Label htmlFor='trust-allow-insecure-execution'>
                  Allow insecure execution
                </Label>
                <p className='text-xs text-muted-foreground'>
                  Run the service even when its publisher trust is not valid.
                </p>
              </div>
              <Switch
                id='trust-allow-insecure-execution'
                aria-label='Allow insecure execution'
                checked={allowInsecureExecution}
                onCheckedChange={setAllowInsecureExecution}
              />
            </div>
            <div className='flex items-center justify-between gap-3 rounded-md border p-3'>
              <div className='space-y-1'>
                <Label htmlFor='trust-allow-insecure-updates'>
                  Allow insecure updates
                </Label>
                <p className='text-xs text-muted-foreground'>
                  Allow updates from an unapproved or expired publisher.
                </p>
              </div>
              <Switch
                id='trust-allow-insecure-updates'
                aria-label='Allow insecure updates'
                checked={allowInsecureUpdates}
                onCheckedChange={setAllowInsecureUpdates}
              />
            </div>
            <div className='space-y-2'>
              <Label htmlFor='trust-insecure-reason'>
                Insecure override reason
              </Label>
              <Input
                id='trust-insecure-reason'
                value={overrideReason}
                aria-invalid={Boolean(overrideValidation)}
                onChange={(event) => setOverrideReason(event.target.value)}
                placeholder='Explain why this service must use an insecure override'
              />
              {overrideValidation ? (
                <p role='alert' className='text-sm text-destructive'>
                  {overrideValidation}
                </p>
              ) : null}
            </div>
          </div>
          <DialogFooter>
            <Button
              type='button'
              variant='outline'
              onClick={() => {
                setOverrideTarget(null)
                setOverrideValidation(null)
              }}
            >
              Cancel
            </Button>
            <Button
              type='button'
              disabled={insecureMutation.isPending}
              onClick={() => void saveOverrides()}
            >
              {insecureMutation.isPending ? 'Saving...' : 'Save overrides'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}

export { Trust as TrustPage }
export default Trust
