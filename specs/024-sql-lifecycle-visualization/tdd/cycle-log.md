# TDD Cycle Log: SQL Lifecycle Visualization

## U1 — Query-context model identity

- **RED command**: `npm test -- tests/unit/sql-lifecycle-model.test.ts`
- **RED result**: Failed as expected at `changed.id` because the bootstrap returned the same placeholder ID (`lifecycle`) for different SQL. Test setup and import succeeded.
- **GREEN change**: Replaced the placeholder with a deterministic hash of dialect and exact SQL context.
- **GREEN command/result**: `npm test -- tests/unit/sql-lifecycle-model.test.ts` — 1 test passed; `npm run type-check` passed.
- **Refactor summary**: Pending.
- **Final test result**: Passed.

## U2 — Repeated operation identities

- **RED command**: `npm test -- tests/unit/sql-lifecycle-model.test.ts -t 'repeated operation types'`
- **RED result**: Failed as expected because both `join` stages had the same placeholder ID. Test setup and import succeeded.
- **GREEN change**: Derive each stage ID from lifecycle ID, operation, and sequence.
- **GREEN command/result**: `npm test -- tests/unit/sql-lifecycle-model.test.ts` — 2 tests passed; `npm run type-check` passed.
- **Refactor summary**: No separate refactor needed.
- **Final test result**: Passed.

## Error outcome — No fabricated stages

- **RED command**: `npm test -- tests/unit/sql-lifecycle-model.test.ts -t 'analysis has an error'`
- **RED result**: Failed as expected because the error result still contained the supplied projection stage. Test setup and import succeeded.
- **GREEN change**: Clear stages whenever the model status is `error`.
- **GREEN command/result**: `npm test -- tests/unit/sql-lifecycle-model.test.ts` — 3 tests passed; `npm run type-check` passed.
- **Refactor summary**: No separate refactor needed.
- **Final test result**: Passed.

## Unknown metadata — Validate source ranges

- **RED command**: `npm test -- tests/unit/sql-lifecycle-model.test.ts -t 'unsupported schema metadata'`
- **RED result**: Failed as expected because the invalid reversed source range was returned unchanged. Test setup and import succeeded.
- **GREEN change**: Retain only finite integer, non-empty half-open source ranges bounded by the original SQL UTF-16 length; leave absent/invalid spans and schema metadata null.
- **GREEN command/result**: `npm test -- tests/unit/sql-lifecycle-model.test.ts` — 4 tests passed; `npm run type-check` passed.
- **Refactor summary**: No separate refactor needed.
- **Final test result**: Passed.

## Partial outcome — Preserve verified stages with warnings

- **RED command**: `npm test -- tests/unit/sql-lifecycle-model.test.ts -t 'limitation warning'`
- **RED result**: Failed as expected because a warning-only result was incorrectly labeled `complete`. Test setup and import succeeded.
- **GREEN change**: Infer `partial` status when warnings exist unless the caller provides an explicit status.
- **GREEN command/result**: `npm test -- tests/unit/sql-lifecycle-model.test.ts` — 5 tests passed; `npm run type-check` passed.
- **Refactor summary**: No separate refactor needed.
- **Final test result**: Passed.

## Worker request — Match responses by request ID

- **RED command**: `npm test -- tests/unit/sql-lifecycle-worker.test.ts`
- **RED result**: Failed as expected because the bootstrap worker client did not post the analysis request. After fixing the test to observe promise rejection, there were no setup or unhandled-promise errors.
- **GREEN change**: Lazily construct the worker, send the typed request, and resolve the response matching its request ID.
- **GREEN command/result**: `npm test -- tests/unit/sql-lifecycle-worker.test.ts` — 1 test passed.
- **Refactor summary**: The worker is created only on first analysis.
- **Final test result**: Passed.

## Worker construction — Explicit unavailable error

- **RED command**: `npm test -- tests/unit/sql-lifecycle-worker.test.ts -t 'construction failures'`
- **RED result**: Failed as expected because the raw constructor error escaped instead of the worker-unavailable error type. No fallback was invoked.
- **GREEN change**: Convert worker-factory errors into `LifecycleWorkerUnavailableError` and do not fall back to main-thread parsing.
- **GREEN command/result**: `npm test -- tests/unit/sql-lifecycle-worker.test.ts` — passed with the worker request and cancellation tests.
- **Refactor summary**: No separate refactor needed.
- **Final test result**: Passed.

