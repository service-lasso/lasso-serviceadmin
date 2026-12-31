import { AlertTriangle, ShieldAlert } from 'lucide-react'
import type {
  ServiceApprovalStatus,
  ServiceTrustSummary,
} from '@/lib/service-lasso-dashboard/types'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'

export function serviceTrustNeedsAttention(
  trust?: Pick<
    ServiceTrustSummary,
    'approvalStatus' | 'allowInsecureExecution' | 'allowInsecureUpdates'
  >
): boolean {
  if (!trust) return false
  if (trust.allowInsecureExecution || trust.allowInsecureUpdates) return true
  return (
    trust.approvalStatus === 'awaiting_approval' ||
    trust.approvalStatus === 'insecure_override' ||
    trust.approvalStatus === 'revoked' ||
    trust.approvalStatus === 'expired'
  )
}

export function ServiceApprovalBadge({
  status,
  allowInsecureExecution = false,
  allowInsecureUpdates = false,
  showApproved = false,
  reason,
  className,
}: {
  status?: ServiceApprovalStatus
  allowInsecureExecution?: boolean
  allowInsecureUpdates?: boolean
  showApproved?: boolean
  reason?: string
  className?: string
}) {
  const insecure =
    status === 'insecure_override' ||
    allowInsecureExecution ||
    allowInsecureUpdates
  const badges: React.ReactNode[] = []

  if (status === 'awaiting_approval') {
    badges.push(
      <Badge
        key='awaiting-approval'
        className='bg-amber-600 hover:bg-amber-600'
      >
        <AlertTriangle className='size-3' />
        Awaiting Approval
      </Badge>
    )
  } else if (status === 'revoked') {
    badges.push(
      <Badge key='revoked' variant='destructive'>
        Revoked
      </Badge>
    )
  } else if (status === 'expired') {
    badges.push(
      <Badge key='expired' variant='destructive'>
        Expired
      </Badge>
    )
  } else if (status === 'approved' && showApproved) {
    badges.push(
      <Badge key='approved' className='bg-emerald-600 hover:bg-emerald-600'>
        Approved
      </Badge>
    )
  }

  if (insecure) {
    badges.push(
      <Badge
        key='insecure'
        variant='destructive'
        title={
          reason?.trim()
            ? `Insecure override active: ${reason.trim()}`
            : 'Insecure override active'
        }
      >
        <ShieldAlert className='size-3' />
        Insecure
      </Badge>
    )
  }

  if (badges.length === 0) return null

  return (
    <div
      className={cn('flex flex-wrap items-center gap-1', className)}
      data-slot='service-approval-badge'
    >
      {badges}
    </div>
  )
}
