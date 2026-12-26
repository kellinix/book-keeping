# HMRC sandbox implementation and release gates

Verified 9 October 2026 against:
- https://developer.service.hmrc.gov.uk/api-documentation/docs/authorisation/user-restricted-endpoints
- https://developer.service.hmrc.gov.uk/guides/fraud-prevention/connection-method/web-app-via-server/
- https://developer.service.hmrc.gov.uk/roadmaps/mtd-itsa-vendors-roadmap/documentation/apis.html

Implemented: sandbox-only authorization code journey with PKCE S256; HttpOnly browser-bound state cookie; expiring one-use database state; separately AES-GCM-encrypted credentials; refresh-token rotation with database lease and fail-closed reauthorization on uncertain refresh. Internal allowlist and explicit test-data confirmation. Sandbox host constants cannot be changed to production by environment configuration.

Apply the V2 migration to a disposable Supabase project. Create an HMRC sandbox application, subscribe to the applicable APIs, configure its registered redirect URI and the example environment variables. Use sandbox test individuals only. An internal tester POSTs /api/hmrc/sandbox/connect with a Supabase bearer token and {"confirmation":"SANDBOX_TEST_DATA_ONLY"}, then navigates the same browser to the returned URL. The callback stores sandbox credentials and redirects to Tax & MTD. This is authorisation, not a submission. It does not set a production-connected or submitted status.

Not implemented/verified: real OAuth exchange, obligations, source identification, submission journeys, fraud-header collection, sandbox submission tests or production recognition. These require the sandbox account and API subscriptions; do not assume older endpoint versions remain current. No new tax endpoint has been guessed from legacy examples.

Before implementing tax API calls, choose the current endpoint/version separately for individual details, business details, obligations, self-employment, UK property, calculation and annual return journeys. Model each request validation, correlation ID, retry policy, confirmed response and rejected/uncertain status. Persist source-to-payload records separately from authorization. Use genuine API evidence for status transitions; never map a local preview to submitted.

Fraud prevention for WEB_APP_VIA_SERVER requires browser/device facts and trusted network-chain facts. Implement the full current HMRC list and validate with the Test Fraud Prevention Headers API before enabling any financial endpoint. Reverse-proxy trust must be explicit; arbitrary inbound forwarding headers cannot establish a client's address/port. Do not fabricate unavailable values. A platform that cannot expose required source-port/network information needs infrastructure changes or HMRC guidance.

Production remains disabled regardless of tokens. Gates: production credentials/access and applicable recognition/onboarding; current endpoint journeys; complete fraud-header evidence; disposable database isolation tests; security review; confirmed success/error handling; accurate capability copy. The MTD plan must remain a stored interest preference, without checkout, until those gates are met.
