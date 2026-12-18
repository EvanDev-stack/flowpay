# FlowPay 1.0.0

Release type: versioned baseline package
Date: 2026-12-18
Source baseline: `flowpay-stage7.4-7.8-completed.zip`

## Scope

This release assigns the existing FlowPay Stage 7.4–7.8 project snapshot the version `1.0.0`.

Only package identity/version metadata was changed:
- `package.json`: package name `flowpay`, version `1.0.0`.
- `package-lock.json`: matching root package name and version.
- `VERSION`: added with value `1.0.0`.

The existing application source, backend, database migrations, API contracts, frontend pages, tests, and prior documentation were retained without intentional feature or architecture changes. No dependency versions were upgraded.

## Important status

`1.0.0` is a project package version, not a claim of production readiness or live payment processing. Consult `docs/audit-report.md`, `docs/pending-work.md`, `docs/known-limitations.md`, and the backend integration documentation for implementation status and limitations.

The included sandbox provider is for development/testing only. Do not use it to accept real payments. Keep credentials in deployment secret/environment settings; never commit `.env` or expose backend credentials to the browser.

## Verification performed for this packaging

- Source ZIP integrity checked before extraction.
- Output ZIP integrity checked after packaging.
- File inventory compared: all original archive entries retained; only the two package metadata files were modified and two release metadata files were added.
