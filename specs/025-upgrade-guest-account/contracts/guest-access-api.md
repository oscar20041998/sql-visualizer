# Guest Access API Contract

This contract defines behavior across the Next.js application routes and the configured Java API. It does not prescribe the Java API's physical route names; Phase 0 must map these operations to the existing service and record any required endpoint additions. The browser never receives an authoritative usage counter or a server-side provider credential.

## Identity and policy

1. The existing session flow creates or resumes a guest session for an anonymous visitor.
2. The server issues the guest credential. It is carried in a protected, HTTP-only cookie and is never read from a URL, request body, or client storage.
3. Every Next.js route that accepts guest access validates the cookie and resolves the current session and feature policy. The Java API independently validates the forwarded guest proof for guest-limited operations and independently enforces authenticated ownership for private resources.
4. The feature code and access status have one documented contract. A frontend decision is for display only and cannot authorize a backend operation.
5. Guest access is permitted only for explicit `ALLOWED` features and explicitly `LIMITED` operations. `AUTH_REQUIRED` and `DENIED` requests are rejected.
6. Cookie-authenticated state-changing requests require a canonical `Origin` matching the request origin; `Sec-Fetch-Site: cross-site` is rejected. Safe methods do not require origin evidence.

## Endpoint classification

Phase 0 must inventory and map every actual endpoint. Apply these categories:

| Classification | Guest behavior |
|---|---|
| `PUBLIC` | No identity required; only non-sensitive information or the guest-session bootstrap itself |
| `GUEST_ALLOWED` | Guest may use the operation within resource safeguards |
| `LIMITED` | Guest may use the operation only after an authoritative reservation under the configured per-session cap |
| `AUTHENTICATED_ONLY` | Validated account identity required |
| `ADMIN_ONLY` | Existing administrative authorization required |

## Observed Next.js endpoint inventory

The following inventory records the routes present in this checkout. “Target classification” is the policy for the upgraded feature, not proof that the external Java API currently enforces it. The Java API endpoint owner, physical route mapping, and direct authorization results remain unverified.

| Next.js route | Method | Java operation | Target classification | Evidence / gap |
|---|---|---|---|---|
| `/api/session` | `POST`, `DELETE` | Local cookie issue/clear; application-token verification calls `user/profile` | `PUBLIC` bootstrap/clear | Guest cookie is currently signed by Next.js without a Java session record or revocation state. |
| `/api/auth/login` | `POST` | `auth/login` | `PUBLIC` | Java validation not verified. |
| `/api/auth/register` | `POST` | `auth/register` | `PUBLIC` | Java validation not verified. |
| `/api/auth/oauth` | `POST` | `auth/oauth` | `PUBLIC` | Java validation not verified. |
| `/api/auth/refresh` | `POST` | `auth/refresh` | `AUTHENTICATED_ONLY` | Java refresh-token validation not verified. |
| `/api/auth/signout` | `POST` | `auth/signout` | `AUTHENTICATED_ONLY` | Revocation uses the client refresh token; Java behavior not verified. |
| `/api/user/profile` | `GET`, `PATCH` | `user/profile` | `AUTHENTICATED_ONLY` | Proxy delegates authorization to Java; not verified. |
| `/api/user/settings` | `GET`, `PATCH` | `user/settings` | `AUTHENTICATED_ONLY` | Proxy delegates authorization to Java; not verified. |
| `/api/user/auth-identities` | `POST` | `user/auth-identities` | `AUTHENTICATED_ONLY` | Proxy delegates authorization to Java; not verified. |
| `/api/history` | `GET`, `POST`, `DELETE` | `history` | `AUTHENTICATED_ONLY` | Proxy delegates authorization/ownership to Java; not verified. |
| `/api/history/[id]` | `DELETE` | `history/{id}` | `AUTHENTICATED_ONLY` | Proxy delegates ownership to Java; not verified. |
| `/api/ai/generate`, `/api/ai/generate/stream` | `POST` | None; server-side cloud provider proxy | `AUTHENTICATED_ONLY` | Local route guard rejects missing and guest sessions. |
| `/api/ai/embed` | `POST` | None; server-side cloud embedding proxy | `AUTHENTICATED_ONLY` | Local route guard rejects missing and guest sessions. |
| `/api/ai/docs-context` | `POST` | None; server-side operator-key embedding | `AUTHENTICATED_ONLY` | Local route guard rejects missing and guest sessions. |
| `/api/ai/models` | `POST` | None; server-side provider model listing | `AUTHENTICATED_ONLY` | Local route guard rejects missing and guest sessions. |
| `/api/ai/speech` | `POST` | None; server-side Piper/OpenAI synthesis | `AUTHENTICATED_ONLY` | The Next.js route refuses guests before parsing or synthesis; neither engine runs on the visitor device. |
| `/api/ai/database-knowledge-context` | `POST` | None; static in-memory retrieval | `GUEST_ALLOWED` | Public reference data; no identity guard. Embedding length is not bounded. |

