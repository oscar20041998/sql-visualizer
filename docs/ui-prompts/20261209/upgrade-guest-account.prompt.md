# MASTER PROMPT — QUERYPILOT AI GUEST ACCESS & FEATURE RESTRICTION SYSTEM

## 1. ROLE

Act as a Senior Software Architect, Full-stack Engineer, Security Engineer, UX Architect, and QA Engineer.

Your task is to design and implement a complete Guest Access Management System for the existing QueryPilot AI application.

IMPORTANT:

This is an independent authentication and access-control feature.

It is NOT a subscription feature.

Do not implement:
- Subscription plans.
- Payment gateways.
- Billing.
- AI Credit wallets.
- Paid package management.
- Subscription upgrade/downgrade logic.

The only objective is to control what anonymous visitors can access before they register or sign in.

---

# 2. PRODUCT OBJECTIVE

QueryPilot AI should allow visitors to explore selected product capabilities without creating an account.

However, Guest users must not have unrestricted access to all application features.

The Guest Access System must:

1. Allow selected core SQL tools.
2. Restrict selected advanced features.
3. Block protected AI services.
4. Prevent unauthorized API access.
5. Prevent unauthorized data persistence.
6. Encourage visitors to register.
7. Provide a consistent user experience.
8. Protect the backend from anonymous abuse.

The experience should feel like a product preview, not a broken or artificially disabled application.

---

# 3. USER ACCESS TYPES

Implement two primary identity states.

## 3.1 GUEST

An anonymous visitor without an authenticated account.

Characteristics:

- No registered user account.
- No persistent user identity.
- No cloud-synchronized query history.
- No personal cloud projects.
- No team workspace.
- No access to protected cloud AI features.
- Can use approved local SQL tools.
- Can access selected preview features.

A guest session must not be treated as a registered user.

## 3.2 AUTHENTICATED USER

A user who has successfully signed in.

Characteristics:

- Has a verified application identity according to the existing authentication policy.
- Can access registered-user features.
- Can persist permitted user data.
- Can use protected AI endpoints subject to the existing authorization and usage policies.
- Can access personal workspace features.

Subscription entitlements, if implemented elsewhere, must remain a separate authorization layer.

---

# 4. GUEST FEATURE ACCESS MATRIX

Implement a centralized feature access policy.

## 4.1 Allowed Guest Features

The following features should remain accessible:

### SQL Editor

- Open SQL Editor.
- Write SQL.
- Edit SQL.
- Syntax highlighting.
- SQL formatting.
- Local SQL validation.
- Local parsing.

### SQL Analysis

- Basic SQL parsing.
- Table and column extraction.
- JOIN detection.
- CTE detection.
- Subquery detection.
- SQL complexity metrics.
- SQL structure analysis.

### Visualization

- Relationship Graph.
- JOIN visualization.
- CTE visualization.
- SQL Lifecycle visualization when processing is entirely local.
- Schema visualization when supported by local analysis.

### Other Tools

- Basic SQL comparison with a limited number of uses.
- Basic SQL-to-Code generation when implemented as deterministic local processing.
- Export of permitted local analysis results.

Guest limits must be configurable.

Suggested defaults:

- SQL Before/After: 3 uses per guest session.
- SQL-to-Code: 3 uses per guest session.
- Maximum SQL input size: configurable.
- Maximum local analysis complexity: configurable.

Do not count editor keystrokes or UI renders as feature usage.

## 4.2 Restricted Guest Features

These features should display a registration requirement:

- Cloud Query History.
- Persistent query saving.
- Cloud Projects.
- Personal workspace.
- Saved analysis collections.
- Cross-device synchronization.
- Semantic Search.
- Advanced analysis history.
- Team Workspace.
- Shared projects.
- Team collaboration.
- Personal settings requiring an account.

## 4.3 Blocked Guest Features

Guest users must not access protected cloud AI features:

- AI SQL Explain.
- AI SQL Optimization.
- Advanced AI SQL Analysis.
- Database AI Assistant.
- Documentation Consultant.
- Cloud RAG.
- Cloud AI model selection.
- Cloud AI-powered SQL generation.
- Cloud AI-powered SQL comparison.
- AI usage history.
- Protected AI endpoints.

Local Ollama and BYOK must follow explicit product policy.

Do not automatically block local processing simply because a feature name contains AI.

However, do not allow anonymous visitors to access server-side AI infrastructure or protected credentials.

---

# 5. CENTRALIZED ACCESS CONTROL ARCHITECTURE

Do not scatter guest checks throughout React components.

Build a centralized access-control system.

