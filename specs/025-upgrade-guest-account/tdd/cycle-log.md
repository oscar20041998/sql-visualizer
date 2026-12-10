# TDD Cycle Log

## U1 — protected AI policy status for guests and authenticated users

- **RED command:** `npm test -- tests/unit/guestPolicy.test.ts -t "requires authentication"`
- **RED result:** Failed as expected: `guestStatus` was `undefined`, expected `AUTH_REQUIRED`.
- **GREEN change:** Added explicit guest and authenticated status fields to the existing capability catalog; protected shared-capacity features require authentication, while existing local/no-model entries remain allowed. Updated the existing test capability fixture for the required fields.
- **GREEN command:** `npm test -- tests/unit/guestPolicy.test.ts tests/unit/guestEntitlement.test.ts`
- **GREEN result:** 2 test files passed; 17 tests passed.
- **Type check:** `npm run type-check` passed.
- **Refactor:** None; the feature-code matrix and limited capabilities remain for subsequent U1/U2 cycles.

## U2 — three-use classifications for local preview operations

- **RED command:** `npm test -- tests/unit/guestPolicy.test.ts -t "limits only SQL Before/After"`
- **RED result:** Failed as expected: no capabilities were classified `LIMITED`; expected `sql-before-after` and `sql-to-code`.
- **GREEN change:** Added the SQL Before/After and SQL-to-Code capability rows with `LIMITED` guest status and a per-feature guest limit of three.
- **GREEN command:** `npm test -- tests/unit/guestPolicy.test.ts tests/unit/guestEntitlement.test.ts`
- **GREEN result:** 2 test files passed; 18 tests passed, including locale-key coverage for the catalog.
- **Type check:** `npm run type-check` passed.
- **Refactor:** None; local allowed-feature coverage and the policy decision helper remain.

## U2 — device-local SQL capabilities remain guest-accessible

- **RED command:** `npm test -- tests/unit/guestPolicy.test.ts -t "allows the specified device-local"`
- **RED result:** Failed as expected: `sql-editor` was absent from the policy catalog.
- **GREEN change:** Added explicit allowed rows for the local SQL editor, formatting, validation, analysis, visualizations, metrics, and exports enumerated in FR-005.
- **GREEN command:** `npm test -- tests/unit/guestPolicy.test.ts tests/unit/guestEntitlement.test.ts`
- **GREEN result:** 2 test files passed; 19 tests passed, including English/Vietnamese label coverage.
- **Type check:** `npm run type-check` passed.
- **Refactor:** None; the decision helper and verified-identity boundary remain.

## U1 — centralized status resolution

- **RED command:** `npm test -- tests/unit/guestPolicy.test.ts -t "resolves each status"`
- **RED result:** Failed as expected: the `resolveFeatureAccess` policy helper was not exported.
- **GREEN change:** Added a resolver that selects the guest or authenticated status from the catalog and returns `DENIED` for unknown feature codes. The API accepts only a session kind; callers remain responsible for deriving it from trusted session state.
- **GREEN command:** `npm test -- tests/unit/guestPolicy.test.ts tests/unit/guestEntitlement.test.ts`
- **GREEN result:** 2 test files passed; 20 tests passed.
- **Type check:** `npm run type-check` passed.
- **Refactor:** None; `isLockedForGuest` still needs to consume the centralized status rather than re-derive it.

## U1 — existing guest lock uses the centralized status

- **RED command:** `npm test -- tests/unit/guestEntitlement.test.ts -t "explicit guest policy status"`
- **RED result:** Failed as expected: a non-AI capability marked `AUTH_REQUIRED` was still treated as unlocked by the old bucket-based rule.
- **GREEN change:** Changed the shared lock predicate to use `guestStatus`; `LIMITED` remains accessible pending authoritative usage enforcement. Updated the legacy test fixture to provide explicit policy status.
- **Intermediate result:** The broader targeted run exposed one old fixture that inferred access from `bucket`; it was corrected to state `guestStatus: 'ALLOWED'` explicitly.
- **GREEN command:** `npm test -- tests/unit/guestPolicy.test.ts tests/unit/guestEntitlement.test.ts`
- **GREEN result:** 2 test files passed; 21 tests passed.
- **Type check:** `npm run type-check` passed.
- **Refactor:** Removed the duplicated provider/bucket decision tree so the catalog is the shared UI/route policy source.

## U7 — validate same-origin evidence for state-changing requests

- **RED command:** `npm test -- tests/unit/guestCsrf.test.ts -t "matching Origin"`
- **RED result:** Failed as expected: `isSameOriginMutation` was not yet exported.
- **GREEN change:** Added a reusable validator that permits safe methods, requires a canonical matching `Origin` for mutations, and rejects `Sec-Fetch-Site: cross-site`.
- **GREEN command:** `npm test -- tests/unit/guestCsrf.test.ts`
- **GREEN result:** 1 test passed for a valid same-origin mutation.
- **Type check:** `npm run type-check` passed.

