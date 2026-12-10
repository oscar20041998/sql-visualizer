---
feature: 025-upgrade-guest-account
loop: outside-in
profile: .specify/memory/tdd-profile.md
spec_criteria: 22
planned_at: dc59767
updated_at: dc59767
suite_baseline: green
---

# Test List: Guest Account Upgrade

The 22 acceptance behaviors below correspond one-to-one with the acceptance
scenarios in `spec.md`. `traces` uses the spec's FR and SC identifiers.
`example` tests use Vitest. There is no verified E2E or contract-test runner, so
outer behaviors use component tests and Next.js route-level integration tests;
cross-service claims remain blocked until the Java API dependency is available.

## Outer loop: acceptance behaviors

| id | behavior | traces | kind | layer | state | test | task |
| --- | --- | --- | --- | --- | --- | --- | --- |
| A1 | US1-AS1: an anonymous visitor enters a distinct guest experience and is not represented as a registered user | FR-001, FR-002, FR-019, SC-001 | example | component | PENDING | `tests/unit/guestAccess.test.tsx::guest entry and identity`; `tests/unit/guestNavigation.test.tsx::guest indicator actions`; timed clean-profile check in quickstart | T015, T025, T054 |
| A2 | US1-AS2: a guest can edit and run permitted local SQL tools without account creation or cloud-saved query content | FR-005, FR-015, FR-016, SC-002 | example | component | PENDING | `tests/unit/guestAccess.test.tsx::local tools`; `tests/unit/guestDataRetention.test.ts::no persistent query storage` | T015, T018 |
| A3 | US1-AS3: an eligible local analysis result can be exported by a guest without registration | FR-005, SC-002 | example | component | PENDING | `tests/unit/guestAccess.test.tsx::eligible export` | T015 |
| A4 | US1-AS4: genuinely visitor-device-local Ollama remains available while BYOK and server-side AI are refused | FR-006, FR-008, SC-004 | example | component | PENDING | `tests/unit/guestLocalInference.test.ts::device-local versus server processing` | T017 |
| A5 | US2-AS1: navigation keeps allowed tools usable and restricted tools discoverable with a lock and explanation | FR-004, FR-020 | example | component | PENDING | `tests/unit/guestNavigation.test.tsx::allowed and locked entries` | T025 |
| A6 | US2-AS2: activating an account-only feature explains the reason and offers registration, sign-in, and continue actions | FR-020, FR-024, FR-025 | example | component | PENDING | `tests/unit/guestRestrictionDialog.test.tsx::contextual actions and dismissal` | T024 |
| A7 | US2-AS3: after a limit is reached, the dialog reports current use and cap and offers sign-in and registration | FR-009, FR-021, SC-006 | example | component | PENDING | `tests/unit/guestUsageLimitDialog.test.tsx::used count and cap` | T027 |
| A8 | US2-AS4: direct navigation to a restricted destination shows the restriction instead of protected content or an unexplained failure | FR-012, FR-020 | example | integration | PENDING | `tests/unit/guestRestrictionDialog.test.tsx::restricted deep link` | T024, T033 |
| A9 | US2-AS5: guest status and restriction/limit flows remain usable by keyboard and assistive technology in both languages, themes, and supported layouts | FR-019, FR-024, FR-025, SC-008, SC-009 | example | component | PENDING | `tests/unit/guestNavigation.test.tsx`; `tests/unit/guestRestrictionDialog.test.tsx`; `tests/unit/guestUsageLimitDialog.test.tsx`; manual viewport checks in quickstart | T024-T027, T054 |
| A10 | US3-AS1: direct protected-service requests without, with expired, or with guest identity are rejected before private disclosure, writes, or protected AI execution | FR-007, FR-008, FR-012, SC-003, SC-004 | example | integration | BLOCKED — direct Java API verification requires T003/T042 | `tests/unit/guestProtectedRoutes.test.ts::direct Next.js routes`; `tests/integration/guestAccessApi.contract.test.ts::direct Java API denial` | T033, T036, T042 |
| A11 | US3-AS2: forged user or workspace identifiers cannot disclose another account's data | FR-013, SC-007 | example | integration | BLOCKED — authoritative Java ownership checks require T003/T042 | `tests/unit/guestOwnership.test.ts::Next.js ownership boundary`; `tests/integration/guestAccessApi.contract.test.ts::Java ownership denial` | T035, T036, T042 |
| A12 | US3-AS3: concurrent requests competing for the final guest use never exceed the configured cap | FR-010, SC-005 | example | integration | BLOCKED — shared atomic Java storage is unavailable | `tests/integration/guestAccessApi.contract.test.ts::concurrent final-use reservation` | T034, T036, T042 |
| A13 | US3-AS4: a confirmed operation failure releases its reservation and returns an actionable error | FR-010, FR-014 | example | integration | BLOCKED — reservation lifecycle must be proven against the Java service | `tests/integration/guestAccessApi.contract.test.ts::failure releases reservation` | T034, T036, T042 |
| A14 | US3-AS5: refusal records contain only minimal operational data and exclude SQL, credentials, and sensitive query content | FR-014, FR-017, SC-004 | example | integration | BLOCKED — Java audit persistence is outside this checkout | `tests/integration/guestAccessApi.contract.test.ts::privacy-minimized refusal record` | T033, T036, T042 |
| A15 | US3-AS6: refusal responses identify feature and reason, include usage details when relevant, and omit internal details | FR-014, FR-021, SC-006 | example | integration | PENDING | `tests/unit/guestProtectedRoutes.test.ts::structured refusal`; `tests/unit/guestUsageLimitDialog.test.tsx::usage details` | T027, T033 |
| A16 | US4-AS1: validated sign-in or registration replaces the guest credential and refreshes access without treating the guest as the account | FR-002, FR-022 | example | integration | PENDING | `tests/unit/guestTransition.test.tsx::credential rotation and refreshed identity` | T043 |
| A17 | US4-AS2: declining local-work transfer sends no query content during registration | FR-016, FR-023, SC-011 | example | component | PENDING | `tests/unit/guestWorkTransfer.test.ts::decline sends no transfer request` | T045 |
| A18 | US4-AS3: only selected, eligible local work is transferred, with duplicates avoided | FR-013, FR-023, SC-011 | example | integration | BLOCKED — server ownership and duplicate behavior require the external API | `tests/unit/guestWorkTransfer.test.ts::selected items`; `tests/integration/guestAccessApi.contract.test.ts::transfer ownership and duplicates` | T036, T045 |
| A19 | US4-AS4: unsafe or malformed return destinations resolve to a safe in-application destination | FR-022 | example | integration | PENDING | `tests/unit/guestTransition.test.tsx::unsafe return destination`; `tests/unit/safeReturnPath.test.ts::destination boundaries` | T044 |
| A20 | US5-AS1: Phase 0 produces an evidence-based architecture and security-gap report with endpoint access classifications | FR-026, SC-012 | example | integration | PENDING | T014 review of `research.md` and `contracts/guest-access-api.md`; each discovered endpoint has a classification and tested/unverified evidence | T011-T014 |
| A21 | US5-AS2: direct checks identify anonymous access to protected AI/data as a gap instead of assuming the UI protects it | FR-012, FR-026, SC-003, SC-012 | example | integration | BLOCKED — external Java endpoints cannot be checked until T003 identifies the service | T014 direct-route/API evidence in `research.md`; Java checks in `tests/integration/guestAccessApi.contract.test.ts` | T003, T014, T036 |
| A22 | US5-AS3: existing authenticated workflows and quotas retain their behavior after guest policy changes | FR-011, FR-027, SC-010 | example | integration | BASELINE | `tests/unit/backendApi.test.ts`; `tests/unit/application-session-refresh.test.ts`; `tests/unit/application-signout.test.ts`; `tests/unit/SettingsContent.account.test.tsx` | T002, T033 |

