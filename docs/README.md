# NusaPay frontend integration docs

- [API integration guide](api-integration.md)
- [APPROVED payment API](api/openapi.approved.yaml)
- [PROPOSED dashboard API](api/openapi.proposed.yaml)
- [DEPRECATED inventory](api/openapi.deprecated.yaml) — currently no deprecated operations are identified.
- [Contract decisions and proposal rationale](api/contract-proposal.md)
- [Component guide](components.md)
- [Framework dependencies](framework-dependencies.md)
- [TanStack Start to Next.js migration notes](migration-to-nextjs.md)
- [Development-only MSW instructions](msw.md)
- [Audit report and test evidence](audit-report.md)
- [Complete API endpoint inventory](api/endpoint-inventory.md)
- [Stage 5 test report](test-report.md)
- [Known limitations](known-limitations.md)
- [Go backend integration checklist](backend-integration-checklist.md)
- [Changelog](changelog.md)
- [Pending backend and release work](pending-work.md)

The Go backend remains the production source of truth. No endpoint in the PROPOSED file is a final integration contract until architecture approval.

- [Go backend setup and scope](../backend/README.md)

- `stage7-provider-webhooks-reconciliation.md` — Stage 7.4–7.8 provider sandbox, callback verification, outbox/webhooks, reconciliation, tests, deployment, and limitations.
