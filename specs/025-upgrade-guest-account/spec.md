# Feature Specification: Guest Account Upgrade

**Feature Branch**: `develop`

**Created**: 2026-12-09

**Status**: Draft

**Input**: User description: [upgrade-guest-account.prompt.md](../../docs/ui-prompts/20261209/upgrade-guest-account.prompt.md) — upgrade guest access into a secure, bounded product preview with clear registration paths.

## Clarifications

- Guest access may include processing that runs entirely on the visitor's device, including a locally configured Ollama model. Bring-your-own-key (BYOK) features require sign-in. Guests must not use server-held provider credentials or server-side AI capacity.
- Guest access is a distinct, anonymous identity backed by a server-verifiable, expiring session; it is not a registered account or a client-supplied user identity.
- This specification expands the earlier Guest Access Mode requirements. Where the policies differ, this specification's local-inference and BYOK decisions apply.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Explore core SQL tools as a guest (Priority: P1)

A visitor opens QueryPilot AI without an account and wants to evaluate its core SQL tools. They can enter SQL, receive local analysis, explore supported visualizations, and export permitted results without registering or creating a cloud-saved identity.

**Why this priority**: A useful, low-friction preview is the central value of guest access.

**Independent Test**: Start a fresh anonymous session, analyze a representative SQL statement, view its available local analysis and visualization, and export a result without signing in.

**Acceptance Scenarios**:

1. **Given** a visitor without an authenticated session, **When** they open the application, **Then** they enter a clearly identified guest experience without creating a registered account.
2. **Given** a guest, **When** they edit SQL and run local parsing, formatting, validation, or supported analysis, **Then** the result is available without an account and without saving query content to a cloud account.
3. **Given** a guest with an eligible local analysis result, **When** they export it, **Then** the export completes without requiring registration.
4. **Given** a guest uses a locally configured Ollama model for a feature that runs entirely on their device, **When** they invoke that feature, **Then** it remains available; this permission does not extend to BYOK or server-side AI services.

### User Story 2 - Understand and act on access restrictions (Priority: P1)

A guest discovers a feature that requires an account or has a preview limit. The interface explains the restriction, what remains available, and how to sign in or create an account, without making the application feel broken.

**Why this priority**: Clear, consistent feedback preserves product discovery while preventing guests from mistaking intentional restrictions for failures.

**Independent Test**: As a guest, activate representative account-only, server-side AI, and usage-limited features; verify the correct explanation, remaining usage where applicable, and working sign-in and registration actions.

**Acceptance Scenarios**:

1. **Given** a guest viewing navigation, **When** account-only features are listed, **Then** permitted tools remain available and restricted features remain discoverable with a lock indicator and a concise explanation.
2. **Given** a guest activates an account-only feature, **When** access is refused, **Then** a contextual message identifies the feature and account requirement and offers registration, sign-in, and a way to continue exploring.
3. **Given** a guest has reached a limited feature's usage cap, **When** they try that feature again, **Then** the interface shows the usage and cap and offers registration and sign-in.
4. **Given** a guest is signed out and opens a restricted feature directly, **When** the destination loads, **Then** the application shows the same restriction experience instead of private content, a broken view, or an unexplained failure.
5. **Given** a guest, **When** they view the application chrome or use a restriction dialog, **Then** their guest status and sign-in and registration actions are clear, and all messages remain understandable with keyboard-only navigation, assistive technology, either supported language, and supported screen sizes and themes.

### User Story 3 - Keep guest access within safe limits (Priority: P1)

The application operator needs anonymous visitors to use approved preview capabilities without reaching private account data, protected AI services, or unbounded shared resources.

**Why this priority**: A front-end-only restriction could be bypassed and expose private data or shared services to unauthorized use.

**Independent Test**: Make direct requests to representative protected services with no session, an expired session, a guest session, forged user or workspace identifiers, and an authenticated session; verify each response and side effect match the access policy.

**Acceptance Scenarios**:

1. **Given** a guest or unauthenticated caller, **When** they directly request a protected AI, history, project, saved-analysis, team, settings, or private-account operation, **Then** the service rejects the request before disclosing data or performing the protected action.
2. **Given** a caller supplies another person's user or workspace identifier, **When** they request that person's data, **Then** access is refused and no private data is disclosed.
3. **Given** a guest invokes a limited feature concurrently from multiple tabs or requests, **When** the requests compete for the final permitted use, **Then** the guest cannot exceed the configured limit.
4. **Given** a limited operation fails after a usage reservation, **When** the failure is confirmed, **Then** the reserved use is released and the guest receives a clear error.
5. **Given** a guest request is refused, **When** the event is recorded for operational review, **Then** the record contains only the minimum information needed to identify the refusal and does not contain SQL text, credentials, or other sensitive query content.
6. **Given** an unauthorized or over-limit request, **When** the service rejects it, **Then** the response identifies the feature and refusal reason and includes usage and limit details when applicable, without revealing internal details.

### User Story 4 - Sign in without losing chosen local work (Priority: P2)

A guest decides to register or sign in. After identity is validated, the application refreshes access, safely returns them to their destination, and preserves only local work they explicitly choose to transfer.

**Why this priority**: A predictable transition supports registration while protecting private account data and respecting user consent.

**Independent Test**: Sign in from a restricted-feature prompt and register from the guest workspace; verify session rotation, refreshed permissions, safe navigation, and consent-bound data transfer.

**Acceptance Scenarios**:

1. **Given** a guest completes sign-in or registration, **When** the identity is validated, **Then** the guest session is replaced, access and navigation are refreshed, and the application does not treat the guest session as an authenticated identity.
2. **Given** the visitor has local SQL work, **When** they decline transfer during registration, **Then** no query content is uploaded as part of the transition.
3. **Given** the visitor explicitly selects local work to transfer, **When** the application validates the selection and ownership, **Then** only the selected, permitted content is transferred and duplicate saved entries are avoided.
4. **Given** the visitor's previous destination is unsafe or no longer permitted, **When** sign-in completes, **Then** the application uses a safe destination instead of redirecting to an untrusted location or exposing another user's data.

### User Story 5 - Verify existing access boundaries before changes (Priority: P1)

Before implementation changes, the maintainer needs an evidence-based picture of current authentication, guest behavior, APIs, navigation, persistence, and security gaps so the upgrade can reuse existing services and preserve signed-in behavior.

**Why this priority**: The application already has authentication and guest-access work; an inventory is necessary to avoid duplicating identity systems or overlooking a protected endpoint.

**Independent Test**: Review a discovery report that inventories current identity and authorization behavior, public and protected endpoints, AI entry points, frontend navigation, persistence, and verified gaps, and maps each endpoint to an access category.

**Acceptance Scenarios**:

1. **Given** implementation has not started, **When** Phase 0 discovery is completed, **Then** the maintainer receives the current architecture and security-gap report, including endpoints classified as public, guest-allowed, authenticated-only, or admin-only.
2. **Given** the endpoint inventory is complete, **When** each protected path is checked directly, **Then** any anonymous access to protected AI infrastructure or private user data is reported as a gap rather than assumed to be protected by the interface.
3. **Given** the guest-access upgrade is implemented, **When** existing authenticated workflows are exercised, **Then** their existing behavior remains unchanged unless access policy explicitly requires otherwise.

### Edge Cases