## Inner loop: focused behavior tests

| id | behavior | traces | kind | layer | state | test | task |
| --- | --- | --- | --- | --- | --- | --- | --- |
| U1 | The centralized policy distinguishes guest and authenticated `ALLOWED`, `LIMITED`, `AUTH_REQUIRED`, and `DENIED` decisions without trusting a client user id | FR-001, FR-004, FR-011 | example | unit | PASS | `tests/unit/guestPolicy.test.ts::policy decision matrix` | T004 |
| U2 | The policy allows the specified local SQL capabilities and marks only comparison and deterministic SQL-to-Code as limited | FR-004, FR-005, FR-009 | example | unit | PASS | `tests/unit/guestPolicy.test.ts::guest capability matrix` | T004 |
| U3 | Guest credentials are server-issued, opaque, delivered only in the protected cookie, and use the required cookie attributes | FR-002 | example | integration | PENDING | `tests/unit/guestAccessApi.test.ts::credential issuance and cookie attributes` | T005, T016 |
| U4 | Missing, malformed, forged, or revoked guest credentials resolve to no guest identity | FR-001, FR-002 | example | unit | PENDING | `tests/unit/guestAccessApi.test.ts::invalid credentials` | T005, T016 |
| U5 | A guest credential and its counters expire at the 24-hour inactivity boundary, not on editor activity or renders | FR-003 | example | unit | PENDING | `tests/unit/guestAccessApi.test.ts::idle expiry boundary` | T005, T016 |
| U6 | Valid authentication revokes/rotates the guest credential rather than promoting it to an authenticated identity | FR-002, FR-022 | example | integration | PENDING | `tests/unit/guestTransition.test.tsx::guest credential rotation` | T016, T043 |
| U7 | Cookie-authenticated state-changing requests reject invalid cross-site origin/CSRF evidence | FR-002 | example | unit | PASS | `tests/unit/guestCsrf.test.ts::valid and invalid origin evidence`; `tests/unit/sessionCookie.test.ts::invalid origin evidence` | T006 |
| U8 | Guest model access depends on actual processing location: device-local Ollama is allowed; BYOK, cloud, and server-proxied paths are denied | FR-006, FR-008 | example | unit | PASS | `tests/unit/guestLocalInference.test.ts::processing boundary matrix` | T017 |
| U9 | Guest SQL and credentials are absent from persistent local storage and cloud-save requests; only non-sensitive preferences may persist | FR-015, FR-016 | example | component | PENDING | `tests/unit/dbAssistantChatHistoryStorage.test.ts::guest tab scope`; `tests/unit/sqlComparisonStorage.test.ts::guest baseline cleanup`; server-expiry/request boundary still pending | T018 |
| U10 | Expiry clears guest authorization and temporary work and offers a new guest session or sign-in | FR-003, FR-018 | example | component | PENDING | `tests/unit/guestDataRetention.test.ts::expiry cleanup and recovery` | T018 |
| U11 | A locked feature remains discoverable, renders a contextual explanation, and does not issue its protected request | FR-019, FR-020 | example | component | PENDING | `tests/unit/guestNavigation.test.tsx`; `tests/unit/guestRestrictionDialog.test.tsx` | T024, T025 |
| U12 | Guest-facing localization keys resolve to non-empty English and Vietnamese text | FR-024 | example | unit | PENDING | `tests/unit/guestLocalization.test.ts::all guest strings in both locales` | T026 |
| U13 | Usage-limit UI renders authoritative `used`, `limit`, and `remaining` values and working account actions | FR-021 | example | component | PENDING | `tests/unit/guestUsageLimitDialog.test.tsx::structured usage response` | T027 |
| U14 | Every in-scope Next.js route rejects missing, expired, or guest identity before protected work | FR-007, FR-008, FR-012 | example | integration | PENDING | `tests/unit/guestProtectedRoutes.test.ts::route access matrix` | T033 |
| U15 | The Java API independently rejects direct protected requests from guests and unauthenticated callers before side effects | FR-007, FR-008, FR-012 | example | integration | BLOCKED — Java API source/test service unavailable (T003/T042) | `tests/integration/guestAccessApi.contract.test.ts::direct authorization` | T036, T042 |
| U16 | Client-supplied user/workspace identifiers cannot change the authenticated owner or disclose another user's data | FR-013 | example | integration | BLOCKED — authoritative ownership enforcement is external | `tests/unit/guestOwnership.test.ts`; `tests/integration/guestAccessApi.contract.test.ts` | T035, T036 |
| U17 | Each limited feature permits exactly three successful uses and refuses the next use | FR-009, FR-010 | example | integration | BLOCKED — authoritative counters require the Java service | `tests/unit/guestUsageReservation.test.ts::per-feature success boundary` | T034, T036 |
| U18 | Only successful operations consume uses; failed work, editor keystrokes, and renders do not | FR-010 | example | integration | BLOCKED — authoritative counters require the Java service | `tests/unit/guestUsageReservation.test.ts::successful operation accounting` | T034, T036 |
| U19 | Concurrent reservations preserve `committed + active reservations <= cap` at the final-use boundary | FR-010 | example | integration | BLOCKED — shared atomic storage is unavailable | `tests/unit/guestUsageReservation.test.ts::concurrent final use`; `tests/integration/guestAccessApi.contract.test.ts` | T034, T036 |
| U20 | An accepted retry with the same key and input reuses its outcome; the same key with different input is rejected | FR-010 | example | integration | BLOCKED — authoritative idempotency is external | `tests/unit/guestUsageReservation.test.ts::idempotency key reuse` | T034, T036 |
| U21 | A confirmed operation failure releases its reservation | FR-010 | example | integration | BLOCKED — reservation state is owned by the Java service | `tests/unit/guestUsageReservation.test.ts::confirmed failure release` | T034, T036 |
| U22 | An abandoned reservation releases capacity when its lease expires | FR-010 | example | integration | BLOCKED — reservation state is owned by the Java service | `tests/unit/guestUsageReservation.test.ts::reservation lease expiry` | T034, T036 |
| U23 | A limited operation fails closed before work when authoritative quota state is unavailable | FR-010 | example | integration | BLOCKED — authoritative quota state is external | `tests/unit/guestUsageReservation.test.ts::quota service unavailable` | T034, T036 |
| U24 | Guest usage never charges or changes authenticated-user quotas | FR-011 | example | integration | BLOCKED — verify against authoritative service when available | `tests/unit/guestUsageReservation.test.ts::guest and account quota isolation` | T034, T036 |
| U25 | Configured input-size and local-analysis-complexity safeguards reject out-of-range operations | FR-009, FR-014 | example | integration | PENDING | `tests/unit/guestProtectedRoutes.test.ts::resource safeguard boundaries` | T033 |
| U26 | Abuse rate limiting is independent of feature-use caps and returns `Retry-After` when supplied | FR-014 | example | integration | BLOCKED — authoritative abuse controls are external | `tests/unit/guestProtectedRoutes.test.ts::rate-limit response`; `tests/integration/guestAccessApi.contract.test.ts` | T033, T036 |
| U27 | Structured refusal responses identify feature/reason and omit SQL, credentials, stack traces, and internal details | FR-014 | example | integration | PENDING | `tests/unit/guestProtectedRoutes.test.ts::safe error body` | T033 |
| U28 | Refusal audit records contain only minimum operational fields and exclude SQL, credentials, and raw request bodies | FR-017 | example | integration | BLOCKED — backend audit persistence is external | `tests/integration/guestAccessApi.contract.test.ts::minimal audit record` | T033, T036 |
| U29 | Guest operations do not create cloud history, projects, workspaces, or other account-owned resources | FR-007, FR-015 | example | integration | PENDING | `tests/unit/guestProtectedRoutes.test.ts::no guest persistence side effects` | T033 |
| U30 | Return-path validation rejects external, malformed, and protocol-relative destinations and uses a safe fallback | FR-022 | example | unit | PENDING | `tests/unit/safeReturnPath.test.ts::safe destination boundaries` | T044 |
| U31 | No transfer request is sent until the authenticated visitor explicitly selects items and confirms transfer | FR-023 | example | component | PENDING | `tests/unit/guestWorkTransfer.test.ts::consent and selection gate` | T045 |
| U32 | Transfer payload validation rejects invalid schema, item count, and total size | FR-023 | example | integration | BLOCKED — authoritative server validation is external | `tests/unit/guestWorkTransfer.test.ts::payload validation`; `tests/integration/guestAccessApi.contract.test.ts` | T036, T045 |
| U33 | Transfer ownership is derived from the authenticated identity, not a client-supplied owner id | FR-013, FR-023 | example | integration | BLOCKED — authoritative ownership enforcement is external | `tests/integration/guestAccessApi.contract.test.ts::transfer ownership` | T036, T045 |
| U34 | Duplicate transfer items are reported without silently overwriting existing account data | FR-023 | example | integration | BLOCKED — full transfer behavior requires the Java service | `tests/unit/guestWorkTransfer.test.ts::duplicate item result`; `tests/integration/guestAccessApi.contract.test.ts` | T036, T045 |
| U35 | A partial transfer failure preserves every skipped or failed local item | FR-023 | example | component | PENDING | `tests/unit/guestWorkTransfer.test.ts::partial failure preserves local items` | T045 |
| U36 | A local source item is cleared only after the server confirms its successful transfer | FR-023 | example | component | PENDING | `tests/unit/guestWorkTransfer.test.ts::clear after confirmed success` | T045 |
| U37 | The Phase 0 report classifies discovered routes and records direct evidence or an explicit external verification gap | FR-026 | example | integration | PENDING | T014 review of `research.md` and `contracts/guest-access-api.md` | T011-T014 |
| U38 | Existing authenticated session, history, settings, and quota behavior remains unchanged | FR-011, FR-027 | example | integration | BASELINE | `tests/unit/backendApi.test.ts`; `tests/unit/application-session-refresh.test.ts`; `tests/unit/application-signout.test.ts` | T002, T033 |
| U39 | Guest navigation and restriction flows expose no subscription, payment, billing, paid-package, or AI-credit actions | FR-027 | example | component | PENDING | `tests/unit/guestNavigation.test.tsx::no billing or subscription actions` | T025 |
| U40 | Guest dialogs and controls have visible focus, keyboard operation, accessible names/status, and usable dismissal | FR-025 | example | component | PENDING | `tests/unit/guestRestrictionDialog.test.tsx::keyboard and assistive semantics` | T024, T054 |
| U41 | Complexity analysis for queries with more than 50 tables meets the plan's one-second target | FR-005, SC-002 | example | unit | PENDING | `tests/unit/complexityScorer.baseline.test.ts::large query analysis timing` | T015, T053 |
| U42 | Relationship-graph rendering for more than 50 tables meets the plan's one-second target | FR-005, SC-002 | example | unit | PENDING | `tests/unit/relationshipGraphLayout.test.ts::large graph layout timing` | T015, T053 |