## Worker runtime failure — Reject pending analysis

- **RED command**: `npm test -- tests/unit/sql-lifecycle-worker.test.ts -t 'worker runtime errors'`
- **RED result**: Failed as expected because no worker error handler was installed, leaving analysis pending.
- **GREEN change**: Install an error handler that terminates the broken worker and rejects all pending requests with an explicit unavailable error.
- **GREEN command/result**: `npm test -- tests/unit/sql-lifecycle-worker.test.ts tests/unit/sql-lifecycle-model.test.ts` — 12 tests passed; `npm run type-check` passed.
- **Refactor summary**: Worker errors invalidate the generation so late responses cannot be applied.
- **Final test result**: Passed.

## Cancellation — Terminate in-flight worker

- **RED command**: `npm test -- tests/unit/sql-lifecycle-worker.test.ts -t 'terminating the worker'`
- **RED result**: Failed as expected because `cancel()` neither terminated the worker nor rejected the pending request.
- **GREEN change**: Terminate the active worker, invalidate pending responses, and reject in-flight requests with an explicit cancellation error.
- **GREEN command/result**: `npm test -- tests/unit/sql-lifecycle-worker.test.ts` — passed with the request and worker-construction tests.
- **Refactor summary**: The worker can be recreated for a subsequent request.
- **Final test result**: Passed.

## Stale response — Ignore prior worker generation

- **RED command**: `npm test -- tests/unit/sql-lifecycle-worker.test.ts -t 'stale worker response'`
- **RED result**: Failed as expected because a response from the terminated worker resolved a request sent to its replacement.
- **GREEN change**: Track worker generations and ignore messages from a terminated generation.
- **GREEN command/result**: `npm test -- tests/unit/sql-lifecycle-worker.test.ts` — all 6 then-current worker tests passed.
- **Refactor summary**: Each worker callback closes over its creation generation.
- **Final test result**: Passed.

## Cache reuse — Exact analysis context

- **RED command**: `npm test -- tests/unit/sql-lifecycle-worker.test.ts -t 'cached result'`
- **RED result**: Failed as expected because identical analysis invoked the worker twice instead of reusing its completed result.
- **GREEN change**: Cache completed/partial results in a bounded in-memory LRU-like map and rewrite request IDs on cache hits.
- **GREEN command/result**: `npm test -- tests/unit/sql-lifecycle-worker.test.ts -t 'cached result'` — passed.
- **Refactor summary**: Errors and cancelled results are not cached.
- **Final test result**: Passed.

## Cache isolation — Dialect, options, session

- **RED command**: `npm test -- tests/unit/sql-lifecycle-worker.test.ts -t 'uses SQL, dialect'`
- **RED result**: Failed as expected because SQL-only cache keys incorrectly reused results across dialect/options, and `setSession` did not clear entries.
- **GREEN change**: Include exact SQL, dialect, nesting limit, and parser/model versions in the key; clear cached SQL on session change.
- **GREEN command/result**: `npm test -- tests/unit/sql-lifecycle-worker.test.ts` — all 6 then-current worker tests passed; `npm run type-check` passed.
- **Refactor summary**: Cache remains scoped to the client instance and is cleared on disposal.
- **Final test result**: Passed.

## Dialect adapters — AST-only parsing and explicit unsupported outcomes

- **RED command**: `npm test -- tests/unit/sql-lifecycle-parser.test.ts`
- **RED result**: Failed as expected because the parser adapter returned `unsupported` for a supported MySQL SELECT. Test setup and import succeeded.
- **GREEN change**: Added the node-sql-parser adapters for MySQL, PostgreSQL, and SQL Server, and the authorized local Oracle WASM parser adapter. Results distinguish parsed SELECT ASTs, unsupported non-SELECT syntax, and parse failures; parser-derived token offsets are reported only when present.
- **GREEN command/result**: `npm test -- tests/unit/sql-lifecycle-parser.test.ts` — 6 tests passed across supported fixture queries, malformed fixtures, and non-SELECT syntax; `npm run type-check` passed.
- **Refactor summary**: No SQL-clause regex extraction is used; Oracle locations are represented only as line/column metadata.
- **Final test result**: Passed.

