# Data Model: Guest Account Upgrade

This model separates anonymous guest state, authenticated identity, usage accounting, and temporary browser work. Query contents are not part of a guest-session record.

## Entities

### Guest Session

Represents one anonymous preview session. It is not a user account and cannot own account resources.

| Field | Meaning | Validation / lifecycle |
|---|---|---|
| `sessionKey` | Server-generated opaque lookup key | Cryptographically unpredictable; never accepted from a request body or URL |
| `credentialVerifier` | Verifier for the secret carried in the protected cookie | Store a verifier/hash, never the raw reusable cookie secret |
| `status` | `ACTIVE`, `EXPIRED`, or `REVOKED` | Only `ACTIVE` sessions authorize guest-allowed operations |
| `createdAt` | Session creation time | Set by the server |
| `lastActivityAt` | Last qualifying guest operation | Updated by the server; do not update for editor keystrokes or renders |
| `idleExpiresAt` | Expiration time | Expires after 24 hours of inactivity; enforced server-side |
| `revokedAt` | Revocation time, when applicable | Set when sign-in/registration rotates the guest credential or the session is otherwise revoked |

**Relationships**: One guest session has zero or more usage counters and reservations, and may produce minimal security events. It has no authenticated `userId`. A successful authentication creates or resolves an authenticated identity and revokes/rotates the guest credential; it does not convert the guest key into a durable account identity.

### Authenticated Identity

Represents an identity validated by the existing authentication policy.

| Field | Meaning | Validation / lifecycle |
|---|---|---|
| `userId` | Existing account identifier | Derived only from the validated authenticated session |
| `authState` | Authenticated status and existing authorization context | Re-resolved after sign-in; not inferred from guest state |

**Relationships**: Owns account history, projects, settings, and other permitted resources under existing authorization rules. Guest usage counters are never charged to this identity.

### Feature Access Policy

Defines access for a feature code.

| Field | Meaning | Validation / lifecycle |
|---|---|---|
| `featureCode` | Stable identifier for a product capability | Required and unique in the policy contract |
| `guestStatus` | `ALLOWED`, `LIMITED`, `AUTH_REQUIRED`, or `DENIED` | Evaluated against server-validated guest identity |
| `authenticatedStatus` | Existing authenticated-user access status | Subject to current authorization and any separate entitlements |
| `guestLimit` | Optional per-session successful-use cap | Defaults to 3 for SQL Before/After and SQL-to-Code; absent for allowed unlimited local features |
| `processingBoundary` | Device-local, application-server, or external/cloud | Actual execution boundary determines the guest decision |
| `resourceLimits` | Configurable input-size or complexity limits | Enforced by the service; not by editor state |

**Relationships**: One policy applies to each feature code. The frontend may use the contract for immediate presentation; the backend remains authoritative for access.

### Guest Usage Counter

Tracks successful usage for one session and one limited feature.

| Field | Meaning | Validation / lifecycle |
|---|---|---|
| `sessionKey` | Owning guest session | Must reference an active guest session |
| `featureCode` | Limited feature being counted | Must have a configured guest cap |
| `committedCount` | Successful operations already used | Cannot exceed the effective cap |
| `updatedAt` | Last counter change | Set by the authoritative service |

**Invariant**: `committedCount + activeReservations <= effectiveLimit` for each `(sessionKey, featureCode)`.

### Usage Reservation

Represents one in-flight limited operation.

| Field | Meaning | Validation / lifecycle |
|---|---|---|
| `reservationId` | Server-generated reservation reference | Unique |
| `sessionKey`, `featureCode` | Session and feature being reserved | Must reference an active session and limited feature |
| `requestKey` | Idempotency key for one logical operation | Unique within the session and feature; same key with different input is rejected |
| `state` | `RESERVED`, `COMMITTED`, `RELEASED`, or `EXPIRED` | Conditional state transitions; a reservation ends in exactly one terminal state |
| `createdAt`, `expiresAt` | Reservation lease | Expiry releases capacity after a crashed or timed-out worker |
| `resultReference` | Optional non-sensitive reference to a completed result | Must not contain SQL text or model output |

