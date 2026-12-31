import { ShieldAlert } from 'lucide-react'
import {
  computeRemainingDays,
  formatTruncatedFingerprint,
} from '@/lib/service-lasso-dashboard/trust'
import type { ServiceTrustApprovalRecord } from '@/lib/service-lasso-dashboard/types'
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
import { ServiceApprovalBadge } from '@/components/service-approval-status'
import { formatRemainingDays, formatTrustDate } from './trust-format'

function isInsecureActive(record: ServiceTrustApprovalRecord) {
  return (
    record.status === 'insecure_override' ||
    record.allowInsecureExecution ||
    record.allowInsecureUpdates
  )
}

export function ServiceApprovalsSection({
  serviceApprovals,
  pendingServiceId,
  onApprove,
  onConfigureInsecure,
}: {
  serviceApprovals: ServiceTrustApprovalRecord[]
  pendingServiceId?: string
  onApprove: (record: ServiceTrustApprovalRecord) => void
  onConfigureInsecure: (record: ServiceTrustApprovalRecord) => void
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Service Approval Status</CardTitle>
        <CardDescription>
          Per-service publisher trust, approval state, expiry, and persistent
          insecure override warnings.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className='overflow-hidden rounded-md border'>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Service</TableHead>
                <TableHead>Approval Status</TableHead>
                <TableHead>Publisher &amp; Fingerprint</TableHead>
                <TableHead>Expiry</TableHead>
                <TableHead>Insecure Policy</TableHead>
                <TableHead>Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {serviceApprovals.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={6}
                    className='text-sm text-muted-foreground'
                  >
                    No service trust approvals have been reported.
                  </TableCell>
                </TableRow>
              ) : (
                serviceApprovals.map((record) => {
                  const insecureActive = isInsecureActive(record)
                  const remainingDays = record.expiresAt
                    ? computeRemainingDays(record.expiresAt)
                    : null
                  const isPending = record.serviceId === pendingServiceId

                  return (
                    <TableRow key={record.serviceId}>
                      <TableCell className='min-w-[180px] align-top'>
                        <div className='font-medium'>{record.serviceName}</div>
                        <div className='font-mono text-xs text-muted-foreground'>
                          {record.serviceId}
                        </div>
                      </TableCell>
                      <TableCell className='align-top'>
                        <ServiceApprovalBadge
                          status={record.status}
                          allowInsecureExecution={record.allowInsecureExecution}
                          allowInsecureUpdates={record.allowInsecureUpdates}
                          reason={record.insecureReason}
                          showApproved
                        />
                      </TableCell>
                      <TableCell className='min-w-[220px] align-top'>
                        <div className='space-y-1'>
                          <div className='font-medium'>
                            {record.publisherName ??
                              record.publisherId ??
                              'Unknown publisher'}
                          </div>
                          {record.publisherId && record.publisherName ? (
                            <div className='text-xs text-muted-foreground'>
                              {record.publisherId}
                            </div>
                          ) : null}
                          {record.fingerprintSha256 ? (
                            <div
                              className='font-mono text-xs break-all text-muted-foreground'
                              title={record.fingerprintSha256}
                            >
                              {formatTruncatedFingerprint(
                                record.fingerprintSha256
                              )}
                            </div>
                          ) : (
                            <div className='text-xs text-muted-foreground'>
                              Fingerprint unavailable
                            </div>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className='min-w-[150px] align-top'>
                        {record.expiresAt ? (
                          <div className='space-y-1'>
                            <div>{formatTrustDate(record.expiresAt)}</div>
                            {remainingDays !== null ? (
                              <div className='text-xs text-muted-foreground'>
                                {formatRemainingDays(remainingDays)}
                              </div>
                            ) : null}
                          </div>
                        ) : (
                          <span className='text-sm text-muted-foreground'>
                            —
                          </span>
                        )}
                      </TableCell>
                      <TableCell className='min-w-[200px] align-top'>
                        {insecureActive ? (
                          <div className='space-y-1 text-sm'>
                            <div className='flex items-center gap-1 font-medium text-destructive'>
                              <ShieldAlert className='size-3.5' />
                              Insecure override active
                            </div>
                            <div className='flex flex-wrap gap-1'>
                              <Badge
                                variant={
                                  record.allowInsecureExecution
                                    ? 'destructive'
                                    : 'outline'
                                }
                              >
                                Execution{' '}
                                {record.allowInsecureExecution
                                  ? 'enabled'
                                  : 'disabled'}
                              </Badge>
                              <Badge
                                variant={
                                  record.allowInsecureUpdates
                                    ? 'destructive'
                                    : 'outline'
                                }
                              >
                                Updates{' '}
                                {record.allowInsecureUpdates
                                  ? 'enabled'
                                  : 'disabled'}
                              </Badge>
                            </div>
                            <div className='text-xs text-muted-foreground'>
                              Reason:{' '}
                              {record.insecureReason ?? 'No reason recorded'}
                            </div>
                          </div>
                        ) : (
                          <span className='text-sm text-muted-foreground'>
                            —
                          </span>
                        )}
                      </TableCell>
                      <TableCell className='align-top'>
                        <div className='flex flex-wrap gap-2'>
                          {record.status === 'awaiting_approval' ? (
                            <Button
                              type='button'
                              size='sm'
                              disabled={isPending}
                              aria-label={`Approve ${record.serviceName}`}
                              onClick={() => onApprove(record)}
                            >
                              Approve
                            </Button>
                          ) : null}
                          <Button
                            type='button'
                            size='sm'
                            variant='outline'
                            disabled={isPending}
                            aria-label={`Insecure overrides for ${record.serviceName}`}
                            onClick={() => onConfigureInsecure(record)}
                          >
                            Insecure overrides
                          </Button>
                        </div>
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