## Lifecycle builder — Logical order, omission, joins, warnings

- **RED command**: `npm test -- tests/unit/sql-lifecycle-builder.test.ts`
- **RED result**: Failed as expected because the initial builder produced no stages for clauses present in a parsed SELECT, omitted individual JOIN conditions, and did not expose query initialization/final result stages. Test setup and import succeeded.
- **GREEN change**: Added AST-based canonical stages for query initialization, CTE, FROM, individual JOIN, filter, grouping, aggregation, HAVING, projection, DISTINCT, sorting, pagination, and final result. Dependencies point to the preceding stage; JOIN conditions use parser-provided ranges. Empty dialect-specific parser defaults no longer create DISTINCT or pagination stages. Window, set-operation, nested source, and Oracle limitations remain visible.
- **GREEN command/result**: `npm test -- tests/unit/sql-lifecycle-builder.test.ts tests/unit/sql-lifecycle-worker.test.ts tests/unit/sql-lifecycle-privacy.test.ts` — 18 tests passed; `npm run type-check` passed after fixing test dialect typing.
- **Refactor summary**: Oracle returns partial/no-stage until its AST adapter exists; subquery sources stay unknown rather than being presented as verified tables.
- **Final test result**: Passed.

## Worker integration — Analyze locally and preserve privacy boundary

- **RED command**: `npm test -- tests/unit/sql-lifecycle-privacy.test.ts`
- **RED result**: Failed as expected because the worker returned its placeholder `error` result instead of a lifecycle for a valid MySQL SELECT. Test setup and import succeeded.
- **GREEN change**: Connect worker analysis to the dialect parser and lifecycle builder; parser failures remain explicit errors and model warnings/status are preserved. Added a worker-message test that verifies the request reaches the local analyzer and posts its staged result.
- **GREEN command/result**: `npm test -- tests/unit/sql-lifecycle-worker.test.ts tests/unit/sql-lifecycle-privacy.test.ts` — 9 tests passed; `npm run type-check` passed; `npx next build` completed.
- **Refactor summary**: Oracle parse output remains explicitly partial until a lifecycle AST adapter exists. The privacy test asserts successful offline model generation with no AI/network calls.
- **Final test result**: Passed.

## Workbench — Preserve input, disclose simulation, report outcomes

- **RED command**: `npm test -- tests/unit/sql-lifecycle-workbench.test.tsx`
- **RED result**: Failed as expected because the initial workbench stub did not expose stages, loading/error/partial states, or simulation disclosure. Test setup and import succeeded.
- **GREEN change**: Added the workbench with the input SQL and dialect, ordered lifecycle stages, explicit simulation-only disclosure, loading/empty/error/partial/cancelled states, cleanup on input changes, and English/Vietnamese labels. Added the authenticated workspace route and an entry from the query editor that saves its current SQL before navigation.
- **GREEN command/result**: `npm test -- tests/unit/sql-lifecycle-workbench.test.tsx tests/unit/AppLayout.test.tsx` — 10 tests passed; `npm run type-check` passed; `npx next build` completed.
- **Refactor summary**: Analysis stays in the worker client and is cancelled/disposed when the input changes or the view unmounts.
- **Final test result**: Passed.

## US2 source mapping — Verified stage lookup

- **RED command**: `npm test -- tests/unit/sql-lifecycle-source-mapping.test.ts`
- **RED result**: The focused suite failed because the source-mapping bootstrap returned no stage for mapped SQL offsets. Setup and imports succeeded.
- **GREEN change**: Added half-open UTF-16 offset lookup over model-validated source spans, selecting the smallest containing span and retaining stage order as the deterministic tie-breaker. Added parser-derived coverage for comments, quoted identifiers, repeated clause text, Unicode, and nested expressions that must not receive guessed click targets.
- **GREEN command/result**: `npm test -- tests/unit/sql-lifecycle-source-mapping.test.ts` — 5 tests passed.
- **Refactor summary**: Unknown spans and invalid offsets have no target; original SQL remains the source of truth.
- **Final test result**: Passed.

