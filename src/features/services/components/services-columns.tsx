/* eslint-disable react-refresh/only-export-components */
import { Link } from '@tanstack/react-router'
import { type ColumnDef } from '@tanstack/react-table'
import {
  ExternalLink,
  Play,
  RotateCcw,
  Search,
  ScrollText,
  Square,
} from 'lucide-react'
import { renderServiceLinkUrl } from '@/lib/service-lasso-dashboard/access-host-urls'
import { lifecycleActionButtonClass } from '@/lib/service-lasso-dashboard/action-styles'
import { useServiceLifecycleAction } from '@/lib/service-lasso-dashboard/hooks'
import {
  hasLifecycleAction,
  isLifecycleActionEnabled,
} from '@/lib/service-lasso-dashboard/lifecycle-actions'
import {
  type DashboardService,
  type ServiceAction,
} from '@/lib/service-lasso-dashboard/types'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { DataTableColumnHeader } from '@/components/data-table'
import { LongText } from '@/components/long-text'
import {
  ServiceApprovalBadge,
  serviceTrustNeedsAttention,
} from '@/components/service-approval-status'
import { ServiceLifecycleActionButton } from '@/components/service-lifecycle-action-button'
import {
  getServiceRecoveryDescription,
  ServiceRecoveryBadge,
} from '@/components/service-recovery-status'
import {
  getServiceUpdateDescription,
  ServiceUpdateBadge,
} from '@/components/service-update-status'
import { DataTableRowActions } from './data-table-row-actions'
import { FavoriteToggle } from './favorite-toggle'

function renderStatusBadge(status: DashboardService['status']) {
  if (status === 'running') {
    return (
      <Badge className='bg-emerald-600 hover:bg-emerald-600'>Running</Badge>
    )
  }

  if (status === 'available') {
    return <Badge className='bg-sky-600 hover:bg-sky-600'>Available</Badge>
  }

  if (status === 'degraded') {
    return <Badge variant='secondary'>Degraded</Badge>
  }

  return <Badge variant='outline'>Stopped</Badge>
}

function FavoriteCell({ service }: { service: DashboardService }) {
  return (
    <FavoriteToggle
      service={service}
      className='inline-flex items-center rounded-md border p-2 hover:bg-accent/40 disabled:cursor-not-allowed disabled:opacity-50'
    />
  )
}

export { hasLifecycleAction, isLifecycleActionEnabled }

export function ServiceLifecycleControls({
  service,
}: {
  service: DashboardService
}) {
  const lifecycleAction = useServiceLifecycleAction()
  const canStart = hasLifecycleAction(service, 'start')
  const canStop = hasLifecycleAction(service, 'stop')
  const canRestart = hasLifecycleAction(service, 'restart')

  const actionFor = (kind: 'start' | 'stop' | 'restart') =>
    service.actions.find((action) => action.kind === kind) as
      ServiceAction | undefined
  const startAction = actionFor('start')
  const stopAction = actionFor('stop')
  const restartAction = actionFor('restart')

  if (!canStart && !canStop && !canRestart) {
    return (
      <Badge
        variant='outline'
        title='Provider services are installed/configured but are not daemon-started'
      >
        Provider
      </Badge>
    )
  }

  return (
    <div className='flex items-center gap-1'>
      {canStart && startAction ? (
        <ServiceLifecycleActionButton
          action={startAction}
          mutation={lifecycleAction}
          service={service}
          size='icon'
          className={lifecycleActionButtonClass('start', 'size-8')}
          ariaLabel={`Start ${service.name}`}
          stopPropagation
        >
          <Play className='size-3.5' />
        </ServiceLifecycleActionButton>
      ) : null}
      {canStop && stopAction ? (
        <ServiceLifecycleActionButton
          action={stopAction}
          mutation={lifecycleAction}
          service={service}
          size='icon'
          className={lifecycleActionButtonClass('stop', 'size-8')}
          ariaLabel={`Stop ${service.name}`}
          stopPropagation
        >
          <Square className='size-3.5' />
        </ServiceLifecycleActionButton>
      ) : null}
      {canRestart && restartAction ? (
        <ServiceLifecycleActionButton
          action={restartAction}
          mutation={lifecycleAction}
          service={service}
          size='icon'
          className={lifecycleActionButtonClass('restart', 'size-8')}
          ariaLabel={`Restart ${service.name}`}
          stopPropagation
        >
          <RotateCcw className='size-3.5' />
        </ServiceLifecycleActionButton>
      ) : null}
    </div>
  )
}

const statusSortRank: Record<DashboardService['status'], number> = {
  degraded: 0,
  stopped: 1,
  available: 2,
  running: 3,
}