Suggested architecture:

```text
Application Identity
       |
       v
Identity Resolver
       |
       v
Access Policy Engine
       |
       v
Feature Access Decision
       |
       +------------------+
       |                  |
       v                  v
Frontend Guard       Backend Guard
       |                  |
       v                  v
Feature UI           API Authorization
```

Suggested TypeScript types:

```typescript
export type IdentityType =
  | "GUEST"
  | "AUTHENTICATED";

export type FeatureAccessStatus =
  | "ALLOWED"
  | "LIMITED"
  | "AUTH_REQUIRED"
  | "DENIED";

export interface FeatureAccessPolicy {
  featureCode: string;
  guestAccess: FeatureAccessStatus;
  authenticatedAccess: FeatureAccessStatus;

  guestUsageLimit?: number;
  requiresAuthentication: boolean;

  description?: string;
}

export interface FeatureAccessResult {
  featureCode: string;
  status: FeatureAccessStatus;
  allowed: boolean;

  requiresAuthentication: boolean;

  remainingGuestUsage?: number;

  reason?: string;
}
```

Adapt these types to the existing project architecture.

Do not duplicate an existing authorization framework.

---

# 6. GUEST SESSION MANAGEMENT

Implement anonymous guest session management.

Requirements:

- Create a guest session when an anonymous visitor enters the application.
- Use a cryptographically secure random session identifier.
- Use a secure, HttpOnly cookie where supported.
- Set appropriate SameSite and Secure attributes.
- Apply session expiration.
- Rotate session identifiers when transitioning to authenticated identity.
- Prevent session fixation.
- Never use a client-supplied user ID as an authorization identity.
- Avoid storing sensitive query content in guest session metadata.

Guest session should be independent from registered account identity.

Suggested session information:

```typescript
interface GuestSession {
  sessionId: string;
  identityType: "GUEST";

  createdAt: string;
  expiresAt: string;

  usageCounters: {
    sqlCompare: number;
    sqlToCode: number;
  };
}
```

The backend must be the authority for guest session usage.

Do not rely exclusively on localStorage for enforcement.

If browser storage is used for non-sensitive UI preferences, it must not become the authorization source.

---

# 7. GUEST FEATURE USAGE LIMITS

Implement configurable guest usage counters.

Initial policies:

| Feature | Guest limit |
|---|---:|
| Local SQL Parsing | Unlimited within resource safeguards |
| SQL Formatting | Unlimited within resource safeguards |
| Relationship Graph | Unlimited within resource safeguards |
| CTE Analysis | Unlimited within resource safeguards |
| SQL Metrics | Unlimited within resource safeguards |
| SQL Lifecycle local | Unlimited within resource safeguards |
| SQL Before/After | 3/session |
| SQL-to-Code | 3/session |
| Cloud AI features | 0 |
| Cloud Query History | 0 |
| Cloud Projects | 0 |

For limited features:

1. Identify guest session.
2. Check policy.
3. Check usage counter.
4. Atomically reserve usage.
5. Execute feature.
6. Finalize usage.
7. Release reservation on confirmed failure.
8. Return remaining usage.

Prevent concurrent requests from exceeding the guest limit.

Usage limits must be configurable without frontend deployment.

Do not charge registered-user quotas through this Guest system.

---

# 8. BACKEND SECURITY ENFORCEMENT

This is a critical requirement.

Frontend guards are not security controls.

Every protected backend API must independently validate identity and access policy.

Create middleware or equivalent authorization services.

Suggested logic:

```typescript
async function authorizeFeature(
  request: Request,
  featureCode: string
): Promise<FeatureAccessResult> {

  const identity = await resolveIdentity(request);

  const policy = await getFeaturePolicy(featureCode);

  if (
    identity.type === "GUEST" &&
    policy.requiresAuthentication
  ) {
    return {
      featureCode,
      status: "AUTH_REQUIRED",
      allowed: false,
      requiresAuthentication: true,
      reason: "Authentication required"
    };
  }

  return evaluateFeaturePolicy(identity, policy);
}
```

This is illustrative pseudocode.

Adapt it to the existing backend framework.

Protect:

- AI endpoints.
- RAG endpoints.
- Query History endpoints.
- Project endpoints.
- Saved analysis endpoints.
- Team endpoints.
- User settings endpoints.
- Any API returning private account information.

Ensure:

- Unauthenticated callers cannot bypass frontend restrictions.
- Guest sessions cannot access another user's data.
- User IDs cannot be forged.
- Workspace IDs cannot be guessed and accessed.
- Protected endpoints reject unauthorized requests.
- Rate limiting applies to guest traffic.
- CORS and CSRF protections follow the existing security architecture.