- A missing, malformed, expired, or replayed guest credential is treated as unauthenticated; it never becomes a registered identity.
- A guest session expires after 24 hours of inactivity; its usage counters expire with it, and an expired session cannot access guest-limited services.
- Retrying the same limited operation after a timeout does not consume an additional use when the first attempt has already been accepted.
- A guest opens a deep link while offline; local access messaging remains available and does not depend on a successful server response.
- Multiple tabs act on a session concurrently or one tab signs in while another still displays guest UI; the application converges on the current identity and does not preserve stale guest permissions.
- A guest exceeds configured SQL size or local-analysis complexity safeguards; the application refuses or guides the operation without counting editor keystrokes or UI renders as usage.
- A feature can use either a local or server-side provider; guest policy is determined by the actual processing destination, not by a feature's name.
- BYOK is not available to guests; local inference does not expose server-held credentials or invoke protected server-side AI services.
- A registration return destination is missing, malformed, or external; the application uses a safe in-application destination.
- The guest dismisses an access dialog or declines registration; they remain in the guest experience without partial authentication or data transfer.
- The guest changes language, color theme, or viewport size; access explanations remain complete and usable in Vietnamese and English, light and dark themes, and desktop, tablet, and mobile layouts.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The application MUST distinguish an anonymous guest from an authenticated user and MUST never treat a client-supplied user identifier as proof of identity.
- **FR-002**: The application MUST create a guest session for an anonymous visitor using a cryptographically random, unguessable, server-verifiable credential that is protected from page-script access, sent only over secure connections, protected against cross-site misuse, and rotated when guest access transitions to an authenticated identity.
- **FR-003**: A guest session MUST expire after 24 hours of inactivity. Expiration MUST invalidate its credential and guest usage counters.
- **FR-004**: The application MUST maintain a centralized, explicit access policy that classifies each feature for guests and authenticated users as allowed, limited, authentication-required, or denied.
- **FR-005**: Guests MUST be able to use the SQL editor, formatting, local validation and parsing, basic SQL analysis, relationship and JOIN visualization, CTE and subquery analysis, complexity metrics, locally processed lifecycle and schema visualization, basic SQL Before/After comparison, deterministic local SQL-to-Code generation, and permitted local exports, subject to resource safeguards and the limits in FR-009.
- **FR-006**: Guests MAY use local processing, including a locally configured Ollama model, only when the operation runs on the visitor's device and does not use protected server-side AI infrastructure or credentials. BYOK features MUST require sign-in.
- **FR-007**: Guests MUST NOT access cloud query history, persistent query saving, cloud projects, personal or team workspaces, shared projects, saved analysis collections, cross-device synchronization, account-specific settings, or private account data.
- **FR-008**: Guests MUST NOT invoke server-side or cloud AI services, including AI explain, optimization, advanced analysis, database assistant, documentation consulting, RAG, cloud model selection, AI-powered generation or comparison, and AI usage history.
- **FR-009**: Guest limits for SQL Before/After comparison and SQL-to-Code generation MUST default to three successful uses per guest session for each feature. The input-size and local-analysis-complexity limits MUST be configurable without a frontend release.
- **FR-010**: Guest usage enforcement MUST be authoritative outside the browser. A limited operation MUST reserve usage atomically before execution, finalize it on success, release it on confirmed failure, prevent concurrent requests from exceeding the configured limit, and avoid charging a second use for an accepted idempotent retry. Editor keystrokes and interface renders MUST NOT count as uses.
- **FR-011**: Guest usage and feature policy MUST be separate from authenticated-user quotas and entitlements; guest checks MUST NOT charge or change registered-user quotas.
- **FR-012**: Every protected service operation MUST independently resolve identity and enforce its access policy, including direct requests that bypass the interface. Protected operations MUST reject unauthorized access before returning private data or performing protected writes or AI calls.
- **FR-013**: Protected services MUST enforce ownership for user and workspace data and MUST reject forged or guessed identifiers that do not belong to the authenticated user.
- **FR-014**: Guest traffic MUST be subject to rate and resource safeguards. Authorization failures MUST use a structured, user-actionable response identifying the feature and refusal reason, and usage and limit details when applicable, without exposing internal details, credentials, query contents, or stack traces.
- **FR-015**: Guest operations MUST NOT create cloud-synchronized personal history, personal cloud projects, team content, or other account-owned resources.
- **FR-016**: Guest SQL and analysis results MUST remain temporary and local by default. Active work may remain in browser memory and tab-scoped session storage until the guest session expires; query text and credentials MUST NOT be stored in persistent local storage. Persistent local storage MAY hold non-sensitive display preferences only.
- **FR-017**: The server MAY retain the guest session, expiration, usage counters, and minimal security-abuse records needed to enforce and review access. It MUST NOT store sensitive query content in guest-session metadata or refusal records.
- **FR-018**: When guest access expires, the application MUST clear guest authorization state and temporary guest work, and MUST provide a clear path to begin a new guest session or sign in.
- **FR-019**: The application MUST provide a subtle, persistent guest-mode indicator with sign-in and create-account actions.
- **FR-020**: Restricted features MUST remain discoverable and MUST display a contextual explanation, account requirement, and available next actions instead of silently disappearing or appearing broken.
- **FR-021**: Reaching a guest usage limit MUST show the feature's current usage and configured limit and offer sign-in and registration paths.
- **FR-022**: Sign-in or registration MUST validate the authenticated identity, rotate guest credentials, refresh permissions and navigation, and return to the previous destination only when that destination is safe.
- **FR-023**: The application MUST preserve local work during registration only after explicit user consent, ownership and size validation, and confirmation that the selected content is eligible for transfer.
- **FR-024**: Guest-facing messages and flows MUST use the existing localization and design systems and support Vietnamese and English, light and dark themes, desktop, tablet, and mobile layouts.
- **FR-025**: Guest-facing controls and dialogs MUST be operable by keyboard, visibly indicate focus, and communicate restriction and usage information to assistive technology.
- **FR-026**: Before implementation, the project team MUST produce an architecture and security-gap inventory covering current authentication, guest behavior, public and protected APIs, AI endpoints, navigation, persistence, and endpoint access classifications.
- **FR-027**: The guest-access change MUST preserve existing authenticated behavior and MUST NOT introduce subscriptions, payments, billing, AI credit wallets, paid packages, or subscription upgrade/downgrade logic.

