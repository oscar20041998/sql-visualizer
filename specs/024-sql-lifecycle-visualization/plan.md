# Implementation Plan: SQL Lifecycle Visualization

**Branch**: `develop` | **Feature directory**: `024-sql-lifecycle-visualization` | **Date**: 2026-11-30 | **Spec**: [spec.md](spec.md)

## Summary

Create a canvas-first workbench that explains a query's logical processing, never executes SQL, and synchronizes a timeline, source, graph, details, and player. Preserve the existing workspace shell and tokens. Use parsed query structure, independently verify each dialect, and expose unsupported constructs rather than guessing.

## Technical Context

**Language/Version**: TypeScript, React 19, Next.js 15.

**Primary Dependencies**: Existing SQL parsers, Monaco, `reactflow` v11, and export utilities. The installed parsers do not provide a verified Oracle SELECT path; a candidate WebAssembly parser must pass the feasibility gate before a dependency change.

**Storage**: Reuse the current authenticated query history and SQL state; do not persist a separate lifecycle by default.

**Testing**: Vitest and Testing Library for deterministic models, player, integration, and accessibility; representative browser performance fixtures.

**Target Platform**: Existing desktop and mobile web application.

**Performance Goals**: Initial supported 500-table model within 10 seconds on a documented reference environment. Benchmark fewer than 50, exactly 50, and 500 tables separately. This does not replace existing performance requirements for other features.

**Constraints**: No SQL execution or database connection. No SQL sent to AI without explicit opt-in. Honor privacy, authentication, existing entitlements, and user settings.

**Scale/Scope**: No hard table-count cutoff. Nesting defaults to 50 levels, configurable, with explicit limit warnings.

## Constitution Check

- Multi-dialect and AST validation: **conditional**. Verify supported syntax per dialect; the existing SELECT path does not currently establish Oracle support or complete source ranges. Do not mark the feature complete without evidence.
- Interactive visualization: use the existing React Flow ecosystem, source navigation, and nested drill-down.
- Real-time feedback: synchronize editing and analysis without a page reload; avoid stale results and cancel previous work.
- AI grounding: deterministic facts remain authoritative; AI is opt-in and separate.
- Minimal deployment friction: deterministic path needs neither AI nor a database connection.
- Quality and performance: dialect-specific tests, type safety, accessibility, and existing feature performance remain required.

**Post-design parser gate: provisionally passed for implementation.** With explicit user authorization, `@guanmingchiu/sqlparser-ts@0.64.0` parsed the representative Oracle SELECT fixtures and exposed structured AST constructs and source spans. A Webpack webworker bundle emitted worker chunks and the 3.61 MiB WASM asset after excluding the parser's Node-only `node:fs/promises` branch. `next.config.mjs` now applies that exclusion to client bundles. The worker must set `globalThis.window = globalThis` before importing the package so it selects browser WASM initialization. Browser runtime and full Next.js build verification remain outstanding; unsupported Oracle syntax and missing spans must remain explicit.

**Constitution and performance gate: unresolved acceptance risk.** The constitution requires analysis and graph rendering for queries with more than 50 tables within 1 second; SC-009 requires the initial 500-table model within 10 seconds. Measure these separately and keep the stricter constitutional target. No performance result is established. Dialect source locations vary substantially; validate offsets against original SQL and keep unproven ranges unavailable.

## Project Structure

### Documentation

```text
specs/024-sql-lifecycle-visualization/
├── spec.md
├── plan.md
├── research.md
├── data-model.md
├── contracts/lifecycle-engine.md
├── contracts/workbench-ui.md
└── quickstart.md
```

### Proposed source ownership

```text
src/lib/sql/                  parser adapters and deterministic lifecycle model
src/app/sql-lifecycle/        workbench route and feature components
src/components/               shared shell and navigation integration
src/locales/                  English and Vietnamese translations
tests/unit/                   parser, model, player, and UI tests
```

Keep exact module boundaries subject to the parser feasibility spike. Share existing helpers where their semantics fit rather than copying the current regex analyzer or the relationship graph.

## Implementation Strategy

1. Establish per-dialect AST fixtures, source-location tests, nested query behavior, Oracle SELECT feasibility, and supported-feature warnings. Evaluate the documented WebAssembly candidate in a controlled spike; only change a dependency manifest and install it if that candidate is needed. Resolve Oracle support before promising four-dialect completion.
2. Write failing tests, then implement the typed lifecycle builder and semantic ordering, nested relationships, unknown metadata, and deterministic warnings.
3. Implement a canvas-first screen using the existing theme and shell, timeline, accessible stage navigation, Monaco synchronization, details, and partial/error states.
4. Implement a deterministic player and reduced-motion behavior; clean up on query changes and unmount.
5. Add large-query handling: worker-based analysis, cancellation via worker termination where necessary, stale-result guards, grouped or progressive rendering, deterministic non-quadratic default layout, stable stage IDs, and accessible search/drill-down without silently discarding data. An unavailable worker yields a clear error rather than an uninterruptible main-thread fallback.
6. Integrate existing query input/history and optional AI with explicit consent; add Mermaid, JSON, Markdown, and bounded image export.
7. Test both languages and themes, desktop/mobile, accessibility, dialect boundaries, 50/500-table fixtures, and regressions. Publish actual reference hardware, input characteristics, timings, and limitations.

## Risks and Decisions

- Oracle package presence is not evidence that it can parse SELECT queries: the installed parser rejected a simple SELECT in the preliminary probe. Investigate existing alternatives before changing dependencies.
- AST `loc` availability differs between dialects and nodes. Do not invent clause ranges; identify unavailable ranges and keep the rest of the model usable.
- The existing graph's force layout performs pairwise work; do not run it unbounded on very large graphs. Grouping and progressive rendering affect presentation, never the canonical model.
- The 500-table target is a requirement, not a measured result. Hardware, fixture design, and the worker/cancellation strategy must be validated before the gate closes.
- Test ordering of aggregates without GROUP BY, window functions, set operations, and dialect-specific pagination; warn for unsupported constructs instead of applying an invented universal ordering.
- The engine and UI integration contracts are in [lifecycle-engine.md](contracts/lifecycle-engine.md) and [workbench-ui.md](contracts/workbench-ui.md); neither implies the feature is already implemented.