If any AI endpoint currently accepts anonymous requests, fix that behavior before declaring this feature complete.

---

# 9. FRONTEND GUEST EXPERIENCE

Build a coherent Guest UX.

## 9.1 Guest Identity Indicator

Display a subtle indicator:

```text
Guest Mode

You are exploring QueryPilot AI.

Create an account to save your work and unlock
more capabilities.
```

Provide:

- Sign In.
- Create Account.

Avoid intrusive banners.

## 9.2 Restricted Feature Experience

When a guest clicks a protected feature, do not silently hide the feature.

Show a contextual access dialog.

Example:

Title:

```text
Create an account to unlock AI SQL Explain
```

Description:

```text
AI SQL Explain helps you understand complex SQL queries
with intelligent explanations and database-specific insights.
```

Benefits:

- Access AI-powered explanations.
- Save your query history.
- Continue your work across devices.
- Access your personal workspace.

Actions:

- Create Free Account.
- Sign In.
- Continue Exploring.

The dialog should explain the restriction without mentioning subscription or payment.

## 9.3 Guest Usage Limit Dialog

When the guest reaches the limit for SQL Before/After:

```text
You've reached the Guest Preview limit.

Create a free account to continue comparing SQL queries
and save your analysis history.
```

Display:

- Current usage.
- Guest limit.
- Registration CTA.
- Sign-in CTA.

## 9.4 Navigation

For guest users:

- Keep accessible features visible.
- Show restricted features with a lock indicator.
- Display a short tooltip explaining why access is restricted.
- Avoid removing entire navigation sections if users benefit from discovering them.

Do not make locked controls appear clickable without feedback.

---

# 10. GUEST TO REGISTERED USER CONVERSION

Implement a smooth identity transition.

When a guest registers or signs in:

1. Complete authentication.
2. Validate the authenticated identity.
3. Rotate guest session credentials.
4. Establish authenticated session.
5. Re-resolve feature access policies.
6. Refresh navigation.
7. Refresh feature permissions.
8. Update application state.
9. Preserve eligible local working state.
10. Redirect to the previous destination when safe.

If guest query content is preserved during registration:

- Ask for user consent where necessary.
- Validate ownership and size.
- Transfer only permitted data.
- Do not automatically upload all browser content.
- Avoid duplicate history entries.

Guest-to-user conversion must not expose another user's saved data.

---

# 11. LOCAL DATA AND PERSISTENCE

Guest data policy:

Allowed:

- Temporary editor content.
- Temporary local analysis results.
- Non-sensitive UI preferences.
- Guest session usage metadata.

Not allowed:

- Cloud-synchronized personal query history.
- Personal cloud project creation.
- Cross-user query sharing.
- Persistent account-owned resources.

Define clearly:

- What remains in browser memory.
- What is stored in session storage.
- What is stored in local storage.
- What is sent to backend.
- What is deleted when the guest session expires.

Do not claim that clearing localStorage is a security boundary.

Provide a clean transition when the guest session expires.

---

# 12. ERROR HANDLING

Use consistent structured errors.

Example:

```json
{
  "code": "AUTHENTICATION_REQUIRED",
  "message": "Please sign in to access this feature.",
  "featureCode": "AI_SQL_EXPLAIN",
  "accessStatus": "AUTH_REQUIRED"
}
```

For limited guest features:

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

Frontend should map these errors to appropriate UX.

Do not expose internal stack traces or sensitive authorization details.

---

# 13. LOCALIZATION AND DESIGN

Support:

- Vietnamese.
- English.
- Dark mode.
- Light mode.
- Desktop.
- Tablet.
- Mobile.

All Guest messages must use the existing localization infrastructure.

Do not hardcode text in components.

Use the existing design system.

Keep the experience consistent with QueryPilot AI.

---

# 14. SPEC-KIT SDD WORKFLOW

Use the existing Spec-Kit workflow.

## Specify

Document:

- Guest identity.
- Guest capabilities.
- Restricted features.
- Blocked features.
- Usage limits.
- Session lifecycle.
- Registration transition.
- Data retention.
- Security requirements.
- Acceptance criteria.

## Clarify

Resolve:

- Which features are fully local.
- Which features require server access.
- Which features use cloud AI.
- Which features may be used without authentication.
- Guest session expiration.
- Guest usage persistence.
- Registration data transfer policy.

## Plan

Design:

- Identity resolver.
- Feature access policy.
- Guest session service.
- Backend authorization middleware.
- Usage counter service.
- Frontend access guard.
- Restricted feature dialog.
- Registration transition.

## Analyze

Inspect all existing APIs.

Identify every endpoint that can:

- Consume server resources.
- Invoke AI providers.
- Read user information.
- Write user data.
- Access workspace data.
- Access query history.

Classify each endpoint as:

- PUBLIC.
- GUEST_ALLOWED.
- AUTHENTICATED_ONLY.
- ADMIN_ONLY.

## Tasks

Break implementation into small tasks.

Every task must include:

- Objective.
- Files affected.
- Dependencies.
- Acceptance criteria.
- Unit tests.
- Integration tests.
- Security tests.

---

# 15. TDD TEST REQUIREMENTS

Write tests before implementation.

## Identity Tests

- Anonymous visitor.
- Valid guest session.
- Expired guest session.
- Invalid guest cookie.
- Authenticated user.
- Session rotation.
- Guest-to-user transition.

## Feature Access Tests

- Guest allowed feature.
- Guest limited feature.
- Guest restricted feature.
- Authenticated access.
- Unauthorized endpoint access.
- Invalid feature code.

## Usage Limit Tests

- First usage.
- Last allowed usage.
- Usage exhaustion.
- Concurrent requests.
- Failed operation.
- Idempotent retry.
- Session expiration.

## Security Tests

- Direct AI API request without authentication.
- Direct RAG API request without authentication.
- Forged user ID.
- Forged workspace ID.
- Cross-user data access.
- Guest session fixation.
- Replayed request.
- Unauthorized data write.

## Frontend Tests

- Guest navigation.
- Guest indicator.
- Locked feature tooltip.
- Registration dialog.
- Usage limit dialog.
- Sign-in flow.
- Guest-to-user transition.
- Responsive layout.
- Localization.

---

# 16. IMPLEMENTATION PHASES

## Phase 0 — Existing Architecture Discovery

Inspect the current project.

Report all authentication and authorization gaps.

Do not make broad code changes yet.

## Phase 1 — Identity Resolution

Implement:

- Guest identity.
- Authenticated identity.
- Guest session lifecycle.
- Identity resolver.

## Phase 2 — Centralized Feature Access Policy

Implement:

- Feature access configuration.
- Policy evaluator.
- Backend middleware.
- Access decision API.

## Phase 3 — Guest Usage Limits

Implement:

- Guest usage counters.
- Atomic usage reservation.
- Usage finalization.
- Session-level limits.

## Phase 4 — Backend Security

Protect all restricted APIs.

Test direct API access independently from frontend.

## Phase 5 — Frontend Guest Experience

Implement:

- Guest indicator.
- Navigation behavior.
- Locked feature experience.
- Registration dialogs.
- Usage limit dialogs.

## Phase 6 — Guest Registration Transition

Implement:

- Registration.
- Login.
- Session rotation.
- Local working-state preservation.
- Identity refresh.

## Phase 7 — Production Hardening

Implement:

- Rate limiting.
- Abuse protection.
- Security tests.
- Monitoring.
- Localization.
- Documentation.

---

# 17. DEFINITION OF DONE

The feature is complete when:

1. Anonymous visitors can use permitted core features.
2. Guest users cannot access restricted cloud AI features.
3. Guest users cannot access private user data.
4. Backend independently enforces every restriction.
5. Guest usage limits work.
6. Concurrent requests cannot bypass limits.
7. Guest sessions expire safely.
8. Guest-to-user transition works.
9. Eligible local work can be preserved with user consent.
10. Frontend shows clear access messages.
11. Locked features remain discoverable.
12. Vietnamese and English are supported.
13. Existing authenticated user behavior remains unchanged.
14. Unit tests pass.
15. Integration tests pass.
16. Security tests pass.
17. Documentation is updated.

---

# 18. FINAL EXECUTION INSTRUCTIONS

Start with Phase 0.

Do not immediately implement the entire system.

First inspect the existing application and report:

- Current authentication architecture.
- Existing guest access implementation, if any.
- All public and protected APIs.
- AI endpoints that currently accept anonymous requests.
- Existing frontend feature navigation.
- Existing persistence mechanisms.
- Security gaps.
- Recommended implementation architecture.

Reuse existing components and services.

Do not duplicate authentication.

Do not implement subscription or payment features.

Do not use frontend-only authorization.

Do not rely on localStorage as the security boundary.

Do not break authenticated user workflows.

The final result must be a production-ready Guest Access System that gives visitors a useful product preview while protecting QueryPilot AI resources and user data.