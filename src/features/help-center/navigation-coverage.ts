export type HelpCenterNavigationCoverage = {
  route: string
  articleId?: `help/${string}.md`
  exception?: {
    kind:
      | 'article-planned'
      | 'compatibility-route'
      | 'redirect-only'
      | 'deferred-page'
    issue: string
    reason: string
  }
}

export const helpCenterNavigationCoverage: HelpCenterNavigationCoverage[] = [
  {
    route: '/',
    articleId: 'help/service-admin-overview-and-navigation.md',
  },
  {
    route: '/services',
    articleId: 'help/how-to-create-a-basic-service.md',
  },
  {
    route: '/dependencies',
    exception: {
      kind: 'article-planned',
      issue: 'service-lasso/lasso-serviceadmin#328',
      reason:
        'Dependency graph guidance is planned as a focused operator article.',
    },
  },
  {
    route: '/service-routes',
    articleId: 'help/network-and-service-routes-operator-guide.md',
  },
  {
    route: '/logs',
    articleId: 'help/runtime-and-logs-operator-runbook.md',
  },
  {
    route: '/runtime',
    articleId: 'help/runtime-and-logs-operator-runbook.md',
  },
  {
    route: '/mcp',
    articleId: 'help/mcp-operator-guide.md',
  },
  {
    route: '/installed',
    articleId: 'help/service-install-and-setup-config.md',
  },
  {
    route: '/variables',
    articleId: 'help/variables-and-secrets-broker-safety-guide.md',
  },
  {
    route: '/network',
    articleId: 'help/network-and-service-routes-operator-guide.md',
  },
  {
    route: '/security',
    articleId: 'help/security-and-access-operator-guide.md',
  },
  {
    route: '/trust',
    exception: {
      kind: 'article-planned',
      issue: 'service-lasso/lasso-serviceadmin#788',
      reason:
        'Trust and certificate approval operator guide is planned as a dedicated Core help article.',
    },
  },
  {
    route: '/operations/telemetry',
    articleId: 'help/operations-telemetry-operator-guide.md',
  },
  {
    route: '/operations/audit-logging',
    articleId: 'help/operations-audit-operator-guide.md',
  },
  {
    route: '/inbox',
    articleId: 'help/operations-inbox-operator-guide.md',
  },
  {
    route: '/secrets-broker/webdav',
    exception: {
      kind: 'article-planned',
      issue: 'service-lasso/lasso-serviceadmin#720',
      reason:
        'The RAM files page guide is planned; the secret-file workflow is documented in the service secrets guide.',
    },
  },
  {
    route: '/secrets-broker/secrets',
    articleId: 'help/variables-and-secrets-broker-safety-guide.md',
  },
  {
    route: '/secrets-broker/sources',
    articleId: 'help/service-install-and-setup-config.md',
  },
  {
    route: '/secrets-broker/topology',
    articleId: 'help/variables-and-secrets-broker-safety-guide.md',
  },
  {
    route: '/secrets-broker/review',
    articleId: 'help/variables-and-secrets-broker-safety-guide.md',
  },
  {
    route: '/settings/appearance',
    articleId: 'help/service-admin-overview-and-navigation.md',
  },
  {
    route: '/help-center',
    articleId: 'help/README.md',
  },
]
