# VoiceLedger V2 delivery status

Reviewed 9 October 2026. Implementation is local and incomplete for production release. No deployment or database migration was performed.

## Implemented locally

- Sole trader positioning, honest feature/pricing copy, optional onboarding and isolated illustrative demo.
- Exact minor-unit money validation and summaries, currency separation, editable voice/receipt approval and draft bank imports.
- CSV/Excel mapping, validation, selection, original-file retention and provenance; private receipt links and explicit retention consent.
- Soft exclusion, classification, mixed business use, reconciliation and audit-history UI; service-only reversal and workspace-setup database functions.
- Deterministic paginated Ask VoiceLedger answers and accountant CSV exports with supporting references.
- Versioned Income Tax MTD screening, readiness gaps and cumulative quarterly preparation. No claim of active filing or HMRC recognition.
- Atomic AI quotas, usage reporting and server-managed entitlements. Paid checkout is unavailable.
- Disabled-by-default HMRC sandbox OAuth architecture, encrypted tokens, bound expiring state and allowlisted test users. Financial submission endpoints are not implemented.
- Additive migration and disposable-database isolation tests, both unapplied. Removed automatic schema application from CI.

## Validation

All nine local test scripts, TypeScript checking, lint and production build passed before dependency updates. Four Playwright tests passed, including mobile layout, demo approval and MTD threshold boundaries. The mobile screenshot was inspected. Lint retains four pre-existing hook/image warnings.

After compatible dependency security updates, all nine test scripts, TypeScript checking and the production build passed again. The build retains the same four lint warnings and emitted nonfatal webpack cache warnings. API tests use mocks; they do not establish deployed Supabase, Storage, provider or HMRC behaviour.

## Security audit and release blockers

The user explicitly authorized sending dependency names/versions to npm's advisory service. The production audit initially reported six vulnerable packages (five high, one critical). Compatible updates changed form-data to 4.0.6, nanoid to 3.3.20, source-map-js to 1.2.2 and root PostCSS to 8.5.29.

The resulting production report has three vulnerable packages: **Next.js (critical), its bundled PostCSS (high), and xlsx (high)**. The audit proposes Next 16.4.0, a breaking upgrade from 14.2.35; no fixed xlsx version is available through npm. Do not deploy this dependency set. A framework migration and spreadsheet-parser replacement, with complete regression verification, remain required. `npm audit fix --force` was not used.

Examples from the audit: [Next Windows server RCE](https://github.com/advisories/GHSA-p293-qw3h-jr36), [PostCSS source-map disclosure](https://github.com/advisories/GHSA-fxqj-rqcc-2cmp), [SheetJS prototype pollution](https://github.com/advisories/GHSA-4r6h-8v6p-xvw6) and [SheetJS ReDoS](https://github.com/advisories/GHSA-5pgg-2g8v-p4x9). Package-level findings do not prove every exploit is reachable in this deployment, but release requires resolving them.

Additional release work:

- Review the migration against a database snapshot, apply only to disposable/staging infrastructure and execute `db/tests/v2-isolation.sql`. Inspect deployed Storage policies and existing constraints before production migration.
- Verify real voice/OCR, private Storage access and bank sandbox flows using configured accounts. Credentials were not read or changed.
- Select/configure a payment provider and implement verified webhook, subscription, cancellation and entitlement lifecycle tests before selling paid plans.
- Complete HMRC sandbox financial endpoints, fraud-prevention headers and end-to-end submission/retrieval evidence; complete production onboarding/recognition before enabling filing. Current implementation cannot submit returns or updates.
- Complete broader tax/accounting requirements, including accountant-reviewed mappings, accrual adjustments and receipt/VAT field coverage. Separate-currency reports do not perform FX conversion.

The implementation plan and HMRC sandbox notes contain architecture and official guidance references. Existing user edits were preserved. The local preview was stopped to release a Windows compiler-file lock during dependency installation; restart with `npm run dev` when needed.