No current route implements a `LIMITED` operation or atomic usage reservation. The SQL comparison and deterministic SQL-to-Code preview do not have a Java-backed quota endpoint in this checkout. No `ADMIN_ONLY` API route was found.

Initial feature policy:

| Feature | Guest policy |
|---|---|
| Local SQL editing, parsing, formatting, validation, analysis, visualizations, eligible exports | `GUEST_ALLOWED`, subject to resource safeguards |
| SQL Before/After comparison | `LIMITED`, 3 successful uses per guest session |
| Deterministic local SQL-to-Code generation | `LIMITED`, 3 successful uses per guest session |
| Device-local Ollama with no server proxy or server-held credentials | `GUEST_ALLOWED` only when execution is confirmed to be on the visitor's device |
| BYOK, cloud AI, application-server AI, RAG/embedding services, account history/projects/workspaces, teams, user settings | `AUTHENTICATED_ONLY` |

## Session operations

### Create or resume guest session

- Use the existing Next.js session route as the browser-facing entry point.
- Create a new server-side guest record when no valid guest or authenticated session exists.
- Return no user identity and no query content.
- Set/refresh the guest cookie only on the server. Cookie policy must include `HttpOnly`, `Secure` in production, an explicit `SameSite` value, path `/`, and no unnecessary domain scope.
- Enforce the 24-hour inactivity expiry on the server. Clearing the browser cookie alone does not revoke a server record.

### Authenticate and rotate

- Validate the authenticated identity using the existing sign-in path.
- Revoke the guest credential and issue a new authenticated session credential; never promote the same guest credential.
- Refresh access decisions and return only to a validated in-application destination.
- Do not transfer guest content as part of this operation unless the separate transfer contract is explicitly invoked and confirmed.

## Limited-operation contract

For each limited operation:

1. Validate identity, feature policy, resource safeguards, rate limit, and session expiry.
2. Atomically reserve one use for `(guestSession, featureCode, requestKey)` before feature execution.
3. A repeated request key with equivalent operation input returns the same reservation/outcome; reuse with different input is rejected.
4. Commit the reservation only after a successful result is produced; release it on a confirmed failure. Expired reservations release their capacity.
5. The authoritative service fails closed when it cannot read or reserve quota state.
6. This cap is separate from any authenticated-user quota or entitlement.
7. Apply a distinct short-window abuse rate limit; rate limiting is not a substitute for the usage cap. A temporary rate-limit response includes `Retry-After` when available.

## Error contract

Errors are structured and contain no stack trace, provider credential, SQL text, or private account data.

```json
{
  "code": "AUTHENTICATION_REQUIRED",
  "message": "Please sign in to access this feature.",
  "featureCode": "AI_SQL_EXPLAIN",
  "accessStatus": "AUTH_REQUIRED"
}
```

```json
{
  "code": "GUEST_USAGE_LIMIT_REACHED",
  "message": "You have reached the Guest Preview limit.",
  "featureCode": "SQL_COMPARE",
  "limit": 3,
  "used": 3,
  "remaining": 0
}
```

Use the application's existing HTTP error conventions while preserving distinguishable authentication, authorization, usage-limit, validation, and rate-limit outcomes.

## Guest-work transfer

- Require an authenticated session and a separate explicit confirmation of selected items.
- Validate the submitted schema, item count, payload size, and content server-side.
- Set the owner from the authenticated principal; ignore any client-supplied user or owner identifier.
- Make retries idempotent and report each selected item's result.
- Remove local source data only after the server confirms that item was stored successfully.

## Privacy and observability

- Do not persist SQL text in guest-session metadata, usage reservations, or security events.
- Record only the feature code, outcome/reason, time, and pseudonymous session reference needed for enforcement and operational review.
- Do not log cookie credentials, BYOK keys, prompts, SQL text, or raw request bodies.
