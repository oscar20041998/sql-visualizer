# Quickstart: Guest Account Upgrade Validation

This guide validates the planned guest-access behavior. The Java API must implement the contract in [guest-access-api.md](./contracts/guest-access-api.md); the frontend alone cannot prove authoritative session expiry or concurrency safety.

## Prerequisites

- Install the repository's existing Node/npm dependencies.
- Configure the Next.js application to reach the Java API through the existing `API_BASE_URL`.
- Use a test/staging Java API with guest-session, usage-reservation, direct-authorization, and safe test-account behavior. Do not use production credentials or real user data.
- For local inference validation, use a visitor-device Ollama endpoint with a test model; do not configure server credentials for guest tests.

## Automated checks

Run from the repository root:

```powershell
npm test
npm run type-check
npm run build
```

Expected results:

- Vitest passes the guest UI, identity/session, authorization, usage-reservation, localization, and transfer tests.
- TypeScript completes without new diagnostics.
- The existing Next.js production build succeeds.
- API concurrency and database atomicity are covered by the Java API integration suite or a contract-compatible integration environment; `package.json` has no dedicated integration-test script.

## Recorded pre-feature baseline

- Initial `npm test`: 124 files passed and 4 failed; 1,194 tests passed and 12 failed. The failures were in `api-activity.test.tsx`, `object-intelligence-ai-panel.test.tsx`, `relationshipGraphPage.test.tsx`, and `route-progress-bar.test.tsx`.
- After correcting obsolete loading-label expectations, awaiting sign-out cleanup, and aligning the graph-page test with the current asynchronous PNG export, `npm test` passed all 128 files and 1,206 tests.
- Authenticated-flow baseline for A22/U38: `npm test -- tests/unit/backendApi.test.ts tests/unit/application-session-refresh.test.ts tests/unit/application-signout.test.ts tests/unit/SettingsContent.account.test.tsx` passed 32 tests across 4 files.
- `npm run type-check` and `npm run build` both passed. The build reported existing Next.js configuration deprecation/unknown-option warnings.

## Manual guest preview

1. Start the application with `npm run dev` and open the configured local URL (the current development script uses port `4028`).
2. Use a clean browser profile with no authenticated account session.
3. Start guest access and confirm the guest-mode indicator, Sign In, and Create Account actions are visible.
4. Enter a representative SQL statement. Verify parsing, formatting, supported local analysis/visualization, and eligible export complete without account creation.
5. Verify query text is not written to persistent local storage or guest-session metadata.
6. If a local Ollama model is available on the visitor's device, run a permitted local feature and confirm it is not routed through protected server-side AI. Verify BYOK and server-side/cloud AI prompts require sign-in.
7. Open an account-only feature from navigation and by direct in-application URL. Verify both show the contextual restriction without issuing a protected feature request.

## Usage and direct-request checks

1. In a fresh guest session, complete three successful SQL Before/After operations and three successful deterministic SQL-to-Code operations.
2. Attempt a fourth operation for each feature. Verify it is refused with `used`, `limit`, and `remaining` values and no extra work is performed.
3. In the backend integration environment, issue concurrent operations competing for the final use. Verify successful commits never exceed the cap.
4. Retry a request with the same idempotency key and input. Verify it does not consume another use; reuse the key with different input must be rejected.
5. Call protected AI, history, project, workspace, team, and account endpoints directly with no identity, an expired guest session, a valid guest session, and forged ownership identifiers. Verify denial happens before model invocation, data disclosure, or protected writes.
6. Simulate a confirmed feature failure after reservation and verify the reservation is released. Simulate an interrupted worker and verify its lease expires.
7. Verify temporary rate limiting is independent of feature usage limits and returns the documented retry information.

## Expiry and account transition

1. Use a test clock or shortened test configuration to move a guest session beyond 24 hours of inactivity. Verify the server rejects the old credential, guest counters expire, and the UI offers a new guest session or sign-in.
2. Sign in from a restriction prompt. Verify the guest credential is rotated/revoked, permissions refresh, and unsafe return destinations are rejected.
3. With local work present, skip transfer and verify no query is uploaded. Then select one eligible test item and confirm transfer; verify only that item is assigned to the authenticated account and local source content is removed only after confirmed success.
4. Repeat with a duplicate, an oversized item, invalid schema, and a partial server failure. Verify duplicates are not silently overwritten and untransferred local data remains available.

## Localization and accessibility

- Repeat representative guest, restricted, and limit-reached flows in English and Vietnamese.
- Verify keyboard-only operation, visible focus, screen-reader announcements, dismissal, and usable layouts in both themes and on desktop, tablet, and mobile viewports.
- Confirm authenticated-user flows and quotas remain unchanged.
