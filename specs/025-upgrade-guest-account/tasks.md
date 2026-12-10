---
description: "Implementation tasks for the Guest Account Upgrade feature"
---

# Tasks: Guest Account Upgrade

**Input**: Design documents from `specs/025-upgrade-guest-account/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [data-model.md](./data-model.md), and [contracts/](./contracts/)

**Tests**: Tests are required by the feature specification. Follow [the TDD test list](./tdd/test-list.md); its test tasks are mandatory and each new behavior test must fail for the expected reason before implementation. The pre-feature full-suite baseline is now green after correcting the 12 pre-existing test failures without changing application behavior. The configured Java API is external to this checkout; mocks and local route tests do not prove its direct authorization or atomic quota behavior.

**Organization**: Tasks are grouped by user story. US5 (Phase 0 discovery) is scheduled first because the specification requires endpoint and security discovery before implementation changes.

**External dependency gate**: The Java API source and its shared durable store are not present in this repository. T003 must identify the owning repository and verify atomic session/usage support. Keep Java-service-dependent tasks blocked until that source or an owner-provided integration environment is available; do not replace the required service authority with frontend memory or mocks.

## Format

Every task follows `- [ ] T### [P?] [US#?] Description with exact file path(s)`.

- **[P]** means the task can run in parallel with other marked tasks because it uses different files and has no incomplete dependency.
- **[US#]** maps a story task to the corresponding user story in `spec.md`.
- Setup, foundational, and polish tasks do not carry a story label.

## Phase 1: Setup

**Purpose**: Prepare reusable test support and record the existing validation baseline.

- [X] T001 [P] Create shared guest-session, Java API mock, and fixed-clock test fixtures in `tests/unit/helpers/guestAccessFixtures.ts`.
- [X] T002 Run `npm test`, `npm run type-check`, and `npm run build`; record the baseline and pre-existing failures in `specs/025-upgrade-guest-account/quickstart.md`, including the authenticated-flow baseline for A22/U38.

---

## Phase 2: Foundational

**Purpose**: Establish policy and service contracts required by all user stories.

**Checkpoint**: Complete the external API gate and the shared policy/session primitives before story implementation.

- [ ] T003 **BLOCKED** — Java API source/owner, durable store, and atomic-write evidence are unavailable in this checkout. Confirm the Java API source repository, owner, durable store, and atomic conditional-write/transaction capability; record evidence and the integration boundary in `specs/025-upgrade-guest-account/research.md` and `specs/025-upgrade-guest-account/contracts/guest-access-api.md`; keep dependent service work blocked if unavailable.
- [X] T004 [P] Add failing tests for the centralized guest/authenticated policy matrix and allowed/limited capability catalog (TDD U1-U2) in `tests/unit/guestPolicy.test.ts`.
- [ ] T005 [P] Add failing tests for server-issued credentials, invalid credentials, the 24-hour idle-expiry boundary, revocation/rotation, and guest API responses (TDD U3-U6) in `tests/unit/guestAccessApi.test.ts`.
- [X] T006 [P] Add failing tests for cookie-authenticated state-changing requests with valid and invalid origin/CSRF evidence (TDD U7) in `tests/unit/guestCsrf.test.ts`.
- [X] T007 Define shared guest-session, access-decision, usage-limit, and structured-error types in `src/lib/guestAccessTypes.ts`.
- [X] T008 Implement the centralized feature-code policy and decision helpers in `src/lib/capabilities.ts`, using the guest local-inference and BYOK decisions from `specs/025-upgrade-guest-account/contracts/guest-access-api.md`.
- [ ] T009 Implement the server-only Java API adapter for guest session, policy, usage reservation, and transfer operations in `src/lib/guestAccessApi.ts`.
- [X] T010 Implement the reusable origin and CSRF validation helper in `src/lib/guestCsrf.ts`.

---

## Phase 3: User Story 5 - Verify existing access boundaries before changes (Priority: P1)

**Goal**: Produce an evidence-based inventory of authentication, endpoints, AI execution paths, browser persistence, and security gaps before feature implementation.

**Independent Test**: Review the Phase 0 report and confirm every discovered in-scope endpoint has an access classification and every identified gap is backed by a direct route/API check or clearly recorded external dependency.

### Discovery tasks

- [X] T011 [P] [US5] Inventory current Next.js routes and mapped Java API operations, classify them as `PUBLIC`, `GUEST_ALLOWED`, `LIMITED`, `AUTHENTICATED_ONLY`, or `ADMIN_ONLY`, and record the endpoint list in `specs/025-upgrade-guest-account/contracts/guest-access-api.md`.
- [X] T012 [P] [US5] Map each AI and embedding feature to its actual provider and execution location, including whether Ollama runs on the visitor device or through the application server, in `specs/025-upgrade-guest-account/research.md`.
- [X] T013 [P] [US5] Inventory browser memory, session storage, and persistent storage that can contain guest SQL or analysis; record each cleanup and transfer boundary in `specs/025-upgrade-guest-account/data-model.md`.
- [ ] T014 [US5] Check each available protected route directly without identity and with a guest session, then verify the A20-A21/U37 Phase 0 report classifies every discovered endpoint and distinguishes tested routes from the external Java API verification gap in `specs/025-upgrade-guest-account/research.md`.

**Checkpoint**: Do not start guest feature changes until T014 is reviewed and T003's external API gate is resolved or explicitly remains blocked.

---

## Phase 4: User Story 1 - Explore core SQL tools as a guest (Priority: P1)

**Goal**: Start a distinct guest session and allow approved local SQL work without registration or cloud persistence.

**Independent Test**: From a clean browser profile, enter guest mode, analyze and export a representative SQL statement, and verify only truly device-local inference is available.

### Tests for User Story 1

> Write these tests first and verify they fail before implementation.

- [ ] T015 [P] [US1] Add guest-entry/local-analysis/export tests (new behaviors must be red first; TDD A1-A3) and baseline characterizations for the >50-table analysis/graph performance targets (U41-U42) in `tests/unit/guestAccess.test.tsx`, `tests/unit/complexityScorer.baseline.test.ts`, and `tests/unit/relationshipGraphLayout.test.ts`.
- [ ] T016 [P] [US1] Add failing tests for server-issued guest credentials, cookie security attributes, the 24-hour inactivity boundary, invalid credentials, revocation, and session rotation (TDD U3-U6) in `tests/unit/sessionCookie.test.ts`.
- [X] T017 [P] [US1] Add failing tests proving visitor-device Ollama remains allowed while BYOK and server-proxied model requests are denied to guests (TDD A4/U8) in `tests/unit/guestLocalInference.test.ts`.
- [ ] T018 [P] [US1] **PARTIAL** — guest assistant history and SQL comparison state are tab-scoped and clear on identity change; authoritative expiry cleanup/recovery awaits T003/T019/T020. Add remaining tests for the server-expiry/request boundary (TDD A2/U9-U10).

### Implementation for User Story 1

- [ ] T019 [US1] Update `src/lib/sessionCookie.ts` to use a server-issued, unguessable guest credential, enforce server-verifiable expiry, and support revocation/rotation without storing query content.
- [ ] T020 [US1] Update `src/app/api/session/route.ts` to create or resume the backend-authoritative guest session and set or clear its protected cookie only after the backend response is validated.
- [ ] T021 [US1] Update `src/lib/demoAuth.ts` so guest identity is resolved from the server session and the local-storage marker is not treated as authorization.
- [X] T022 [P] [US1] Update `src/lib/ai/aiService.ts` and `src/lib/capabilities.ts` so guest model use is allowed only for confirmed visitor-device execution and BYOK/server-side provider paths require sign-in.
- [ ] T023 [US1] **PARTIAL** — `src/lib/ai/databaseAssistant/chatHistoryLocalStorage.ts` and `src/lib/sql/sqlComparisonStorage.ts` now keep guest query-bearing data tab-scoped and clear it on identity change; wire authoritative expiry cleanup when T019/T020 are available.

**Checkpoint**: A guest can use the permitted local SQL preview and cannot gain identity or persistence authority by editing browser storage.

---

## Phase 5: User Story 2 - Understand and act on access restrictions (Priority: P1)

**Goal**: Keep restricted capabilities discoverable and explain account requirements and usage limits in a clear, localized experience.

**Independent Test**: As a guest, activate an account-only feature and exhaust each limited feature; verify contextual prompts, accurate usage counts, and working sign-in/registration actions without protected requests.

### Tests for User Story 2

> Write these tests first and verify they fail before implementation.

- [X] T024 [P] [US2] Add failing tests for account-required dialog content, deep-link restriction, dismissal, sign-in/registration/continue actions, and keyboard/assistive semantics (TDD A6/A8/A9, U11/U40) in `tests/unit/guestRestrictionDialog.test.tsx`.
- [ ] T025 [P] [US2] Add failing tests for visible locked navigation, permitted tools, lock indicators, guest identity actions, and absence of billing/subscription actions (TDD A1/A5/A9, U11/U39) in `tests/unit/guestNavigation.test.tsx`.
- [ ] T026 [P] [US2] Add failing English/Vietnamese coverage and responsive/theme checks for guest indicator, restriction, and usage-limit messages (TDD A9/U12) in `tests/unit/guestLocalization.test.ts`.
- [ ] T027 [P] [US2] Add failing tests for authoritative usage-limit values, cap, remaining uses, structured refusal details, and CTA actions (TDD A7/A15/U13/U27) in `tests/unit/guestUsageLimitDialog.test.tsx`.

### Implementation for User Story 2

- [X] T028 [P] [US2] Create the reusable account-required dialog in `src/components/guest/GuestRestrictionDialog.tsx` with feature-specific reason and registration/sign-in/continue actions. (Named separately because `src/components/auth/GuestAccessDialog.tsx` is the existing guest-entry disclosure.)
- [ ] T029 [P] [US2] Create the guest usage-limit dialog in `src/components/guest/GuestUsageLimitDialog.tsx` with current use, configured cap, remaining uses, and registration/sign-in actions.
- [ ] T030 [US2] Connect policy decisions and structured access errors to the dialogs through `src/lib/useCapabilityLock.ts`.
- [ ] T031 [US2] Update `src/components/Sidebar.tsx` to keep restricted features visible, show lock indicators and concise tooltips, and display guest-mode actions.
- [ ] T032 [US2] Add localized guest indicator, restriction, usage-limit, and accessibility text to `src/locales/en.ts` and `src/locales/vi.ts`.

**Checkpoint**: Guests receive immediate, accessible feedback for locked and limited features without relying on a server round-trip to explain a known restriction.

---

## Phase 6: User Story 3 - Keep guest access within safe limits (Priority: P1)

**Goal**: Enforce identity, ownership, usage caps, and abuse safeguards at every server boundary.

**Independent Test**: Directly call protected routes with missing, invalid, expired, guest, and forged ownership credentials; verify rejection before private data, protected writes, or server-side AI execution, and verify concurrent limited requests never exceed the cap.

### Tests for User Story 3

> Write these tests first and verify they fail before implementation.

- [ ] T033 [P] [US3] Add failing direct-request tests for protected AI/history/project/workspace/team/settings/account routes, authenticated control cases, safe structured errors, resource/rate-limit responses, and privacy-minimized refusal data (TDD A10/A14-A15, U14/U25-U29) in `tests/unit/guestProtectedRoutes.test.ts`.
- [ ] T034 [P] [US3] Add failing tests for per-feature three-use boundaries, success-only charging, concurrency, idempotent retry, reservation release/expiry, fail-closed behavior, and separation from authenticated quotas (TDD A12-A13, U17-U24) in `tests/unit/guestUsageReservation.test.ts`.
- [ ] T035 [P] [US3] Add failing tests for forged user/workspace identifiers and cross-user access denial (TDD A11/U16) in `tests/unit/guestOwnership.test.ts`.
- [ ] T036 [US3] Add Vitest integration examples for direct Java API denial, ownership, guest-session validation, atomic usage caps, reservation lifecycle, rate-limit/resource responses, privacy-minimized audit, and transfer validation/ownership/idempotency (TDD A10-A14/A18, U15-U29/U32-U36) in `tests/integration/guestAccessApi.contract.test.ts`; keep blocked until T003 provides the service/test environment.

### Implementation for User Story 3

- [ ] T037 [US3] Implement the server-side identity and feature-policy guard in `src/lib/guestAccessGuard.ts`, using the external API contract and failing closed when authoritative state is unavailable.
- [ ] T038 [P] [US3] Apply the guard before work begins in `src/app/api/ai/generate/route.ts`, `src/app/api/ai/generate/stream/route.ts`, `src/app/api/ai/embed/route.ts`, and every additional AI route listed in `specs/025-upgrade-guest-account/contracts/guest-access-api.md`.
- [ ] T039 [P] [US3] Apply the guard and ownership checks to `src/app/api/history/route.ts` and every private Next.js proxy route listed in `specs/025-upgrade-guest-account/contracts/guest-access-api.md`.
- [ ] T040 [US3] Implement atomic reserve, commit, release, lease-expiry, and idempotency handling in `src/lib/guestUsage.ts`, then connect it to the SQL comparison and deterministic SQL-to-Code call sites identified in `specs/025-upgrade-guest-account/contracts/guest-access-api.md`.
- [ ] T041 [P] [US3] Implement safe structured authorization/limit errors and privacy-minimized security event recording in `src/lib/guestAccessErrors.ts` and `src/lib/guestAccessAudit.ts`.
- [ ] T042 [US3] After T003 and T036, run `tests/integration/guestAccessApi.contract.test.ts` against the Java test service and record evidence for A10-A14/A18, including direct authorization, ownership, concurrent caps, reservation release, privacy-minimized audit, transfer ownership, and protected-service non-invocation in `specs/025-upgrade-guest-account/quickstart.md`.

**Checkpoint**: Do not claim production security completion based only on mocked Next.js tests; T042 requires a contract-compatible Java service and T003's external dependency resolution.

---

## Phase 7: User Story 4 - Sign in without losing chosen local work (Priority: P2)

**Goal**: Rotate guest identity on authentication, safely refresh permissions, and transfer only explicitly selected and validated local work.

**Independent Test**: Sign in from a guest restriction prompt, decline transfer and verify no upload; then select one eligible item and verify only that item is assigned to the authenticated identity after server confirmation.

### Tests for User Story 4

> Write these tests first and verify they fail before implementation.

- [ ] T043 [P] [US4] Add failing tests for validated guest-to-authenticated rotation, stale-tab refresh, and permission re-resolution (TDD A16/U6) in `tests/unit/guestTransition.test.tsx`.
- [ ] T044 [P] [US4] Add failing tests rejecting external, malformed, and protocol-relative return destinations and verifying a safe fallback (TDD A19/U30) in `tests/unit/safeReturnPath.test.ts`.
- [ ] T045 [P] [US4] Add failing tests for no transfer before explicit consent/selection, eligible payload validation, server-derived ownership, duplicate handling, partial failure, and clear-after-confirmation (TDD A17-A18/U31-U36) in `tests/unit/guestWorkTransfer.test.ts`.

### Implementation for User Story 4

- [ ] T046 [P] [US4] Implement same-origin return-destination validation with a safe fallback in `src/lib/safeReturnPath.ts`.
- [ ] T047 [P] [US4] Implement the authenticated guest-work transfer adapter and client-side schema/size checks in `src/lib/guestWorkTransfer.ts`, relying on the Java API to derive ownership from the authenticated identity.
- [ ] T048 [P] [US4] Create the item-selection and explicit-consent transfer dialog in `src/components/guest/GuestWorkTransferDialog.tsx`.
- [ ] T049 [US4] Update `src/app/api/session/route.ts`, `src/lib/demoAuth.ts`, and `src/components/AppLayout.tsx` to rotate guest credentials after validated sign-in, refresh access/navigation, and use only a safe return destination.
- [ ] T050 [US4] Add localized transfer-selection, consent, validation, duplicate, and partial-failure messages to `src/locales/en.ts` and `src/locales/vi.ts`.
- [ ] T051 [US4] Update `src/lib/guestWorkTransfer.ts` to clear each local item only after a confirmed successful server response and preserve skipped or failed items.

**Checkpoint**: Authentication replaces rather than upgrades the guest credential; no local content is transferred without explicit selection and confirmation.

---

## Phase 8: Polish & Cross-Cutting Concerns

**Purpose**: Complete documentation, regression checks, localization, and end-to-end evidence.

- [ ] T052 [P] Add user-facing guest data, expiry, and feature-access guidance in `docs/guest-access.md`.
- [ ] T053 Run `npm test`, `npm run type-check`, and `npm run build`; record final results and known external-service limitations in `specs/025-upgrade-guest-account/quickstart.md`.
- [ ] T054 Verify the clean-profile first-analysis time for SC-001 and the quickstart acceptance scenarios for keyboard operation (TDD U40), assistive technology, English/Vietnamese, light/dark themes, and desktop/tablet/mobile layouts (TDD A1/A9); record results in `specs/025-upgrade-guest-account/quickstart.md`.
- [ ] T055 Reconcile the endpoint inventory, access classifications, and Java API evidence with the final implementation in `specs/025-upgrade-guest-account/contracts/guest-access-api.md`.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No prerequisites. T001 and T002 can run in parallel.
- **Foundational (Phase 2)**: Depends on Setup. T003 is the external Java API gate; T004-T006 are independent failing-test tasks, then T007-T010 establish shared types, policy, API adapter, and CSRF validation.
- **User Story 5 (Phase 3)**: Depends on the shared policy contract and T003. T011-T013 can run in parallel; T014 consolidates their findings. This phase must finish before feature implementation.
- **User Story 1 (Phase 4)**: Depends on Phase 3 and the session/API foundation. Tests T015-T018 precede implementation T019-T023.
- **User Story 2 (Phase 5)**: Depends on the guest identity from US1. Tests T024-T027 precede UI implementation. Restricted/usage dialogs must consume the established access and error contracts.
- **User Story 3 (Phase 6)**: Depends on T003, the US5 endpoint inventory, and the US1 server-verifiable session. Tests T033-T035 precede enforcement; T036 remains blocked until T003 identifies the compatible Java service/test environment. US2 presentation work and frontend US3 enforcement can be staffed in parallel after US1, but Java-dependent work and production claims require T036/T042 evidence.
- **User Story 4 (Phase 7)**: Depends on US1 session lifecycle, US2 entry points, and US3 authorization/transfer service contracts. Tests T043-T045 precede implementation.
- **Polish (Phase 8)**: Depends on the stories selected for release. Production sign-off also depends on the external Java API implementation and T042 evidence.

### User Story Dependencies

- **US5 (P1)**: First because its Phase 0 endpoint/security inventory is an explicit prerequisite to all feature implementation.
- **US1 (P1)**: Starts after US5 and the external API gate; provides guest identity and approved local preview.
- **US2 (P1)**: Starts after US1 so the access prompts can use the resolved guest state and policy.
- **US3 (P1)**: Starts after US5 and US1 session foundations; its server-side work can run in parallel with US2's UI work, but both must pass before release.
- **US4 (P2)**: Starts after the guest session, policy UI, and server authorization contracts are stable.

### Parallel Opportunities

- Setup: T001 and T002.
- Foundational tests: T004, T005, and T006.
- US5: T011, T012, and T013.
- US1 tests: T015, T016, T017, and T018.
- US2 tests: T024, T025, T026, and T027; dialog components T028 and T029 can also be implemented in parallel.
- US3 tests: T033, T034, and T035 can run in parallel; T036 follows the T003 external-service gate. After T037, route work T038 and T039 can proceed in parallel.
- US4 tests: T043, T044, and T045; helpers/dialog T046, T047, and T048 can proceed in parallel after those tests.
- Cross-story: After US1, US2's UI implementation can proceed alongside US3's backend-boundary work, subject to the dependencies above.

## Parallel Examples

### User Story 5

Run T011 (route classification), T012 (AI execution mapping), and T013 (browser-storage inventory) in parallel because they update separate artifacts.

### User Story 1

Run T015-T018 in parallel; they add failing tests in separate files before session, local-inference, and storage implementation starts.

### User Story 2

Run T024-T027 in parallel. After they fail, T028 and T029 can be implemented in parallel because the dialog components are separate files.

### User Story 3

Run T033-T035 in parallel. Defer T036 until T003 confirms a Java test service. After T037, run T038 and T039 in parallel because AI routes and private-data proxy routes are separate files.

### User Story 4

Run T043-T045 in parallel. After the tests fail, T046-T048 can be implemented in parallel; session wiring and transfer cleanup follow them.

## Implementation Strategy

### MVP First

The smallest safe preview is US5 discovery plus US1 local guest access, with the US3 protections required for every endpoint the preview can reach. US2's contextual restriction prompt is required before exposing locked features. Do not release a frontend-only guest mode while Java API enforcement or atomic guest limits remain blocked.

### Incremental Delivery

1. Complete baseline and foundational policy/session contracts.
2. Complete US5 endpoint and security discovery before code changes.
3. Deliver US1 guest entry and local SQL preview, with no persistent query data.
4. Deliver US2 discoverable restriction and usage-limit feedback.
5. Deliver US3 independent backend enforcement and prove concurrency/security behavior against the Java service.
6. Deliver US4 consent-based account transition.
7. Complete cross-cutting accessibility, localization, authenticated regression, and production validation.

### External Service Gate

The Java API source is not available in this repository. T003 must record its repository and owner and verify durable atomic storage before dependent service tasks proceed. If the service implementation is still unavailable, keep backend-dependent work blocked and amend this task list when the source repository is supplied; mocked tests alone cannot satisfy the security acceptance criteria.