**Relationships**: A counter has many reservations. A repeated accepted request key returns the existing outcome and does not consume another use. Confirmed operation failures release the reservation.

### Local Working State and Transfer Selection

Local working state comprises the guest's active SQL and analysis in browser memory or tab-scoped storage. It is not an account-owned server entity before the visitor selects it for transfer.

When a visitor explicitly selects local items after authentication, the transfer request contains only the selected items and a schema version. The server validates types, lengths, item count, and total size; derives ownership from the authenticated identity; and reports imported, duplicate, or rejected items. Local source items are cleared only after their successful transfer is confirmed.

### Security Event

Records a minimal access or abuse-control outcome.

| Field | Meaning | Validation / lifecycle |
|---|---|---|
| `eventId`, `occurredAt` | Event identity and time | Generated by the recording service |
| `eventType` | `DENY`, `RATE_LIMITED`, `RESERVE`, `COMMIT`, `RELEASE`, or `EXPIRE` | Allowlisted |
| `featureCode` | Relevant feature | Optional for session-wide events |
| `sessionReference` | Pseudonymous session reference | Never the raw cookie credential |
| `reasonCode` | Safe, structured reason | No stack traces, SQL, credentials, or raw request body |

## State Transitions

```text
Guest Session:
ACTIVE --24h inactivity--> EXPIRED
ACTIVE --validated sign-in/registration--> REVOKED + new authenticated session
ACTIVE --explicit sign-out/revocation--> REVOKED

Usage Reservation:
RESERVED --operation succeeds--> COMMITTED
RESERVED --confirmed operation failure--> RELEASED
RESERVED --lease expires--> EXPIRED
```

## Data Boundary

- The cookie carries only the server-issued guest credential; credentials are not placed in local or session storage.
- The server stores session metadata and usage state, not guest SQL text.
- Browser memory/session storage may hold temporary working SQL and results; persistent local storage is limited to non-sensitive preferences.
- Account-owned data is written only after authentication and, for guest-work transfer, explicit selection and confirmation.

## Existing Browser Storage Inventory

| Store | Current contents | Guest lifetime / cleanup evidence |
|---|---|---|
| `sqlvisualizer-store` in `localStorage` | Persisted application settings and SQL dialect only. SQL text, editor drafts, and `analysisResult` are excluded from Zustand persistence. | Preferences persist across sessions. Live query state remains in memory. |
| `sql-visualizer:sql-comparison:baseline:v1` in `sessionStorage` | SQL Before/After baseline SQL, timestamp, and schema version. | Tab-scoped and cleared when the session identity changes. Authoritative guest-expiry integration remains blocked on the server session contract. |
| Database Assistant history | User questions, complete assistant answers, titles, and metadata. | Authenticated identities use `localStorage`; the `guest` partition uses `sessionStorage` and is cleared when guest identity changes. Server-authoritative expiry cleanup remains pending. |
| `complexityScoreList` in `localStorage` | Numeric complexity scores only. | Persists across sessions; does not store SQL text. |
| Guest/authentication local-storage keys | Guest marker and existing demo, social, or application session UI state. | Used by browser UI/identity partitioning; they are not authorization authority. Server session verification remains required. |
| Global chat, sidebar, and announcement keys | Widget position, sidebar width, and dismissed-announcement state. | Non-sensitive presentation preferences; not query content. |
| React/Zustand runtime state | Active SQL, object SQL, code-generator input, and analysis results. | Memory-only in this store; some owner-scoped fields clear on identity change. There is no unified expiry cleanup for all query-bearing state. |

The existing app does not yet implement the specified explicit guest-work transfer lifecycle. Transfer eligibility, server ownership assignment, post-confirmation cleanup, and partial-failure preservation remain implementation requirements rather than current behavior.
