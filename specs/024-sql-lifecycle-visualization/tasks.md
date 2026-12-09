---
description: "TDD task list for SQL Lifecycle Visualization"
---

# Tasks: SQL Lifecycle Visualization

**Input**: [spec.md](spec.md), [plan.md](plan.md), [research.md](research.md), [data-model.md](data-model.md), and [contracts](contracts/).

**Gate**: Planning is blocked on a verified Oracle SELECT parser. Phase 1 is a feasibility spike; do not start Phase 2 or claim four-dialect support until T006 passes and the plan's gate is explicitly re-evaluated. If no candidate passes, stop and report the blocker instead of substituting regex or fabricated output.

**TDD**: The mandatory behavior list is [tdd/test-list.md](tdd/test-list.md). Open each outer acceptance behavior first, then execute its inner behaviors one at a time: write and run a focused test, record a genuine RED assertion, implement only that behavior, rerun and refactor. The RED tests must fail for the intended missing behavior rather than missing imports, fixtures, dependencies, setup, or compilation errors. Follow the mandatory Spec Kit TDD hook before implementation.

## Phase 1: Setup and parser feasibility

**Purpose**: Establish fixtures and select an evidence-backed parser without altering current behavior.

- [X] T001 [P] Create representative SELECT fixtures for MySQL, PostgreSQL, SQL Server, and Oracle, including CTE, nested query, JOIN, pagination, window, malformed syntax, and repeated clauses in `tests/fixtures/sql-lifecycle/dialects.ts`.
- [X] T002 [P] Create generated fewer-than-50, 50, and 500-table SQL fixture definitions with documented input characteristics in `tests/fixtures/sql-lifecycle/large-queries.ts`.
- [X] T003 Create a reproducible Oracle parser feasibility probe using the fixtures in `tests/unit/sql-lifecycle-oracle-feasibility.test.ts`; assess AST structure, location coverage, unsupported syntax, licensing, local-only operation, and worker/Next.js packaging against `specs/024-sql-lifecycle-visualization/research.md`.
- [X] T004 If T003 establishes a new parser is needed, select and document the candidate in `specs/024-sql-lifecycle-visualization/research.md`, update `package.json` and `package-lock.json`, then install and run the focused feasibility probe; otherwise retain existing dependencies.
- [X] T005 Record per-dialect fixture results, proven source-span capabilities, candidate limitations, bundle/worker feasibility, and any remaining blockers in `specs/024-sql-lifecycle-visualization/research.md`.
- [X] T006 Re-evaluate the blocked Oracle and constitution gates in `specs/024-sql-lifecycle-visualization/plan.md`; proceed only if an Oracle SELECT path satisfies the documented requirements and the remaining limitations are explicit. **Outcome: Oracle parser gate provisionally passed for implementation; performance acceptance remains open and is tracked in Phase 7.**

## Phase 2: Foundational contracts and worker

**Purpose**: Establish shared types, safe analysis isolation, and deterministic request handling.

- [X] T007 Write focused RED tests one behavior at a time for observable model identity, unknown metadata, partial/error outcomes, and semantic determinism in `tests/unit/sql-lifecycle-model.test.ts`; use an available entry point or valid bootstrap so failure is an assertion, not a missing module.
- [X] T008 Define typed lifecycle, stage, nested-query, source-span, warning, and result contracts in `src/lib/sql/lifecycle/types.ts`, then implement the observable model behavior needed to satisfy each T007 cycle and `contracts/lifecycle-engine.md`.
- [X] T009 Write RED tests for worker requests, worker-unavailable errors, cancellation by termination, stale responses, cache key changes, and cache disposal on session change in `tests/unit/sql-lifecycle-worker.test.ts`.
- [X] T010 Implement the cancellable worker protocol and feature-scoped in-memory cache in `src/lib/sql/lifecycle/workerClient.ts` and `src/lib/sql/lifecycle/lifecycle.worker.ts` to satisfy T009; never silently parse on the main thread.
- [X] T011 Write RED tests verifying analysis performs no SQL execution, database connection, AI call, or network request in `tests/unit/sql-lifecycle-privacy.test.ts`.
- [X] T012 Integrate typed offline analysis requests and explicit errors in `src/lib/sql/lifecycle/workerClient.ts` and `src/lib/sql/lifecycle/lifecycle.worker.ts` to satisfy T011.

