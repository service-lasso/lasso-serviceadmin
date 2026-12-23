# Service Lasso Admin

Operate your local services in a browser: see what is running, start and stop a service, inspect its endpoints, and read the logs that explain a failure.

**[Try Admin with the Service Lasso demo](https://github.com/service-lasso/service-lasso/blob/develop/docs/quick-start.md)**

[UI guide](https://github.com/service-lasso/service-lasso/blob/develop/docs/operator-ui/service-admin-ui-guide.md) · [Configure and recover](https://github.com/service-lasso/service-lasso/blob/develop/docs/operate-your-service.md) · [MCP and agent prompts](https://github.com/service-lasso/service-lasso/blob/develop/docs/agent-prompts.md)

## Develop Admin

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Set `VITE_SERVICE_LASSO_API_BASE_URL` to your runtime URL. The runtime owns authentication and authorization. See [developer notes](docs/development.md) for configuration, validation, packaging, and design provenance.

Reader guides are maintained in [Service Lasso](https://github.com/service-lasso/service-lasso/tree/develop/docs). The offline Help Center bundles generated copies; see [help synchronization](docs/help-sync.md).

MIT · [License](LICENSE)

### Pinned release browser proof

With a built Core checkout that contains `scripts/pinned-release-e2e-stack.mjs`, run the actual browser journey against its full disposable default stack.

```sh
SERVICE_LASSO_CORE_DIR=/absolute/path/to/service-lasso \
SERVICE_LASSO_BROWSER_EVIDENCE_DIR=/absolute/path/to/private/evidence \
npm run test:releases:real-browser
```

This Linux network test compiles Admin, serves its shipped backend, and drives Chromium through release check, cancel, and confirmed installation. It downloads real immutable release artifacts, verifies the selected executable through Core, and awaits owned shutdown. The receipt records the exact Admin and Core revisions. Keep the evidence directory private. Existing ordinary UI fixture suites have their own command.

### Native session development profile

For a Rust gateway on a private IPv4 loopback origin, set
`SERVICE_LASSO_NATIVE_SESSIONS=1` on the Admin process and supply
`SERVICE_LASSO_RUNTIME_API_BASE_URL` with the gateway origin. Bind Admin
to 127.0.0.1 and use that exact address in a modern browser. This profile
requires same-origin browser fetch metadata and a matching Origin header
for writes. The gateway authenticates the session on each request.
Keep the profile disabled for protected ingress and the default runtime.

Run `node --test tests/runtime-server.node.mjs` for the proxy contract.
With Chromium installed for this checkout's Playwright, run
`node tests/native-browser.mjs /absolute/path/to/rust/api/target/debug`
against the Core acceptance build on Linux. It creates disposable services,
logs in through the proxy and verifies observer denial, logout and restart.
This transport check uses a minimal page. Core #2289 separately tracks
the full catalog Admin UI, including first-run readiness.
