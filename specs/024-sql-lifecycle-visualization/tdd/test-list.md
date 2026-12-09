---
feature: 024-sql-lifecycle-visualization
loop: outside-in
profile: .specify/memory/tdd-profile.md
spec_criteria: 16
planned_at: 9cdc7c9
updated_at: 9cdc7c9
suite_baseline: unknown
---

# Test List: SQL Lifecycle Visualization

The 16 numbered acceptance scenarios in `spec.md` are identified as `USn-ACm` below. Tests and files are planned, not implemented or run. The profile's last recorded green suite is historical; a current baseline must be measured before implementation.

**Gate**: Oracle parser support is unverified. T001–T006 are feasibility work, not evidence that the gate passed. No implementation after T006 begins until that gate is resolved. A test failure caused by a missing import, missing dependency, fixture, or setup is not RED evidence.

## Outer loop: acceptance and integration behaviors

| id | Observable behavior | Traces | Layer | Kind | State | Planned test |
|---|---|---|---|---|---|---|
| A1 | A supported query displays its present stages in logical order and omits absent operations | US1-AC1, FR-003, FR-004, FR-005, SC-001 | integration | example | PENDING | `tests/unit/sql-lifecycle-workbench.test.tsx` |
| A2 | A lifecycle clearly says it is a logical simulation, not database execution | US1-AC2, FR-002, SC-003 | component | example | PENDING | `tests/unit/sql-lifecycle-workbench.test.tsx` |
| A3 | Invalid or unsupported input shows an actionable error without fabricated stages and preserves editing | US1-AC3, FR-005, FR-015 | integration | example | PENDING | `tests/unit/sql-lifecycle-workbench.test.tsx` |
| A4 | Multiple supported JOINs appear as distinct operations with their available source and conditions | US1-AC4, FR-004, FR-014 | integration | example | PENDING | `tests/unit/sql-lifecycle-workbench.test.tsx` |
| A5 | Selecting a stage with a known source range highlights and reveals its original SQL | US2-AC1, FR-009, SC-002 | integration | example | PENDING | `tests/unit/sql-lifecycle-exploration.test.tsx` |
| A6 | Selecting mapped SQL activates its timeline stage, canvas node, and details | US2-AC2, FR-007, FR-008, FR-009, SC-002 | integration | example | PENDING | `tests/unit/sql-lifecycle-exploration.test.tsx` |
| A7 | Unavailable schema or source positions are labeled unavailable instead of guessed | US2-AC3, FR-008, FR-014 | component | example | PENDING | `tests/unit/sql-lifecycle-exploration.test.tsx` |
| A8 | A user enters a supported nested query or CTE and returns to its parent | US2-AC4, FR-010 | integration | example | PENDING | `tests/unit/sql-lifecycle-exploration.test.tsx` |
| A9 | Desktop uses a primary canvas and independently closable and reopenable SQL and detail panels | US2-AC5, FR-007a | component | example | DONE | `tests/unit/sql-lifecycle-workbench.test.tsx` |
| A10 | Playing advances the active stage and synchronizes SQL and canvas | US3-AC1, FR-011 | integration | example | PENDING | `tests/unit/sql-lifecycle-player-ui.test.tsx` |
| A11 | Step, jump, stop, and replay update active stage and control state from paused and completed playback | US3-AC2, FR-011, SC-004 | integration | example | PENDING | `tests/unit/sql-lifecycle-player-ui.test.tsx` |
| A12 | Reduced-motion users can understand and control all stage transitions | US3-AC3, FR-020, SC-005 | component | example | PENDING | `tests/unit/sql-lifecycle-player-ui.test.tsx` |
| A13 | Examples are initially off and become deterministic, clearly labeled illustrative rows only when enabled | US4-AC1, FR-012, FR-013 | component | example | PENDING | `tests/unit/sql-lifecycle-examples.test.tsx` |
| A14 | Generating a lifecycle without opt-in sends no SQL to an AI service | US4-AC2, FR-017 | integration | example | PENDING | `tests/unit/sql-lifecycle-history-ai.test.tsx` |
| A15 | Each supported export represents the selected lifecycle and labels it as simulation | US4-AC3, FR-018, SC-003 | integration | example | PENDING | `tests/unit/sql-lifecycle-export.test.ts` |
| A16 | A user reopens their accessible saved query and regenerates its lifecycle without duplicate history | US4-AC4, FR-019, FR-021 | integration | example | PENDING | `tests/unit/sql-lifecycle-history-ai.test.tsx` |

## Additional cross-cutting acceptance behaviors