### U7 invalid-origin boundary

- **RED command:** `npm test -- tests/unit/guestCsrf.test.ts -t "rejects missing or cross-site"`
- **RED result:** Failed as expected when the origin comparison and cross-site metadata check were absent: a cross-origin mutation was accepted.
- **GREEN change:** Restored strict origin matching and Fetch Metadata rejection; added missing-Origin coverage.
- **GREEN command:** `npm test -- tests/unit/guestCsrf.test.ts`
- **GREEN result:** 1 test file passed; 2 tests passed.
- **Type check:** `npm run type-check` passed.

### U7 session-route enforcement

- **RED command:** `npm test -- tests/unit/sessionCookie.test.ts -t "invalid origin evidence"`
- **RED result:** Failed as expected: `POST /api/session` issued a cookie for a cross-origin request (200, expected 403).
- **GREEN change:** Enforced the validator before session issuance and cookie clearing; updated same-origin route fixtures.
- **GREEN command:** `npm test -- tests/unit/guestCsrf.test.ts tests/unit/sessionCookie.test.ts`
- **GREEN result:** 2 test files passed; 37 tests passed.
- **Type check:** `npm run type-check` passed.
- **Refactor:** None; the helper is currently applied to the session cookie mutation routes.

## U8 — allow only visitor-device Ollama inference

- **RED command:** `npm test -- tests/unit/guestLocalInference.test.ts`
- **RED result:** Failed as expected: a guest using the default Ollama loopback URL was still locked.
- **GREEN change:** The policy now permits eligible configured AI capabilities only when Ollama targets `localhost`, `127.0.0.1`, or `[::1]`; remote Ollama and cloud providers remain locked. Added explicit generic generation/embedding policy rows, made unknown AI capability IDs fail closed, and made the UI lock re-evaluate when provider settings change.
- **Service-boundary evidence:** A guest Ollama generation request reaches the browser-configured loopback URL directly; remote Ollama and cloud requests fail before `fetch`.
- **Speech RED command:** `npm test -- tests/unit/guestLocalInference.test.ts -t "server-side Piper"`
- **Speech RED result:** Failed as expected: the guest reached speech body parsing and received 400 instead of an authentication refusal.
- **Speech GREEN change:** The speech route now refuses guests for both Piper and OpenAI because both execute on the application server. The route returns the repository's existing guest-refusal status (401) before parsing or synthesis.
- **GREEN command:** `npm test -- tests/unit/guestLocalInference.test.ts tests/unit/guestEntitlement.test.ts tests/unit/guestPolicy.test.ts tests/unit/aiService.test.ts`
- **GREEN result:** 4 test files passed; 44 tests passed.
- **Type check:** `npm run type-check` passed.
- **Refactor:** Centralized guest status resolution and made capability locks consume the current store AI configuration.

## U9 — guest query history remains tab-scoped

- **RED commands:** `npm test -- tests/unit/dbAssistantChatHistoryStorage.test.ts -t "Guest history remains tab-scoped"` and `npm test -- tests/unit/sqlComparisonStorage.test.ts -t "clears the tab-scoped SQL baseline"`
- **RED results:** Guest assistant history was written to `localStorage`; guest history and the SQL comparison baseline were not cleared when the guest marker was removed.
- **GREEN change:** Guest assistant history now uses `sessionStorage`, old persistent guest partitions are removed rather than rehydrated, and guest identity changes clear the guest history partition and tab-scoped SQL comparison baseline.
- **GREEN command:** `npm test -- tests/unit/dbAssistantChatHistoryStorage.test.ts tests/unit/sqlComparisonStorage.test.ts tests/unit/dbAssistantChatHistoryIdentity.test.ts`
- **GREEN result:** 3 test files passed; 50 tests passed.
- **Type check:** `npm run type-check` passed.
- **Remaining boundary:** Authoritative 24-hour expiry and its recovery path cannot be completed without the Java-backed session contract (T003/T019/T020); T018/U10 remain incomplete.

## A6/A8/A9 — contextual account-required restriction dialog

- **RED command:** `npm test -- --run tests/unit/guestRestrictionDialog.test.tsx`
- **RED result:** Failed as expected because the locked-feature notice did not expose access options or a contextual account-required dialog.
- **GREEN change:** Added an accessible, focus-managed guest restriction dialog with create-account, sign-in, and continue actions; wired locked-feature notices to open it and changed registration routing to select the registration form. Added English/Vietnamese action labels and clarified that only on-device Ollama remains available to guests.
- **GREEN command:** `npm test -- --run tests/unit/guestRestrictionDialog.test.tsx`
- **GREEN result:** 1 test file passed; 2 tests passed, including Escape dismissal and action destinations.
- **Type check:** `npm run type-check` passed.
- **Refactor:** Kept the existing guest-entry disclosure separate; this dialog handles feature restrictions, avoiding two different guest flows sharing one component.
