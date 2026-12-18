# FlowPay roadmap

- [x] Stage 5: API contract inventory and integration-readiness documentation.
- [x] Stage 6: Go backend foundation for the single APPROVED `POST /v1/payments` contract.
- [x] Stage 7.1–7.3 source implementation: PostgreSQL migration runner, payment state machine, double-entry success journal. PostgreSQL runtime verification remains open.
- [x] Stage 7.4 source foundation: provider abstraction, non-settling sandbox adapter, HMAC callback/event verification and deduplication. Named provider adapter and live ingress remain open.
- [x] Stage 7.5 source implementation: outbox fan-out, signed webhook sender, retry, leases, and FAILED dead-letter state. PostgreSQL runtime verification and operations remain open.
- [x] Stage 7.6 source implementation: provider status reconciliation worker. Provider statement/settlement reconciliation remains open.
- [x] Stage 7.7 test source: unit/security tests and opt-in PostgreSQL/staging integration harnesses. Live DB and provider integration tests remain open.
- [x] Stage 7.8 deployment source: Dockerfile and Compose topology for PostgreSQL, migrations, API, and worker. Container/staging execution remains open.
- [ ] Stage 8: select and integrate a licensed/accredited payment provider using official current sandbox docs; implement provider-specific create/status/callback/refund/settlement adapters and certified tests.
- [ ] Stage 9: PostgreSQL concurrency/crash-recovery tests, real staging, webhook external receiver tests, settlement reconciliation, operational controls, security/compliance/legal assessment.
- [ ] Stage 10: obtain contract approval before implementing any of the 88 PROPOSED dashboard/admin/session/SSE endpoints.

See `docs/stage7-payment-core.md`, `docs/stage7-provider-webhooks-reconciliation.md`, `docs/pending-work.md`, and `docs/backend-integration-checklist.md`. No Stage 7 sandbox behavior is evidence of live money movement.