**Checkpoint**: T006 passes and T007–T012 are green before story implementation.

## Phase 3: User Story 1 — Inspect logical processing order (P1, MVP)

**Goal**: Generate a truthful, dialect-aware lifecycle for an existing query and display its ordered stages.

**Independent test**: Open supported SELECT queries in each verified dialect; verify present operations and individual joins, simulation disclosure, and actionable invalid/unsupported errors without database execution.

### Tests — RED first

- [X] T013 [P] [US1] Write RED dialect-adapter tests for the T001 fixtures, AST-only extraction, invalid input, and honest unsupported diagnostics in `tests/unit/sql-lifecycle-parser.test.ts`.
- [X] T014 [P] [US1] Write RED lifecycle-builder tests for stage order and omission, each JOIN, DISTINCT, pagination, aggregate without GROUP BY, window/set-operation warnings, dependencies, and determinism in `tests/unit/sql-lifecycle-builder.test.ts`.
- [X] T015 [P] [US1] Write RED entry-point and workbench tests for an existing query/dialect, ordered stages, simulation disclosure, and loading/empty/error/partial states in `tests/unit/sql-lifecycle-workbench.test.tsx`.

### Implementation

- [X] T016 [US1] Implement verified dialect-specific AST adapters and structured unsupported results in `src/lib/sql/lifecycle/parser.ts`, satisfying T013 without regex as the primary parser.
- [ ] T017 [US1] Implement canonical query-block lifecycle construction, logical ordering, per-JOIN stages, warnings, and evidence-based metadata in `src/lib/sql/lifecycle/builder.ts`, satisfying T014.
- [X] T018 [US1] Connect parser and builder to `src/lib/sql/lifecycle/lifecycle.worker.ts`, preserving cancellation and offline behavior from T009–T012.
- [X] T019 [US1] Add the authenticated route and canvas-first shell with timeline and explicit simulation disclosure in `src/app/sql-lifecycle/page.tsx`, `src/app/sql-lifecycle/components/LifecycleWorkbench.tsx`, and `src/components/WorkspaceLayout.tsx`, satisfying T015.
- [X] T020 [US1] Add an entry point preserving the current query and dialect through existing state in `src/app/query-input/page.tsx`, `src/components/Sidebar.tsx`, and `src/locales/en.ts` and `src/locales/vi.ts`.

**Checkpoint**: T013–T020 pass; each supported stage shown is grounded in the parsed query and no unsupported dialect is represented as supported.

## Phase 4: User Story 2 — Explore a stage (P1)

**Goal**: Synchronize timeline, canvas, SQL, details, and nested lifecycle navigation.

**Independent test**: Starting from a generated lifecycle, select a mapped stage and SQL text in either direction, inspect unknown metadata, navigate to a nested query and back, and close/reopen panels.

### Tests — RED first

- [X] T021 [P] [US2] Write RED source-mapping tests for repeated clauses, comments, Unicode, quoted identifiers, nested queries, unavailable spans, and deterministic overlap selection in `tests/unit/sql-lifecycle-source-mapping.test.ts`.
- [ ] T022 [P] [US2] Write RED nested-query tests for parent/child links, CTE dependencies, recursive/cyclic references, default depth 50, configured depth, and limit warnings in `tests/unit/sql-lifecycle-nesting.test.ts`.
- [ ] T023 [P] [US2] Write RED UI tests for timeline/canvas/SQL synchronization, stage details, closable panels, drill-down, keyboard navigation, and unsupported/missing metadata in `tests/unit/sql-lifecycle-exploration.test.tsx`.

### Implementation