export const servicesColumns: ColumnDef<DashboardService>[] = [
  {
    accessorKey: 'name',
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title='Service' />
    ),
    cell: ({ row }) => {
      const service = row.original
      return (
        <div className='flex min-w-0 flex-col gap-1'>
          <Link
            to='/services/$serviceId'
            params={{ serviceId: service.id }}
            className='truncate font-medium hover:underline'
          >
            {service.name}
          </Link>
          <LongText className='max-w-[280px] text-xs text-muted-foreground'>
            {service.note}
          </LongText>
          {serviceTrustNeedsAttention(service.trust) ? (
            <ServiceApprovalBadge
              status={service.trust?.approvalStatus}
              allowInsecureExecution={service.trust?.allowInsecureExecution}
              allowInsecureUpdates={service.trust?.allowInsecureUpdates}
              reason={service.trust?.insecureReason}
            />
          ) : null}
        </div>
      )
    },
    enableHiding: false,
  },
  {
    accessorKey: 'status',
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title='Status' />
    ),
    cell: ({ row }) => renderStatusBadge(row.original.status),
    filterFn: (row, id, value) => value.includes(row.getValue(id)),
    sortingFn: (rowA, rowB, columnId) => {
      const left =
        statusSortRank[rowA.getValue(columnId) as DashboardService['status']]
      const right =
        statusSortRank[rowB.getValue(columnId) as DashboardService['status']]
      return left - right
    },
  },
  {
    id: 'updates',
    accessorFn: (row) => row.updates?.state ?? 'unknown',
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title='Updates' />
    ),
    cell: ({ row }) => {
      const service = row.original
      return (
        <div className='flex max-w-[220px] flex-col gap-1'>
          <ServiceUpdateBadge updates={service.updates} />
          <span className='line-clamp-2 text-xs text-muted-foreground'>
            {getServiceUpdateDescription(service.updates)}
          </span>
        </div>
      )
    },
    filterFn: (row, id, value) => value.includes(row.getValue(id)),
  },
  {
    id: 'recovery',
    accessorFn: (row) =>
      row.recovery?.events[row.recovery.events.length - 1]?.kind ?? 'none',
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title='Recovery' />
    ),
    cell: ({ row }) => {
      const service = row.original
      return (
        <div className='flex max-w-[220px] flex-col gap-1'>
          <ServiceRecoveryBadge recovery={service.recovery} />
          <span className='line-clamp-2 text-xs text-muted-foreground'>
            {getServiceRecoveryDescription(service.recovery)}
          </span>
        </div>
      )
    },
    filterFn: (row, id, value) => value.includes(row.getValue(id)),
  },
  {
    id: 'favorite',
    accessorFn: (row) => (row.favorite ? 'favorite' : 'standard'),
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title='Favorite' />
    ),
    cell: ({ row }) => <FavoriteCell service={row.original} />,
    filterFn: (row, id, value) => value.includes(row.getValue(id)),
    sortingFn: (rowA, rowB) =>
      Number(rowA.original.favorite) - Number(rowB.original.favorite),
  },
  {
    id: 'links',
    accessorFn: (row) => row.links.length,
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title='Links' />
    ),
    cell: ({ row }) => {
      const service = row.original
      return (
        <div className='flex flex-wrap items-center gap-2'>
          {service.links.slice(0, 2).map((link) => {
            const url = renderServiceLinkUrl(link)

            return (
              <Button
                key={`${service.id}-${link.label}`}
                asChild
                size='sm'
                variant='outline'
              >
                <a href={url} target='_blank' rel='noreferrer'>
                  {link.label}
                  <ExternalLink className='ml-2 size-3.5' />
                </a>
              </Button>
            )
          })}
          {service.links.length > 2 ? (
            <span className='text-xs text-muted-foreground'>
              +{service.links.length - 2} more
            </span>
          ) : null}
        </div>
      )
    },
    enableSorting: false,
  },
  {
    id: 'controls',
    header: 'Controls',
    cell: ({ row }) => <ServiceLifecycleControls service={row.original} />,
    enableSorting: false,
    enableHiding: false,
  },
  {
    id: 'open',
    header: 'Open',
    cell: ({ row }) => {
      const service = row.original

      return (
        <div className='flex flex-wrap gap-2'>
          <Button size='sm' variant='outline' asChild>
            <Link to='/logs' search={{ service: service.id }}>
              <ScrollText className='mr-2 size-3.5' />
              Logs
            </Link>
          </Button>
          <Button size='sm' variant='outline' asChild>
            <Link to='/services/$serviceId' params={{ serviceId: service.id }}>
              <Search className='mr-2 size-3.5' />
              Details
            </Link>
          </Button>
        </div>
      )
    },
    enableSorting: false,
  },
  {
    id: 'actions',
    cell: DataTableRowActions,
  },
]