| id | Observable behavior | Traces | Layer | Kind | State | Planned test |
|---|---|---|---|---|---|---|
| A17 | The real entry point preserves the user's current SQL and dialect | FR-001, FR-021 | integration | example | PENDING | `tests/unit/sql-lifecycle-workbench.test.tsx` |
| A18 | An authorized user can zoom, pan, and select stages; unauthorized access respects existing policies | FR-007, FR-019 | integration | example | PENDING | `tests/unit/sql-lifecycle-exploration.test.tsx` |
| A19 | Selected stage details show known operation, sources, dependencies, schemas, and warnings without fabricating unknowns | FR-008, FR-014 | component | example | PENDING | `tests/unit/sql-lifecycle-exploration.test.tsx` |
| A20 | Editing the query or dialect cancels stale work and cannot display its result after the new input | FR-016, SC-007 | integration | example | PENDING | `tests/unit/sql-lifecycle-worker.test.ts` |
| A21 | At fewer than 50, exactly 50, and 500 tables, users can cancel and discover every supported stage without a table-count cutoff | FR-016, FR-016a, SC-007 | integration | example | PENDING | `tests/unit/sql-lifecycle-large-query.test.tsx` |
| A22 | Keyboard navigation and error states work at desktop and mobile widths in both languages and themes | FR-020, SC-005 | component | example | PENDING | `tests/unit/sql-lifecycle-accessibility.test.tsx` |
| A23 | The 500-table initial model meets the 10-second target on recorded reference hardware, with model and rendering measured separately | SC-009 | E2E/performance | example | PENDING | T046 benchmark; runner and reference environment not yet verified |
| A24 | Lifecycle generation never executes SQL, connects to a database, or sends a network request | FR-002, FR-017, SC-003 | integration | example | PENDING | `tests/unit/sql-lifecycle-privacy.test.ts` |
| A25 | The default 50-level and a configured nesting limit both stop safely with a warning | FR-010, SC-008 | integration | example | PENDING | `tests/unit/sql-lifecycle-nesting.test.ts` |

## Inner loop: unit and focused component behaviors

