# VoiceLedger V2 implementation plan

Audit date: 9 October 2026. Scope: existing repository; no production deployment or database writes authorised by this implementation.

## Architecture and functionality to preserve

Next.js 14.2.35 App Router, React 18.2, TypeScript, Tailwind; Supabase Auth/PostgreSQL/Storage. Email and Google registration, bearer-token validation through Supabase Auth, service-role server APIs and browser RLS queries. Preserve user accounts, ledger records, existing Transactions/Navbar working-tree edits, director reimbursements, manual capture, receipt links, CSV exports and optional TrueLayer connections.

VoiceRecorder already presents editable suggestions before POSTing approved rows; transcription and structured extraction are server-side. Raw audio retention defaults off. ReceiptScanner accepts images/PDF via server OCR and opens TransactionForm for approval. UploadParser parses CSV/XLSX server-side, maps columns and previews rows; original uploads are retained where storage succeeds. Dashboard and Reports paginate transactions. TrueLayer has OAuth state, encrypted tokens, consent, disconnect, sync and duplicate reconciliation. The HMRC provider is explicitly a no-op. No payment provider, billing webhook or subscription lifecycle exists.

## Corrections and risks found

- Landing and registration include unsupported testimonials/counts and excessive tax/AI claims.
- Summaries sum floating currency amounts, combine currencies, and dashboard expenses use deductible expenses rather than all expenses. Tax estimates lack complete personal tax circumstances.
- Assistant truncates to 200 rows, supplies raw descriptions to the model, requests model calculations and logs financial samples. Replace financial answers with deterministic, paginated, currency-separated results and explicit supported questions.
- Import silently drops invalid rows, accepts invalid calendar dates, chooses one of simultaneous debit/credit values, lacks selected-row approval and source links, and truncates files without warning.
- Schema reruns mark all unconfirmed drafts confirmed. Remove that recurring backfill. Existing first-year calendar/BSAS assumptions need current guidance review; do not treat those as submission rules.
- API delete permanently removes entries and cascades audit history. Use exclusion with audit retention for corrections.
- RLS generally scopes user rows, but receipt policies only check upload ownership; cross-owner transaction links and business/income-source foreign keys need enforcement. Audit trigger lacks fixed search_path; actor attribution through service-role requests needs care.
- ReceiptUploader uses public URLs. Private bucket policy and signed URLs are needed; deployed bucket/policies cannot be verified from local files.
- AI has no atomic quotas. All provider entry points need server-side metering; direct database writes must not permit clients to grant paid entitlements.
- CI currently applies the entire schema automatically; repeated approval backfills and production changes on PRs are unacceptable. Migration application must be explicit and reviewed.

## Implementation order

1. Reposition public site, remove fabricated proof, retain cream/teal identity; optional onboarding and capture shortcuts.
2. Exact integer-money validation and totals; import validation/selection/provenance; preserve editable voice/receipt approval; soft correction and audit.
3. Deterministic Ask VoiceLedger, currency-safe reports, isolated illustrative workspace and reconciliation controls.
4. Versioned MTD screening based on relevant prior-return gross income; readiness and accountant exports. Distinguish quarterly updates from tax returns. Never advertise active filing.
5. Atomic usage reservations and server-only entitlement storage; no checkout until a provider is configured. Test isolation and permissions against disposable Supabase before release.
6. HMRC sandbox only after current endpoint specifications, fraud headers, OAuth credentials and test-user access are verified. Keep production filing disabled.

## Database changes proposed

Additive migration for preferences, import source values/references, classification/business-use basis, reconciliation, audit events, usage reservations and server-managed entitlements. Restrictive ownership checks for linked objects; private Storage ownership policies. Do not delete or backfill production records. Migrations remain unapplied until reviewed against a database snapshot.

## Official sources / compliance

- https://www.gov.uk/guidance/find-out-if-and-when-you-need-to-use-making-tax-digital-for-income-tax
- https://www.gov.uk/guidance/use-making-tax-digital-for-income-tax/send-quarterly-updates
- https://developer.service.hmrc.gov.uk/guides/income-tax-mtd-end-to-end-service-guide/documentation/make-updates-during-tax-year.html

Thresholds are strictly over £50,000 / £30,000 / £20,000 for 2024–25 / 2025–26 / 2026–27 returns respectively, with entry April 2026 / 2027 / 2028. Combined relevant gross property and self-employment income, not profit. Exemptions, residence, joint property and existing enrolment require HMRC verification. Limited companies are excluded from Income Tax MTD screening. Record organisation alone is not complete MTD compliance. Category mappings in the existing schema are provisional, especially depreciation/tax; not submission-ready.

## External dependencies and release evidence

Need disposable Supabase/Postgres for applied migration/RLS/storage tests, configured OpenAI for real audio/OCR tests, TrueLayer sandbox consent for bank end-to-end tests, payment provider/account/webhook secrets for billing, HMRC developer sandbox client/test users and production onboarding/recognition before filing. Never inspect or print .env.local secrets. Local unit/type/lint/build tests cannot establish production security or tax compliance. Report actual checks and remaining work in a delivery log.