### Key Entities

- **Guest session**: An anonymous, expiring access context with a server-verifiable credential and feature-usage counters; it has no registered account identity and contains no query text.
- **Authenticated identity**: A user whose identity has been validated under the application's existing authentication policy and whose access remains subject to existing authorization and usage rules.
- **Feature access policy**: The guest and authenticated access rule for a named capability, including whether it is allowed, limited, requires authentication, or denied.
- **Guest usage record**: The count and reservation state for a limited feature within one guest session; it is not an authenticated-user quota.
- **Local working state**: Temporary SQL and analysis data kept in browser memory or tab-scoped storage unless a user explicitly selects eligible content for transfer.
- **Security event**: A minimal operational record of an access refusal or abuse-control event that excludes query content and secrets.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A first-time visitor can begin analyzing a supported SQL statement in the guest experience within 60 seconds, without entering credentials.
- **SC-002**: 100% of listed guest-allowed local SQL capabilities complete without requiring registration, subject to configured resource safeguards.
- **SC-003**: 100% of protected service operations reject guest or unauthenticated requests before disclosing private data, writing protected data, or invoking protected AI services.
- **SC-004**: Zero guest requests reach server-side AI capacity or protected credentials during the complete access-control test suite.
- **SC-005**: Under concurrent requests, no guest session completes more uses of a limited feature than its configured cap.
- **SC-006**: Each configured three-use feature permits the first three successful guest operations and refuses the next operation with the actual usage and limit displayed.
- **SC-007**: 100% of tested attempts to access another user's account or workspace data are refused without disclosing that data.
- **SC-008**: Guest status, restriction messages, and usage-limit messages are available in Vietnamese and English with no untranslated guest-facing text.
- **SC-009**: 100% of guest-visible controls and dialogs in the acceptance suite can be completed using keyboard-only navigation and are available to assistive technology.
- **SC-010**: Existing authenticated-user acceptance tests pass without guest-only restrictions or changes to registered-user quotas.
- **SC-011**: No guest SQL content is uploaded during registration unless the visitor explicitly selects it for transfer; all transferred content passes the defined eligibility checks.
- **SC-012**: The Phase 0 report classifies every discovered application endpoint in scope and identifies any verified anonymous access to protected data or services.

## Assumptions

- The existing authentication and account-verification policy will be reused; this feature does not replace account registration or sign-in.
- Guest usage counters last only for the lifetime of the guest session and are cleared when it expires. They are not shared across devices.
- A guest's SQL content and analysis results are temporary. Local work is not automatically uploaded during registration.
- Features using a visitor-configured local model are permitted only when processing stays on the visitor's device; BYOK and server-side AI are account-only.
- Existing signed-in permissions and any separate subscription entitlements remain governed by their current policies.
- The prior Guest Access Mode specification remains historical context; this upgrade is the source of truth for the guest identity, local-inference, BYOK, session, usage-limit, and data-transfer policies in this scope.
