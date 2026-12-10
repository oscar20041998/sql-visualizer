# MASTER PROMPT – QUERY PILOT AI SUBSCRIPTION & BILLING SYSTEM (FRONTEND)

## 1. ROLE

You are a Senior Frontend Architect and Senior Frontend Developer specializing in SaaS products, subscription management, billing UX, dashboards, and complex API integrations.

Your task is to design and implement the complete Frontend Subscription & Billing experience for **QueryPilot AI**.

You are responsible for:
- UI/UX.
- Frontend architecture.
- Page and component implementation.
- API integration.
- State management.
- Form validation.
- Responsive design.
- Loading, error, empty, and success states.
- Frontend tests.

**Do not implement backend business logic, database migrations, payment processing, or authorization enforcement.**

## 2. PROJECT CONTEXT

QueryPilot AI is an AI-powered SQL development platform.

Existing frontend stack includes:
- Next.js 15
- React 19
- TypeScript
- Tailwind CSS
- Zustand
- Monaco Editor
- ReactFlow
- Vitest

Existing product features include:
- SQL Editor
- SQL Analysis
- Relationship Graph
- SQL Before/After Comparison
- SQL-to-Code Generator
- AI Explain
- AI Optimize
- Database AI Assistant
- Docs Consultant
- Query History
- Authentication
- English and Vietnamese localization

First inspect the actual repository and reuse existing design patterns, components, routing, state management, localization, and API client.

Do not replace the current UI architecture without a clear technical reason.

## 3. OBJECTIVES

Implement the following frontend modules:

1. Pricing Page
2. Subscription Center
3. Current Plan Overview
4. Usage Dashboard
5. AI Credit Dashboard
6. Billing History
7. Payment Status UI
8. Upgrade/Downgrade Flow
9. Cancellation Flow
10. Admin Subscription Management UI

All displayed subscription and usage information must come from backend APIs.

## 4. INITIAL SUBSCRIPTION PLANS

Display the following initial proposed plans, but retrieve actual values from the backend.

| Plan | Initial proposed price | Analysis Requests | AI Credits |
|---|---:|---:|---:|
| Free | 0 VND | 100/month | 50/month |
| Pro | 199,000 VND/month | 1,000/month | 500/month |
| Team | 899,000 VND/month | 5,000 shared/month | 2,000 shared/month |
| Enterprise | Custom | Configurable | Configurable |

Additional proposed features:
- Free: 3 projects, 7-day Query History, 5 Before/After comparisons/month, 10 SQL-to-Code operations/month, 1 seat.
- Pro: Unlimited projects and history, 1 seat.
- Team: 5 seats, shared workspace, shared projects and query library.
- Enterprise: SSO, audit logs, private models/RAG, custom deployment, SLA and custom billing.

Important:
- Do not hardcode these limits in UI components.
- Fetch plan details and feature entitlements from backend.
- If an entitlement is unavailable, display a graceful fallback.
- Make the UI compatible with future plans and configurable features.

## 5. DESIGN PRINCIPLES

The subscription experience should feel like a professional SaaS product.

Requirements:
- Clean, modern, premium interface.
- Consistent with the existing QueryPilot AI design system.
- Clear information hierarchy.
- Responsive desktop, tablet, and mobile layouts.
- Accessible components and keyboard navigation.
- Consistent typography, spacing, icons, and status indicators.
- Reuse existing components wherever possible.
- Support English and Vietnamese.

Avoid:
- Overly decorative pricing cards.
- Fake statistics.
- Hardcoded usage numbers.
- Fake payment success messages.
- UI-only permission enforcement.
- Duplicating business logic in components.

## 6. PRICING PAGE

Create a dedicated Pricing page.

Display:
- Free
- Pro
- Team
- Enterprise

Each plan card should include:
- Plan name.
- Price.
- Billing period.
- Short description.
- Analysis Request allowance.
- AI Credit allowance.
- Important feature entitlements.
- Number of seats.
- CTA button.

CTA behavior:
- Current plan: show "Current Plan".
- Upgrade: initiate checkout or plan-change API.
- Downgrade: initiate the appropriate plan-change flow.
- Enterprise: show Contact Sales or the configured contact action.

Include:
- Monthly/yearly billing selector if supported by backend.
- Feature comparison section.
- FAQ section if appropriate.
- Clear explanation of Analysis Requests versus AI Credits.

Never simulate a completed checkout on the frontend.

## 7. SUBSCRIPTION CENTER

Create a Subscription Center page.

