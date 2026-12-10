# Research: Guest Account Upgrade

## Decisions

### 1. Reuse the current Next.js session and capability surfaces

**Decision**: Extend the existing session and feature-locking patterns rather than creating a second sign-in flow. The current application is Next.js 15.5.18, React 19.0.3, and TypeScript 5.x. It has a Next.js session route and cookie helper, a capability policy helper, guest UI, English/Vietnamese locale files, and Vitest coverage. The configured Java API is reached through `API_BASE_URL`.

**Rationale**: Reusing these boundaries minimizes disruption to registered-user flows. Existing code includes a local-storage guest marker and a signed session cookie; neither client-held state nor a signed cookie alone can enforce concurrent usage caps or server-side revocation.

**Alternatives considered**: A new authentication provider or a second frontend identity system was rejected because the specification requires reuse of current authentication and the codebase already has session and policy surfaces.

**Repository evidence**: `src/lib/demoAuth.ts`, `src/lib/sessionCookie.ts`, `src/app/api/session/route.ts`, `src/lib/capabilities.ts`, `src/lib/useCapabilityLock.ts`, `src/components/Sidebar.tsx`, `src/components/auth/SignInPanel.tsx`, `src/locales/en.ts`, `src/locales/vi.ts`.

### 2. Make guest session state server-verifiable and revocable

**Decision**: Issue a cryptographically random opaque guest credential from the server, carry it only in a protected HTTP-only cookie, and maintain its authoritative session record in shared backend storage. Store a verifier/hash rather than a reusable raw credential in durable storage. Enforce the specified 24-hour inactivity expiry server-side, revoke/rotate the guest session on authentication, and protect cookie-authenticated state-changing requests against CSRF.

**Rationale**: Next.js guidance distinguishes stateless cookie sessions from database-backed sessions and describes the latter as more secure for revocation and durable state. OWASP recommends secure cookie attributes, idle timeouts, and regenerating session identifiers after privilege changes. Client storage and a signed, stateless cookie cannot support revocation and atomic per-session counters reliably.

**Alternatives considered**:

- Retaining only the current browser marker or a client-generated ID was rejected because the caller can change or forge it.
- Relying only on a stateless signed cookie was rejected for guest usage state because concurrent requests could exceed caps and expired/revoked sessions would be harder to invalidate.
- Creating a second authentication provider was rejected; the existing sign-in flow remains responsible for registered identities.