- [X] T024 [US2] Implement verified original-input span mapping and stage lookup in `src/lib/sql/lifecycle/sourceMapping.ts`, satisfying T021 without guessed ranges.
- [ ] T025 [US2] Implement nested query and CTE model links, cycle handling, and configurable depth warnings in `src/lib/sql/lifecycle/nesting.ts` and integrate them in `src/lib/sql/lifecycle/builder.ts`, satisfying T022.
- [ ] T026 [US2] Implement keyboard-accessible timeline, selectable React Flow canvas, and stage details in `src/app/sql-lifecycle/components/LifecycleTimeline.tsx`, `src/app/sql-lifecycle/components/LifecycleCanvas.tsx`, and `src/app/sql-lifecycle/components/StageDetails.tsx`, satisfying the relevant cases in T023.
- [ ] T027 [US2] Implement Monaco source highlights, click-to-stage selection, and independently closable/reopenable SQL/detail panels in `src/app/sql-lifecycle/components/LifecycleSqlPanel.tsx` and `src/app/sql-lifecycle/components/LifecycleWorkbench.tsx`, satisfying T023.
- [ ] T028 [US2] Implement nested navigation and a parent-return path in `src/app/sql-lifecycle/components/LifecycleWorkbench.tsx`, satisfying T022–T023.
- [ ] T029 [US2] Add localized stage names, details, unknown-data explanations, and warnings in `src/locales/en.ts` and `src/locales/vi.ts`.

**Checkpoint**: T021–T029 pass independently using a generated fixture model; unavailable spans remain explicitly unavailable.

## Phase 5: User Story 3 — Control the walkthrough (P2)

**Goal**: Let users play and inspect the lifecycle at their chosen speed without relying on motion.

**Independent test**: With a fixture model, play, pause, stop, replay, step, jump, change speed, and verify first/last stage behavior and timer cleanup.

### Tests — RED first

- [ ] T030 [P] [US3] Write RED fake-timer tests for play/pause/resume, stop, next/previous, jump, replay, speed, boundaries, and cleanup in `tests/unit/sql-lifecycle-player.test.ts`.
- [ ] T031 [P] [US3] Write RED player UI tests for accessible controls, synchronized selection, context changes, and reduced motion in `tests/unit/sql-lifecycle-player-ui.test.tsx`.

### Implementation

- [ ] T032 [US3] Implement deterministic player transitions and timer disposal in `src/lib/sql/lifecycle/player.ts`, satisfying T030.
- [ ] T033 [US3] Add play/pause, stop, replay, previous, next, jump, and speed controls in `src/app/sql-lifecycle/components/LifecyclePlayer.tsx` and connect them to `src/app/sql-lifecycle/components/LifecycleWorkbench.tsx`, satisfying T031.
- [ ] T034 [US3] Add localized player labels and stage-position messages in `src/locales/en.ts` and `src/locales/vi.ts`.

**Checkpoint**: T030–T034 pass without connecting to a database or requiring animation.

## Phase 6: User Story 4 — Explain and share analysis (P3)

**Goal**: Offer explicitly illustrative examples, opt-in AI explanations, exports, and reuse of query history.

**Independent test**: With a fixture model and an authenticated saved query, enable/disable labeled examples, export a full lifecycle, and reopen history; verify no AI request occurs before explicit consent.

### Tests — RED first

- [ ] T035 [P] [US4] Write RED tests for deterministic illustrative data, opt-in default, unknown-schema handling, and labeling in `tests/unit/sql-lifecycle-examples.test.tsx`.
- [ ] T036 [P] [US4] Write RED export tests for Mermaid, JSON, Markdown/text disclaimers, complete canonical stages despite grouped views, escaping, and image view scope in `tests/unit/sql-lifecycle-export.test.ts`.
- [ ] T037 [P] [US4] Write RED integration tests for query history reuse, isolation, explicit AI consent, no pre-consent request, and unchanged canonical facts in `tests/unit/sql-lifecycle-history-ai.test.tsx`.

### Implementation