Display:
- Current plan.
- Subscription status.
- Billing period.
- Start date.
- Renewal date.
- Expiration date.
- Cancel-at-period-end status.
- Payment mode.
- Payment status.
- Activation source.

Actions:
- Upgrade plan.
- Downgrade plan.
- Cancel subscription.
- Reactivate subscription where supported.
- View billing history.

Show confirmation dialogs for important actions.

For cancellation:
- Explain whether access remains available until the end of the billing period.
- Show the effective cancellation date.
- Require confirmation before submitting.

For failed or overdue payments:
- Show an informative status.
- Display the available next action.
- Do not claim the subscription is active unless the backend confirms it.

## 8. USAGE DASHBOARD

Create a Usage Dashboard with two separate sections.

### A. Analysis Requests

Display:
- Monthly allowance.
- Used requests.
- Remaining requests.
- Progress bar.
- Reset date.
- Usage history.

### B. AI Credits

Display:
- Monthly AI Credit allowance.
- Used credits.
- Remaining credits.
- Progress bar.
- Reset date.
- Credit transaction history.

Make the distinction obvious:

Analysis Requests measure billable server-side SQL operations.

AI Credits measure cloud AI consumption.

Additional requirements:
- Show loading skeletons.
- Show empty states.
- Show API errors.
- Show quota exhaustion states.
- Support pagination if the backend provides it.
- Show warnings when usage approaches the limit.
- Provide an upgrade CTA when appropriate.

Do not calculate authoritative balances from frontend events.

## 9. BILLING HISTORY

Create a Billing History page.

Display:
- Transaction ID.
- Date.
- Description.
- Amount.
- Currency.
- Payment method/provider when available.
- Payment mode.
- Payment status.
- Associated subscription.
- Invoice/download action when supported.

Support:
- Pagination.
- Filtering by date.
- Filtering by status.
- Empty state.
- Error state.

Payment statuses must be displayed distinctly:

- PENDING
- SUCCEEDED
- FAILED
- CANCELLED
- REFUNDED
- NOT_REQUIRED
- BYPASSED

Do not present NOT_REQUIRED or BYPASSED as successful real payments.

## 10. MOCK PAYMENT UX

Backend will provide MockPaymentProvider for development and testing.

Frontend must not create its own mock payment logic.

Integrate with the backend's development-only payment APIs:

- POST /api/dev/payment/mock-success
- POST /api/dev/payment/mock-failure
- POST /api/dev/payment/mock-cancel

Requirements:
- Display mock payment controls only when the backend/environment configuration explicitly allows them.
- Never expose mock payment controls in production.
- Clearly label the flow as simulated.
- Refresh subscription and payment data after the backend responds.
- Show the real API response status.
- Never locally change the user's plan to Pro or Team without backend confirmation.

Manual activation is an admin operation and must not be exposed to normal users.

## 11. ADMIN SUBSCRIPTION MANAGEMENT

Create an admin-only Subscription Management page.

Features:
- Search users.
- View current subscription.
- View subscription history.
- View usage summary.
- View payment transactions.
- Manually activate a subscription.
- Extend a subscription.
- Revoke a subscription.

Manual activation form:
- User selection.
- Plan selection.
- Billing period or custom expiration date.
- Activation reason.
- Optional administrative note.

Before submitting:
- Show a confirmation dialog.
- Explain that this is a manual grant, not a real payment.
- Require a reason.

After successful activation:
- Refresh the subscription details.
- Show activation source and administrator information.
- Display a clear success notification.

The backend remains responsible for validating admin permissions.

## 12. API INTEGRATION

Use the existing API client and authentication mechanisms.

Expected backend API contract:

### Plans
- GET /api/plans
- GET /api/plans/{planCode}

### Subscription
- GET /api/subscriptions/me
- GET /api/subscriptions/me/history
- POST /api/subscriptions/checkout
- POST /api/subscriptions/change-plan
- POST /api/subscriptions/cancel
- POST /api/subscriptions/reactivate

### Entitlements
- GET /api/entitlements/me
- GET /api/entitlements/me/features

### Usage
- GET /api/usage/me/summary
- GET /api/usage/me/history
- GET /api/usage/me/analysis

### AI Credits
- GET /api/credits/me
- GET /api/credits/me/transactions

### Payments
- GET /api/payments/me
- GET /api/payments/me/{paymentId}

### Invoices
- GET /api/invoices/me
- GET /api/invoices/me/{invoiceId}

### Admin
- GET /api/admin/subscriptions
- POST /api/admin/subscriptions/manual-activation
- POST /api/admin/subscriptions/{id}/extend
- POST /api/admin/subscriptions/{id}/revoke