**Sources**: [Next.js authentication guide](https://nextjs.org/docs/app/guides/authentication), [Next.js data security guide](https://nextjs.org/docs/app/guides/data-security), [OWASP Session Management Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html), [OWASP CSRF Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html).

### 3. Enforce authorization at both application and service boundaries

**Decision**: Keep immediate guest feedback in the client, validate the session and policy in each relevant Next.js route handler, and require the Java API to independently authorize protected data and usage operations. Define stable feature codes and response semantics in the API contract; the user interface may display policy decisions but is never the enforcement authority.

**Rationale**: Next.js data-security guidance calls for authorization at the data-access boundary and re-verification of direct server actions. The current project has Next.js AI routes guarded by `requireAiSession` and proxies to the Java API for authenticated history/profile operations. Direct access to either boundary must not bypass policy.

**Alternatives considered**: UI-only guards and middleware-only authorization were rejected because direct route/API calls bypass those layers. A frontend-only copy of the feature matrix was rejected as an authority; any client-side policy is only for responsive presentation.

**Repository evidence**: `src/app/api/ai/generate/route.ts`, `src/app/api/ai/generate/stream/route.ts`, `src/app/api/ai/embed/route.ts`, `src/lib/ai/aiService.ts`, `src/lib/backendApi.ts`, `src/app/api/history/route.ts`.

### 4. Keep local inference separate from server-side AI and BYOK

**Decision**: Permit a guest to use configured Ollama only when its browser-called base URL is a loopback address (`localhost`, `127.0.0.1`, or `[::1]`). Require sign-in for remote Ollama endpoints, BYOK/cloud providers, protected server-side AI, and account-backed embedding/history features. Piper and OpenAI speech synthesis both run on the application server and are refused for guests.

**Rationale**: The product clarification permits device-local processing but excludes anonymous access to server-side infrastructure and protected credentials. The existing AI service supports multiple providers and its current guest capability policy denies model-backed features, so the endpoint/provider mapping must be checked rather than inferred from feature names.

**Alternatives considered**: Blocking every capability labelled “AI” was rejected because it would also block truly device-local inference. Allowing every Ollama URL was rejected because a configured Ollama host can be remote; only explicit loopback hosts qualify as visitor-device execution.

**Repository evidence**: `src/lib/ai/aiService.ts`, `src/lib/capabilities.ts`, `src/app/api/ai/`.

### 5. Put usage reservations and durable counters in the shared backend

**Decision**: Treat the configured Java API's shared durable store as the authority for guest sessions, per-feature counters, usage reservations, and minimal security events. Reserve atomically before a limited operation, use a unique operation key for retries, commit on success, release on confirmed failure, and expire abandoned reservations. Keep short-window abuse rate limiting distinct from the feature-use cap. Fail closed if authoritative quota state is unavailable.

**Rationale**: The frontend repository contains no configured database, ORM, Redis/Upstash, or distributed counter. Its API routes run in the Next.js server runtime, where process-local memory cannot guarantee a cap across concurrent requests or server instances. A conditional database write/transaction or equivalent backend atomic primitive can preserve the invariant `committed + active reservations <= cap`.

**Alternatives considered**:

- Browser storage or cookie claims were rejected because they can be changed and cannot coordinate concurrent requests.
- In-process counters were rejected because they are neither durable nor shared across server instances.
- Adding a new store to the Next.js repository was rejected until the Java API's existing store and transaction guarantees are confirmed; duplicating storage would create competing authorities.
- A short-window IP/session rate limit is not a substitute for the per-session feature quota.

**Sources**: [PostgreSQL transactions](https://www.postgresql.org/docs/current/tutorial-transactions.html), [PostgreSQL `INSERT ... ON CONFLICT`](https://www.postgresql.org/docs/current/sql-insert.html), [Redis atomic scripting](https://redis.io/docs/latest/develop/programmability/eval-intro/), [RFC 6585 (429 Too Many Requests)](https://www.rfc-editor.org/rfc/rfc6585).

### 6. Keep guest work temporary and make transfer explicit

**Decision**: Keep guest SQL and analysis in browser memory or tab-scoped storage, with no automatic cloud save. After authentication, transfer only individually selected eligible content after explicit confirmation; validate the payload and size server-side, assign ownership from the authenticated identity, make retries safe, and clear only items confirmed as transferred. Validate the post-login return destination as a safe in-application path.

**Rationale**: The user prompt requires consent and forbids automatic upload. Server-side validation, ownership checks, and safe return validation protect against tampered client data, cross-user writes, and open redirects. The current repository has browser-local history and comparison state, so Phase 0 must inventory all query-bearing stores before defining cleanup.

**Alternatives considered**: Silent merge on sign-in was rejected because users may be on shared devices and may not intend all local work to become account data. Trusting a client-supplied owner or guest ID was rejected because identity must come from the validated session.

**Sources**: [OWASP Input Validation Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Input_Validation_Cheat_Sheet.html), [OWASP IDOR Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Insecure_Direct_Object_Reference_Prevention_Cheat_Sheet.html), [OWASP Unvalidated Redirects and Forwards Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Unvalidated_Redirects_and_Forwards_Cheat_Sheet.html).

### 7. Reuse the existing guest UI and localization

**Decision**: Extend the existing guest indicator, lock notice, navigation, sign-in flow, and English/Vietnamese locale entries. Keep restricted features visible with contextual feedback, and cover keyboard and assistive-technology behavior in the acceptance suite.

**Rationale**: The current application already contains guest entry, a sidebar guest badge, capability-locking UI, and both locale dictionaries. Extending them preserves visual and language consistency.

**Repository evidence**: `src/components/auth/SignInPanel.tsx`, `src/components/Sidebar.tsx`, `src/lib/useCapabilityLock.ts`, `src/locales/en.ts`, `src/locales/vi.ts`.

## Phase 0 verification items

These are implementation prerequisites, not unresolved product policy:

1. Inventory all Next.js routes and Java API endpoints that can access private data, write account data, invoke AI/embedding services, or consume shared resources; classify each endpoint.
2. Confirm the Java API source/owner, its durable store, and whether that store supports atomic conditional writes or transactions for session and quota state. Do not substitute process-local counters if this capability is absent.
3. Map each AI feature to its actual provider and execution location. Permit guest use only for truly device-local processing; preserve server-side enforcement for all server-hosted/model-proxy paths.
4. Inventory every browser storage location that may contain guest SQL or analysis, including local assistant history and comparison state, and define cleanup at guest expiry and transfer.
5. Confirm the trusted proxy/IP source before setting abuse-limit keys; do not trust arbitrary forwarded-IP headers.

## Phase 0 findings

### Endpoint and access inventory

The local route inventory contains 18 route handlers. The auth, profile, settings, identity, and history routes below proxy fixed operations through `proxyBackendApi`; they do not enforce account ownership in the Next.js handler. `proxyBackendApi` forwards an `Authorization` header when present but does not forward the browser's session cookie. Their effective authorization therefore depends on the external Java API and has not been verified here.

| Route | Methods / Java operation | Target classification | Local evidence and verification status |
|---|---|---|---|
| `/api/session` | `POST`, `DELETE`; local session-cookie issue/clear, with `GET user/profile` used only to verify an application token | `PUBLIC` bootstrap/clear | The route currently signs a stateless `guest` cookie locally; it does not create, look up, expire, or revoke a Java guest record. |
| `/api/auth/login` | `POST` → `auth/login` | `PUBLIC` | Java credential validation is external and unverified. |
| `/api/auth/register` | `POST` → `auth/register` | `PUBLIC` | Java account creation is external and unverified. |
| `/api/auth/oauth` | `POST` → `auth/oauth` | `PUBLIC` | Java OAuth exchange is external and unverified. |
| `/api/auth/refresh` | `POST` → `auth/refresh` | `AUTHENTICATED_ONLY` | Java refresh-token validation is external and unverified. |
| `/api/auth/signout` | `POST` → `auth/signout` | `AUTHENTICATED_ONLY` | The client submits a refresh token; Java revocation behavior is external and unverified. |
| `/api/user/profile` | `GET`, `PATCH` → `user/profile` | `AUTHENTICATED_ONLY` | The proxy has no local identity guard; Java ownership enforcement is unverified. |
| `/api/user/settings` | `GET`, `PATCH` → `user/settings` | `AUTHENTICATED_ONLY` | The proxy has no local identity guard; Java ownership enforcement is unverified. |
| `/api/user/auth-identities` | `POST` → `user/auth-identities` | `AUTHENTICATED_ONLY` | The proxy has no local identity guard; Java ownership enforcement is unverified. |
| `/api/history` | `GET`, `POST`, `DELETE` → `history` | `AUTHENTICATED_ONLY` | The proxy has no local identity guard; Java ownership enforcement is unverified. |
| `/api/history/[id]` | `DELETE` → `history/{id}` | `AUTHENTICATED_ONLY` | The proxy has no local identity guard; Java ownership enforcement is unverified. |
| `/api/ai/generate` | `POST`; server-side cloud provider | `AUTHENTICATED_ONLY` | `requireAiSession` rejects missing and guest sessions before provider credential lookup. |
| `/api/ai/generate/stream` | `POST`; server-side cloud provider | `AUTHENTICATED_ONLY` | `requireAiSession` rejects missing and guest sessions before provider credential lookup. |
| `/api/ai/embed` | `POST`; server-side cloud provider | `AUTHENTICATED_ONLY` | `requireAiSession` rejects missing and guest sessions before provider credential lookup. |
| `/api/ai/docs-context` | `POST`; server-side embedding with an operator key | `AUTHENTICATED_ONLY` | `requireAiSession` rejects missing and guest sessions before embedding work. |
| `/api/ai/models` | `POST`; server-side provider-key model listing | `AUTHENTICATED_ONLY` | `requireAiSession` rejects missing and guest sessions before provider fetch. |
| `/api/ai/speech` | `POST`; server-side Piper or OpenAI | `AUTHENTICATED_ONLY` | Direct route test confirms guests are refused before parsing or synthesis for either engine. |
| `/api/ai/database-knowledge-context` | `POST`; in-memory lookup over a static index, no Java operation or model call | `GUEST_ALLOWED` | No identity guard; the route validates embedding values and bounds `topN`, but not embedding length. The returned corpus is non-account reference data. |

No current endpoint implements the required `LIMITED` reservation contract. SQL comparison and deterministic SQL-to-Code are currently client-side features; there is no shared Java quota endpoint in this checkout. No `ADMIN_ONLY` route was found in the enumerated API route handlers.

### AI and embedding execution map

| Feature/path | Provider and execution location | Guest boundary observed |
|---|---|---|
| General generation and streaming | Ollama calls `fetch` from the browser to the configured Ollama URL; cloud providers go through `/api/ai/generate` or `/api/ai/generate/stream`, where the server attaches its key. | Guest access is permitted only for configured Ollama loopback URLs; remote Ollama and cloud providers are locked, and the cloud proxy rejects guests independently. |
| Embeddings | Ollama calls the configured URL from the browser; OpenAI/Gemini calls go through `/api/ai/embed` and server credentials. | Cloud embedding route denies guests. Local Ollama execution location still needs validation of the configured URL. |
| Docs Consultant retrieval | `/api/ai/docs-context` embeds questions server-side with an operator key; answer generation uses the configured provider path. | Guest denied before server embedding. |
| Database AI Assistant retrieval | Browser-side Ollama creates an embedding; `/api/ai/database-knowledge-context` searches a static in-memory index; answer generation uses the configured provider. | Retrieval endpoint is currently open; assistant capability is currently locked for guests. |
| Speech | `/api/ai/speech` synthesizes on the application server with Piper or OpenAI, selected by server configuration. | The route now rejects guests for either engine before parsing or synthesis. |
| Model listing | `/api/ai/models` fetches provider model metadata from the application server using a server-held key. | Guest denied before provider fetch. |
| Format-error assistant | Hard-wired local provider path initiated by the browser. | Current capability catalog permits it to guests; verify the destination is actually the visitor's device before retaining that policy. |

### Browser storage and cleanup

- The persisted Zustand key `sqlvisualizer-store` contains only `settings` and `dialect`; live SQL fields and `analysisResult` are not serialized there. SQL/editor state otherwise remains in application memory.
- SQL Before/After comparison writes a SQL-bearing baseline snapshot to `sessionStorage` at `sql-visualizer:sql-comparison:baseline:v1`. It is tab-scoped and now clears on session-identity changes; server-authoritative expiry is not yet wired because T003/T019 remain blocked.
- Database Assistant conversations (including user question and assistant answer text) use `localStorage` for authenticated identities and `sessionStorage` for the guest partition. Guest history clears on session-identity changes; server-authoritative expiry cleanup remains pending.
- `complexityScoreList` persists numeric complexity scores, not SQL text. Global chat position, Database Assistant sidebar width, feature-announcement dismissal, and ordinary app settings are presentation preferences.
- Guest/authentication markers are stored in `localStorage`; they are client-side UI state, not server authorization. Session-identity changes clear the guest chat-history partition and SQL comparison baseline, but an authoritative expiry event is not available until the backend session contract is implemented.
- No explicit guest-to-account transfer implementation was found in the current flow.

### Direct-check evidence and external boundary

- `npm test -- tests/unit/guestProtectedRoutes.test.ts` passed 12 direct checks: missing identity and a guest session are refused before provider work by `/api/ai/generate`, `/api/ai/generate/stream`, `/api/ai/embed`, `/api/ai/docs-context`, `/api/ai/models`, and `/api/ai/speech`.
- `npm test -- tests/unit/sessionCookie.test.ts` passed 35 tests, including direct session-cookie issue/clear checks and cross-origin rejection. `npm test -- tests/unit/guestLocalInference.test.ts` passed 3 tests for loopback Ollama, remote/cloud refusal, and server-side speech denial.
- The Java-backed auth/profile/settings/identity/history routes were not sent to a live service. Their authorization and ownership remain unverified; no live Java service was contacted.
- The Java API owner/repository, direct guest-session contract, durable store, and atomic conditional-write/transaction behavior remain unknown from this checkout. Anonymous and guest calls to its protected endpoints, ownership checks, usage concurrency, and transfer behavior remain **UNVERIFIED**. Do not treat mocked proxy responses as service evidence.

## Validation stack

- `npm test` runs Vitest.
- `npm run type-check` runs `tsc --noEmit`.
- `npm run build` runs Piper setup, documentation-index generation, and `next build`.
- No dedicated API/integration-test script is defined in `package.json`; backend contract and concurrency tests require the Java service's integration environment or a contract-compatible test service.

## Remaining unknowns

No product or access-policy clarification remains. The external Java API's backing-store technology is not configured in this repository; the design intentionally requires an existing shared durable, atomic backend capability without selecting a duplicate frontend store. If Phase 0 finds no such capability, implementation must pause for a backend-storage decision rather than weaken quota enforcement.