| id | Observable behavior | Traces | Layer | Kind | State | Planned test |
|---|---|---|---|---|---|---|
| U1 | Equivalent parsed inputs yield the same semantic lifecycle and stage IDs | FR-012, SC-006 | unit | example | DONE | `tests/unit/sql-lifecycle-model.test.ts` |
| U2 | Identical SQL text in different stage occurrences receives distinct IDs | FR-012, FR-004 | unit | example | DONE | `tests/unit/sql-lifecycle-model.test.ts` |
| U3 | Each verified dialect accepts its supported simple SELECT fixture and reports unsupported syntax without claiming success | FR-003, FR-006, FR-015, SC-001 | unit | example | DONE | `tests/unit/sql-lifecycle-parser.test.ts` |
| U4 | Oracle feasibility probe records SELECT, JOIN, CTE, nested query, syntax failure, and source-location evidence without sending SQL externally | FR-003, FR-006, FR-009, FR-017 | integration | example | DONE — candidate fixture probe passed; broader dialect/span coverage remains | `tests/unit/sql-lifecycle-oracle-feasibility.test.ts` |
| U5 | Each supported clause occurs in the correct query-block logical order | FR-004, SC-001 | unit | example | PENDING | `tests/unit/sql-lifecycle-builder.test.ts` |
| U6 | A clause absent from the query does not create an executed stage | FR-005 | unit | example | PENDING | `tests/unit/sql-lifecycle-builder.test.ts` |
| U7 | Each supported JOIN preserves its distinct type, source, condition, and order | FR-004, FR-014 | unit | example | PENDING | `tests/unit/sql-lifecycle-builder.test.ts` |
| U8 | GROUP/HAVING, DISTINCT, ordering, and dialect-specific pagination reflect supported semantics | FR-004, FR-006 | unit | example | PENDING | `tests/unit/sql-lifecycle-builder.test.ts` |
| U9 | Unmodeled window, set, recursive, or dialect-specific syntax emits a warning rather than fabricated semantics | FR-005, FR-006, FR-015 | unit | example | PENDING | `tests/unit/sql-lifecycle-builder.test.ts` |
| U10 | Unknown wildcard schema and outer-join nullability remain unknown without evidence | FR-014 | unit | example | PENDING | `tests/unit/sql-lifecycle-builder.test.ts` |
| U11 | Source mapping identifies the intended repeated clause in original SQL containing comments, quotes, and Unicode | FR-009, FR-014 | unit | example | DONE | `tests/unit/sql-lifecycle-source-mapping.test.ts` |
| U12 | Missing or ambiguous source mapping is unavailable and has no guessed click target | FR-009, FR-014 | unit | example | DONE | `tests/unit/sql-lifecycle-source-mapping.test.ts` |
| U13 | When mapped stages overlap, the smallest containing source range is selected deterministically | FR-009 | unit | example | DONE | `tests/unit/sql-lifecycle-source-mapping.test.ts` |
| U14 | Supported nested queries and CTEs retain parent-child links and dependencies | FR-010 | unit | example | PENDING | `tests/unit/sql-lifecycle-nesting.test.ts` |
| U15 | Depth immediately below the configured limit remains explorable; reaching the limit warns | FR-010, SC-008 | unit | example | PENDING | `tests/unit/sql-lifecycle-nesting.test.ts` |
| U16 | Cyclic or recursive dependencies terminate safely with an explicit limitation | FR-010, FR-015 | unit | example | PENDING | `tests/unit/sql-lifecycle-nesting.test.ts` |
| U17 | Worker cancellation stops ongoing computation and a stale completion cannot replace a newer result | FR-016 | unit | example | DONE | `tests/unit/sql-lifecycle-worker.test.ts` |
| U18 | Worker creation failure is visible and does not silently start uninterruptible main-thread parsing | FR-015, FR-016 | unit | example | DONE | `tests/unit/sql-lifecycle-worker.test.ts` |
| U19 | Cache reuse is limited to identical SQL, dialect, and options and is cleared on session change | FR-016, FR-019 | unit | example | DONE | `tests/unit/sql-lifecycle-worker.test.ts` |
| U20 | Play advances stages at the chosen speed and pause/resume retains the current stage | FR-011, SC-004 | unit | example | PENDING | `tests/unit/sql-lifecycle-player.test.ts` |
| U21 | Previous and next clamp at lifecycle boundaries and playback ends at the final stage | FR-011, SC-004 | unit | example | PENDING | `tests/unit/sql-lifecycle-player.test.ts` |
| U22 | Stop, replay, and jump select the expected stage and invalidate old timers | FR-011, SC-004 | unit | example | PENDING | `tests/unit/sql-lifecycle-player.test.ts` |
| U23 | Query change or unmount releases player timers and prevents stale stage changes | FR-011, FR-016 | unit | example | PENDING | `tests/unit/sql-lifecycle-player.test.ts` |
| U24 | Illustrative snapshots repeat for identical input and remain labeled as examples | FR-012, FR-013, SC-006 | unit | example | PENDING | `tests/unit/sql-lifecycle-examples.test.tsx` |
| U25 | Export includes off-screen stages and escapes user-derived labels safely | FR-018, FR-016a | unit | example | PENDING | `tests/unit/sql-lifecycle-export.test.ts` |
| U26 | Image export identifies whether it shows the viewport or the complete graph | FR-018 | component | example | PENDING | `tests/unit/sql-lifecycle-export.test.ts` |
| U27 | Opt-in AI explanations remain separate and do not alter deterministic model facts | FR-017 | integration | example | PENDING | `tests/unit/sql-lifecycle-history-ai.test.tsx` |
| U28 | Grouped rendering leaves every supported stage reachable through timeline or search | FR-007, FR-016a, SC-007 | integration | example | PENDING | `tests/unit/sql-lifecycle-large-query.test.tsx` |

## Coverage and open decisions

- The 16 user-story acceptance scenarios map to A1–A16. A17–A25 cover additional functional and success criteria. FR-001 through FR-021, including FR-007a and FR-016a, and SC-001 through SC-009 have at least one trace.
- Oracle coverage, trustworthy source spans, browser worker bundling, and a suitable parser are not proven. The feasibility probe must establish them before the planning gate can pass.
- The test profile does not record an E2E, performance, contract, property, or mutation runner. A23 requires a separately verified browser benchmark procedure; do not pretend Vitest/jsdom measures actual browser responsiveness. Only example tests are planned with the existing runner.
- The 500-table target is a requirement, not a measured result. Hardware, fixture design, warm-up, sampling, and timing boundaries must be recorded before judging it.
- The exact Oracle syntax coverage and the mechanism for generating valid schema-aware illustrative rows need evidence during implementation; unsupported constructs must remain explicitly unavailable.
- TDD execution requires test-first evidence per behavior. Parser feasibility is an investigative gate, not a substitute for RED/GREEN behavior cycles. Installing a new parser during `/speckit-tdd-run` requires a separate explicit user request.

## Verification commands

Copied from the recorded TDD profile; these are historical verified commands, not results from this planning session:

- Single test: `npm test -- tests/unit/sqlSourceClassification.test.ts`
- File: `npm test -- tests/unit/sqlSourceClassification.test.ts`
- Full suite: `npm test`
- Coverage, mutation, acceptance, and E2E commands: not verified in the profile.

For a new feature test, substitute the actual file path in the existing Vitest file-command pattern and record the actual result; do not claim that new command is already verified.