- [ ] T038 [US4] Implement deterministic optional example snapshots and the default-off labeled toggle in `src/lib/sql/lifecycle/examples.ts` and `src/app/sql-lifecycle/components/LifecycleExamples.tsx`, satisfying T035.
- [ ] T039 [US4] Implement canonical Mermaid, JSON, and Markdown/text exports and bounded image export where supported in `src/lib/sql/lifecycle/export.ts` and `src/app/sql-lifecycle/components/LifecycleExport.tsx`, satisfying T036.
- [ ] T040 [US4] Integrate the existing authenticated query-history load path and lifecycle navigation without a new history store in `src/components/ui/QueryHistoryPanel.tsx` and `src/app/sql-lifecycle/components/LifecycleWorkbench.tsx`, satisfying the history cases in T037.
- [ ] T041 [US4] Add a separate, explicitly consented AI explanation action that cannot mutate lifecycle facts in `src/app/sql-lifecycle/components/LifecycleAiExplanation.tsx`, satisfying the AI cases in T037 and existing authentication/entitlement policies.
- [ ] T042 [US4] Localize examples, consent, export, and history actions in `src/locales/en.ts` and `src/locales/vi.ts`.

**Checkpoint**: T035–T042 pass; exported artifacts identify the simulation and no SQL reaches AI without consent.

## Phase 7: Polish and cross-cutting validation

**Purpose**: Verify large-query responsiveness, accessibility, localization, and existing behavior.

- [ ] T043 Write RED integration/performance tests for cancellation and stage discovery with fewer than 50, exactly 50, and 500 tables in `tests/unit/sql-lifecycle-large-query.test.tsx` using `tests/fixtures/sql-lifecycle/large-queries.ts`.
- [ ] T044 Implement deterministic non-quadratic default placement, grouped/progressive rendering, and full-model search/drill-down in `src/app/sql-lifecycle/components/LifecycleCanvas.tsx` and `src/lib/sql/lifecycle/layout.ts`, satisfying T043 without a hard table-count cutoff.
- [ ] T045 Write and run each responsive, keyboard, reduced-motion, Vietnamese/English, light/dark, and error-state test RED first in `tests/unit/sql-lifecycle-accessibility.test.tsx`; fix and verify each behavior in `src/app/sql-lifecycle/components/` before starting the next.
- [ ] T046 Benchmark parse, model, layout, and render separately on documented reference hardware using `tests/fixtures/sql-lifecycle/large-queries.ts`; record fixture characteristics, methodology, cancellation results, and whether the 500-table model meets 10 seconds in `specs/024-sql-lifecycle-visualization/quickstart.md`.
- [ ] T047 Run targeted lifecycle and affected editor/history/graph tests plus `npm run type-check`; record commands and results in `specs/024-sql-lifecycle-visualization/quickstart.md` and resolve feature-caused failures.
- [ ] T048 Document supported dialect constructs, limitations, navigation, simulation/privacy boundaries, export, and large-query behavior in `README.md` and `README_VI.md`.

## Dependencies and execution order

- T001 and T002 can proceed in parallel. T003 follows T001; T004 follows T003, T005 follows T004, and T006 follows T005. No production implementation proceeds if T006 remains blocked.
- Phase 2 depends on T006. Each RED test precedes its paired implementation; T010 follows T008/T009, and T012 follows T010/T011.
- US1 depends on Phase 2. US2, US3, and US4 require the canonical model from US1; US2 and US3 also integrate with the US1 workbench. US4 history integration requires the existing authenticated history path, not US2 or US3.
- T043–T044 depend on a working model and selectable canvas from US1/US2; final validation and documentation follow relevant story work. Existing functionality and performance requirements remain in force.
- Shared files, especially `src/locales/en.ts`, `src/locales/vi.ts`, `src/lib/sql/lifecycle/builder.ts`, and `src/app/sql-lifecycle/components/LifecycleWorkbench.tsx`, are edited sequentially to avoid conflicts.

## Parallel examples

- **US1**: T013, T014, and T015 write different test files after the foundation is available.
- **US2**: T021, T022, and T023 write different test files after the US1 model is available.
- **US3**: T030 and T031 write separate test files; T032 precedes integration in T033.
- **US4**: T035, T036, and T037 write separate test files after the US1 model is available.

## Implementation strategy

1. Complete the parser feasibility gate and foundation; retain a visible blocker if Oracle is not viable.
2. Deliver US1 as the MVP and verify its independent acceptance criteria.
3. Add US2 exploration, US3 playback, and US4 sharing incrementally, running each story's RED/GREEN tests.
4. Validate performance at all specified sizes, accessibility, privacy, localization, and regressions before release; the 500-table target is not a measured result until T046 records it.