## Canvas-first route — Post-implementation verification

- **RED evidence**: Not captured for the later React Flow panel assertions; these were added after the UI change and do not constitute a TDD cycle.
- **Implementation summary**: The React Flow canvas presents the stage sequence and details; users can select a stage and independently close and reopen SQL and details panels. The route remains within the authenticated workspace layout.
- **Verification command/result**: `npm test -- tests/unit/sql-lifecycle-workbench.test.tsx` — 4 tests passed; `npm run type-check` passed; `npx next build` completed.
- **Remaining validation**: React Flow is mocked in jsdom because `ResizeObserver` is not present there; browser interaction remains to be verified.

## Builder query-block scope — Aggregate attribution

- **RED command**: `npm test -- tests/unit/sql-lifecycle-builder.test.ts -t 'does not assign a nested query aggregate'`
- **RED result**: Failed as expected because recursive AST traversal attributed a nested SELECT's `COUNT` to the outer query. Parsing and setup succeeded.
- **GREEN change**: Aggregate detection now inspects only the current SELECT's projection and HAVING clause.
- **GREEN command/result**: `npm test -- tests/unit/sql-lifecycle-builder.test.ts -t 'does not assign a nested query aggregate'` — passed.
- **Refactor summary**: Kept the explicit partial warning for unsupported nested query navigation.
- **Final test result**: Passed.

## Playback gate — Complete analysis

- **RED command**: `npm test -- tests/unit/sql-lifecycle-workbench.test.tsx -t 'only enables running'`
- **RED result**: Failed as expected because no run-lifecycle button exists. Loading, error, partial, and successful outcomes are covered by the focused test.
- **GREEN change**: Added a disabled run control until a complete analysis with stages is available, scoped to the current SQL and dialect. Partial analyses remain visible but cannot run.
- **GREEN command/result**: `npm test -- tests/unit/sql-lifecycle-workbench.test.tsx -t 'only enables running'` — passed.
- **Refactor summary**: Analysis outcomes are associated with their SQL and dialect to prevent stale results enabling the control.
- **Final test result**: Passed.

## Playback — Advance and replay

- **RED command**: `npm test -- tests/unit/sql-lifecycle-workbench.test.tsx -t 'runs through the stages'`
- **RED result**: Failed as expected because clicking the run control did not advance to the second stage.
- **GREEN change**: Added a 1.2-second stage progression, automatic completion and restart, with active-stage color and reduced-motion-aware visual feedback.
- **GREEN command/result**: `npm test -- tests/unit/sql-lifecycle-workbench.test.tsx -t 'runs through the stages'` — passed.
- **Refactor summary**: Playback updates the existing shared stage selection used by the timeline, canvas, SQL, and details.
- **Final test result**: Passed.

## Playback — Reset on query changes

- **RED command**: `npm test -- tests/unit/sql-lifecycle-workbench.test.tsx -t 'discards playback'`
- **RED result**: Failed as expected because playback resumed when returning to an earlier SQL input after a query change.
- **GREEN change**: Reset playback and stage selection when SQL or dialect changes; pending timers are disposed by the playback effect.
- **GREEN command/result**: `npm test -- tests/unit/sql-lifecycle-workbench.test.tsx` — 8 tests passed, including pause/resume and input-change coverage.
- **Refactor summary**: The timer is scoped to the current analysis and is cleaned up when playback stops or the view unmounts.
- **Final test result**: Passed.

## Stage details — Clause conditions, tables in scope, source ranges

- **RED command**: `npx vitest run tests/unit/sql-lifecycle-builder.test.ts`
- **RED result**: Failed as expected: `filter` condition was null instead of `c.active = 1`.
- **GREEN change**: Added `clauseScan.ts` (top-level clause scan with comments/strings/subqueries masked, skipped for set operations and repeated keywords) and applied it in both builders; the details panel shows line ranges and "Not applicable" for initialization, CTE and final-result stages. Derived-table FROM sources keep no span (source-mapping test).
- **GREEN command/result**: `npx vitest run tests/unit/sql-lifecycle-` — 52 tests passed; `npm run type-check` clean.
- **Refactor summary**: None.
- **Final test result**: Passed.