## Invariants and edge cases

- The 24-hour idle-expiry boundary, malformed/replayed credentials, and cleared
  usage counters are covered by U4-U5.
- Retry after an accepted timeout, same key with different input, confirmed
  failure, and lease expiry are covered by U20-U23.
- Offline deep links retain local restriction messaging in A8/U11; sign-in in a
  stale tab must converge on the authenticated identity in A16/U6.
- Resource-size/complexity safeguards and a separate abuse rate limit are covered
  by U25-U26. Actual provider destination, not the feature label, is covered by
  A4/U8.
- Declined transfer, invalid/external return paths, dismissible dialogs, locale,
  theme, and viewport variations are covered by A6/A9/A17/A19 and U30-U40.

## Coverage gaps and blocked evidence

- Every FR-001-FR-027 and SC-001-SC-012 identifier is traced above; no
  specification requirement is unplanned.
- Full direct-service proof for A10-A14/A18/A21 and U15-U26/U28/U32-U34 is
  blocked by the external Java API dependency (T003/T042). Do not report those
  behaviors as covered by mocks.
- A9/U40 browser-level accessibility and responsive checks require the manual
  quickstart because the verified test profile has no E2E runner.
- The pre-feature baseline is now green: 128 test files and 1,206 tests pass.
  The earlier 12 failures were test-only mismatches and async cleanup issues;
  no application behavior was changed to obtain the green baseline.

## Out of scope

- Payment, billing, subscription, and AI-credit behavior is excluded by FR-027;
  U39 verifies that guest flows do not introduce those actions.
- Production proof for Java API authorization, ownership, usage atomicity,
  reservation lifecycle, audit privacy, and transfer ownership is blocked until
  the owner/source and compatible test service are supplied (T003/T042). Mocks
  cannot satisfy that evidence requirement.
- The verified profile has no E2E, coverage, mutation, or contract runner.
  Accessibility and responsive browser checks therefore also require the
  manual quickstart validation in T054.
- The >50-table one-second goal comes from `plan.md`; U41-U42 preserve it without
  changing the product acceptance criteria.

## Verification commands

Copied from `.specify/memory/tdd-profile.md`:

- Single test: `npm test -- {file} -t "{name}"`
- Single file: `npm test -- {file}`
- Full suite: `npm test` (128 files and 1,206 tests pass)
- Coverage: `null` (provider unavailable)
- Mutation: `null` (tool unavailable)
