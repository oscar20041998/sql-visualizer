# Implementation Plan: Guest Account Upgrade

**Branch**: `025-upgrade-guest-account` | **Date**: 2026-12-09 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/025-upgrade-guest-account/spec.md`

## Summary

Upgrade guest access into a bounded, server-enforced product preview while reusing the existing Next.js identity and feature-locking patterns. Phase 0 must first inventory every relevant endpoint and confirm the external Java API contract. The target design uses a server-issued, expiring guest credential, an authoritative access policy enforced at the Next.js server boundary and the Java API, and atomic per-session usage accounting in shared backend storage. Guest SQL remains temporary; local inference is allowed only when it runs on the visitor's device, while BYOK and server-side AI require sign-in.

The Java API is configured through `API_BASE_URL` and is not part of this repository. Its session, usage, and protected-resource contracts are therefore an explicit cross-service dependency; the Next.js process must not substitute process-local counters or browser state for the backend authority.

## Technical Context

**Language/Version**: TypeScript 5.x, Next.js 15.5.18, React 19.0.3; external Java API

**Primary Dependencies**: Existing Next.js App Router route handlers, authentication/session and capability helpers, the configured Java API, and Vitest. No new dependency is assumed.

**Storage**: Guest SQL and analysis remain in browser memory or tab-scoped `sessionStorage`; persistent browser storage is limited to non-sensitive preferences. The signed-in history/profile data and the new authoritative guest session and usage state belong to the existing Java API's shared durable store. The underlying Java store is outside this repository and must be confirmed during Phase 0.

**Testing**: Vitest (`npm test`), TypeScript (`npm run type-check`), and the existing Next.js build (`npm run build`). Add focused unit and route-level tests; exercise atomic concurrency and Java API authorization through backend integration tests or a contract-compatible test service. No dedicated API/integration-test script currently exists.

**Target Platform**: Browser application served by the Next.js server runtime, integrated with the configured Java API.

**Project Type**: Web application with a Next.js frontend and backend-for-frontend route handlers, plus an external Java API.

**Performance Goals**: Preserve the existing SQL-analysis requirement that complexity analysis and relationship-graph rendering for queries with more than 50 tables complete within 1 second. Guest authorization and limit checks must run before protected work without introducing avoidable repeated checks.

**Constraints**: The repository does not configure a database, shared cache, or distributed rate-limit store. Guest session and usage enforcement cannot rely on `localStorage`, signed client-held claims alone, or in-process Next.js memory. The actual processing destination—not an AI feature's label—determines guest access. Existing authenticated behavior and account quotas must remain unchanged.

**Scale/Scope**: Five user journeys and 27 functional requirements. The first release covers guest identity and expiry, policy enforcement, two three-use preview features, protected-data boundaries, registration transition, localization/accessibility, and a complete endpoint inventory. Subscription, payment, and billing behavior are out of scope.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle / gate | Status | Plan constraint |
|---|---|---|
| Multi-dialect SQL analysis | PASS | Do not change parser semantics; keep existing dialect coverage and tests intact. |
| Interactive visualization first | PASS | Reuse current visualization and navigation patterns; guest restrictions must explain access rather than remove discoverable tools. |
| Real-time feedback | PASS | Keep local SQL feedback responsive; authorization must not delay or alter permitted local parsing and visualization. |
| AI-grounded explanations | PASS | Do not change AI output behavior. Permit only truly device-local inference for guests; server-side/cloud AI and BYOK remain authenticated-only. |
| Minimal deployment friction and secrets | PASS | Reuse existing server-side provider configuration and session handling. No provider secret may reach the browser or guest. |
| Security and privacy | PASS | Validate identity and policy on the server and Java API, isolate account data, avoid persistent guest SQL, and do not call cloud providers directly from the browser. |
| Testing, type safety, performance, documentation | PASS | Use Vitest, preserve TypeScript strictness and the existing SQL performance target, and document the endpoint policy and external API contract. |

No constitutional violation is identified. The cross-service backend dependency is a delivery risk, not a reason to weaken the server-side authorization or atomicity requirements.

## Project Structure

### Documentation (this feature)

```text
specs/025-upgrade-guest-account/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── guest-access-api.md
│   └── guest-experience.md
└── tasks.md                 # Created by /speckit-tasks, not by this command
```

### Source Code (repository root)

```text
src/
├── app/api/
│   ├── session/route.ts
│   ├── ai/                   # Existing AI request and provider routes
│   └── history/route.ts      # Existing Java API proxy boundary
├── components/
│   ├── auth/SignInPanel.tsx
│   └── Sidebar.tsx
├── lib/
│   ├── sessionCookie.ts
│   ├── demoAuth.ts
│   ├── capabilities.ts
│   └── useCapabilityLock.ts
└── locales/
    ├── en.ts
    └── vi.ts
tests/unit/
├── guestAccess.test.tsx
├── guestEntitlement.test.ts
└── sessionCookie.test.ts

External integration (not present in this repository):
└── Java API configured by API_BASE_URL
```

**Structure Decision**: Extend existing Next.js App Router route handlers, session/capability helpers, localized UI, and Vitest coverage. Treat the Java API as the authority for durable guest-session state, atomic usage reservations, and any private account/workspace resource it serves. Define that boundary in the feature contracts; do not add a competing identity system, database, or process-local quota implementation to the frontend repository.

## Complexity Tracking

No constitution violations require an exception. The Java API integration is captured as a cross-service dependency and must be validated before implementation tasks are finalized.