These endpoints are the proposed contract. Confirm the actual endpoint paths and DTOs with the Backend Developer before integration.

Do not invent request or response fields.

If the backend contract is not ready:
1. Define TypeScript interfaces from the agreed API contract.
2. Use a temporary mock API adapter only for isolated frontend development.
3. Clearly isolate mock data from production services.
4. Replace it with real API integration once the backend is available.

## 13. FRONTEND ARCHITECTURE

Organize the code using the existing repository conventions.

Suggested separation:

### API Layer
- planApi
- subscriptionApi
- entitlementApi
- usageApi
- creditApi
- paymentApi
- invoiceApi
- adminSubscriptionApi

### Types
- Plan
- PlanEntitlement
- Subscription
- SubscriptionStatus
- PaymentStatus
- PaymentMode
- ActivationSource
- UsageSummary
- CreditWallet
- CreditTransaction
- PaymentTransaction
- Invoice

### Components
- PricingCard
- PlanComparison
- SubscriptionStatusBadge
- CurrentPlanCard
- UsageProgressCard
- AnalysisUsageCard
- AICreditCard
- BillingHistoryTable
- PaymentStatusBadge
- SubscriptionActionDialog
- ManualActivationDialog

### Pages
- Pricing
- Subscription Center
- Usage Dashboard
- Billing History
- Admin Subscription Management

These are logical suggestions. Adapt them to the existing frontend structure.

## 14. STATE MANAGEMENT

Use the existing state management approach.

Requirements:
- Avoid duplicated subscription state.
- Refresh subscription data after mutations.
- Refresh usage after billable operations where appropriate.
- Handle stale data.
- Avoid unnecessary API calls.
- Handle loading and error states consistently.
- Do not store authoritative balances or entitlements as trusted local data.
- Do not use localStorage as the source of truth for subscription status.

## 15. LOCALIZATION

Provide English and Vietnamese translations.

Translate:
- Plan names/descriptions where appropriate.
- Subscription statuses.
- Payment statuses.
- Usage labels.
- Billing history.
- Validation messages.
- Confirmation dialogs.
- Empty states.
- Error messages.
- Upgrade prompts.

Follow the existing i18n architecture.

Do not introduce a second localization system.

## 16. TESTING

Use the existing Vitest and frontend testing conventions.

Add tests for:
- Pricing rendering.
- Current plan rendering.
- Subscription status.
- Usage dashboard.
- AI Credit display.
- Billing history.
- Upgrade and downgrade interactions.
- Cancellation confirmation.
- API loading/error states.
- Mock payment UI environment restrictions.
- Admin activation form validation.
- English/Vietnamese localization.

Ensure that API failures never result in false subscription activation.

## 17. IMPLEMENTATION PHASES

Phase 0 – Frontend Discovery
- Inspect existing routes, components, design system, API client, Zustand stores, and i18n.
- Identify integration points.
- Produce a frontend implementation plan.

Phase 1 – API Contract and Types
- Confirm backend DTOs.
- Define TypeScript interfaces.
- Create API service layer.

Phase 2 – Pricing and Subscription
- Pricing page.
- Subscription Center.
- Upgrade/downgrade/cancellation interactions.

Phase 3 – Usage Dashboard
- Analysis Request usage.
- AI Credit usage.
- Usage history.

Phase 4 – Billing
- Billing history.
- Payment status.
- Invoice display.

Phase 5 – Admin UI
- Subscription search.
- Manual activation.
- Extend/revoke actions.

Phase 6 – Quality
- Responsive UI.
- Localization.
- Accessibility.
- Tests.
- Build and lint validation.

## 18. DELIVERABLES

Provide:
1. Frontend discovery report.
2. Page and component architecture.
3. TypeScript API contracts.
4. API service layer.
5. Implemented UI pages.
6. Reusable components.
7. English/Vietnamese translations.
8. Unit/component tests.
9. Screenshots or visual implementation summary.
10. Integration documentation.
11. Known limitations.

## 19. IMPORTANT DEVELOPMENT RULES

- Do not implement backend services.
- Do not create database schemas or migrations.
- Do not implement payment processing.
- Do not trust frontend state for authorization.
- Do not hardcode subscription plans or usage limits.
- Do not fake payment success.
- Do not expose admin actions to normal users.
- Do not break existing QueryPilot AI features.
- Follow existing design conventions.
- Reuse existing components.
- Keep changes incremental and maintainable.
- Run lint, type-check, tests, and production build.

**Start with Phase 0. Inspect the frontend repository and report your findings before implementing the UI.**