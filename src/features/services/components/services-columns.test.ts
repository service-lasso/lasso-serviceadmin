import { createElement } from 'react'
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { DashboardService } from '@/lib/service-lasso-dashboard/types'
import {
  ServiceApprovalBadge,
  serviceTrustNeedsAttention,
} from '@/components/service-approval-status'
import {
  hasLifecycleAction,
  isLifecycleActionEnabled,
} from './services-columns'

function service(overrides: Partial<DashboardService> = {}): DashboardService {
  return {
    id: 'echo-service',
    name: 'Echo Service',
    status: 'running',
    favorite: false,
    note: 'ready',
    links: [],
    installed: true,
    role: 'service',
    runtimeHealth: {
      state: 'running',
      health: 'healthy',
      uptime: '1m',
      lastCheckAt: '2026-06-05T00:00:00.000Z',
      summary: 'ready',
    },
    endpoints: [],
    metadata: {
      serviceType: 'app',
      runtime: 'direct',
      version: '0.1.0',
      build: 'runtime/server.js',
    },
    dependencies: [],
    dependents: [],
    environmentVariables: [],
    recentLogs: [],
    actions: [
      { id: 'start', label: 'Start service', kind: 'start' },
      { id: 'stop', label: 'Stop service', kind: 'stop' },
      { id: 'restart', label: 'Restart service', kind: 'restart' },
    ],
    ...overrides,
  }
}

describe('services table lifecycle controls', () => {
  it('allows lifecycle actions for daemon services when the runtime advertises them', () => {
    const daemon = service()

    expect(hasLifecycleAction(daemon, 'start')).toBe(true)
    expect(hasLifecycleAction(daemon, 'stop')).toBe(true)
    expect(hasLifecycleAction(daemon, 'restart')).toBe(true)
  })

  it('hides daemon lifecycle actions for provider services even if stale runtime data advertises them', () => {
    const provider = service({
      id: '@archive',
      name: 'Archive Runtime',
      status: 'available',
      role: 'provider',
      metadata: {
        serviceType: 'provider',
        runtime: 'direct',
        version: '0.1.0',
        build: 'manifest-only',
      },
    })

    expect(hasLifecycleAction(provider, 'start')).toBe(false)
    expect(hasLifecycleAction(provider, 'stop')).toBe(false)
    expect(hasLifecycleAction(provider, 'restart')).toBe(false)
  })

  it('enables start only when stopped and stop/restart only when running', () => {
    const running = service({ status: 'running' })
    const stopped = service({ status: 'stopped' })

    expect(isLifecycleActionEnabled(running, 'start')).toBe(false)
    expect(isLifecycleActionEnabled(running, 'stop')).toBe(true)
    expect(isLifecycleActionEnabled(running, 'restart')).toBe(true)
    expect(isLifecycleActionEnabled(stopped, 'start')).toBe(true)
    expect(isLifecycleActionEnabled(stopped, 'stop')).toBe(false)
    expect(isLifecycleActionEnabled(stopped, 'restart')).toBe(false)
  })

  it('enables start when stopped even if the service is not installed', () => {
    const stoppedUninstalled = service({
      status: 'stopped',
      installed: false,
    })

    expect(isLifecycleActionEnabled(stoppedUninstalled, 'start')).toBe(true)
    expect(isLifecycleActionEnabled(stoppedUninstalled, 'stop')).toBe(false)
  })
})

describe('services table trust approval badges', () => {
  it('renders awaiting approval, insecure override, and revoked badges on service rows', () => {
    const { rerender } = render(
      createElement(ServiceApprovalBadge, { status: 'awaiting_approval' })
    )
    expect(screen.getByText('Awaiting Approval')).toBeVisible()

    rerender(
      createElement(ServiceApprovalBadge, { status: 'insecure_override' })
    )
    expect(screen.getByText('Insecure')).toBeVisible()

    rerender(
      createElement(ServiceApprovalBadge, {
        status: 'approved',
        allowInsecureUpdates: true,
        reason: 'manual update window',
      })
    )
    expect(screen.getByText('Insecure')).toBeVisible()

    rerender(createElement(ServiceApprovalBadge, { status: 'revoked' }))
    expect(screen.getByText('Revoked')).toBeVisible()
  })

  it('flags service trust states that need operator attention', () => {
    expect(
      serviceTrustNeedsAttention({
        approvalStatus: 'awaiting_approval',
        allowInsecureExecution: false,
        allowInsecureUpdates: false,
      })
    ).toBe(true)
    expect(
      serviceTrustNeedsAttention({
        approvalStatus: 'approved',
        allowInsecureExecution: false,
        allowInsecureUpdates: false,
      })
    ).toBe(false)
    expect(
      serviceTrustNeedsAttention({
        approvalStatus: 'approved',
        allowInsecureExecution: false,
        allowInsecureUpdates: true,
      })
    ).toBe(true)
    expect(
      serviceTrustNeedsAttention({
        approvalStatus: 'revoked',
        allowInsecureExecution: false,
        allowInsecureUpdates: false,
      })
    ).toBe(true)
  })
})
