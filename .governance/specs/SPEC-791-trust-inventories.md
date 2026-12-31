# SPEC-791: Core trust inventories

Admin #791; development against Core trust API.

- TI-1: Fetch and validate the separate Core `/api/v1/trust/certificates` and `/api/v1/trust/services` inventories, render service approval and override actions from the latter, and surface errors rather than silently displaying an empty inventory.
- TI-2: Treat a Core publisher certificate row's `id` as its publisher identifier when `publisherId` is absent, so revocation reaches the Core publisher endpoint. Preserve explicit publisher identifiers and legacy behavior.
- TI-3: Use the Core operator/v2 legacy certificate fallback and mutation request contracts. Verify separate Core-shaped responses, errors, approve/revoke/insecure interactions and existing fallback with isolated fixture tests. No release or live-service claim follows from fixture tests.
- TI-4: Preserve paired publisherId and fingerprint approval binding and explicit confirmation; an older Core rejecting those fields must fail visibly without an unbound retry. This requires Core #2777 for bound approval success.
