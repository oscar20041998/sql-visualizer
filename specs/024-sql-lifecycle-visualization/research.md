# Research: SQL Lifecycle Visualization

## Parser and dialects

**Decision**: Use AST-backed dialect adapters with explicit supported and unsupported outcomes. Investigate the existing parsers before considering any additional dependency.

**Rationale**: `src/lib/sql/sqlAnalyzer.ts` identifies its primary analysis as regex-based. `src/lib/codegen/parseSql.ts` has AST-based normalization for MySQL, PostgreSQL, and SQL Server, but no Oracle SELECT grammar mapping. Its existing normalized model does not provide lifecycle-level source locations or nested query models.

**Evidence**: A local probe of `node-sql-parser` with location support found positions for a simple MySQL SELECT and its expressions, a WHERE expression position but no root location for the PostgreSQL example, and no printed root/FROM/WHERE locations for the SQL Server example. The installed `oracle-sql-parser` `parse` method rejected a simple SELECT, expecting DDL. These are narrow probes, not comprehensive dialect results.

**Alternative considered**: Reusing regex clause extraction as the source of truth. Rejected because comments, nesting, strings, repeated clauses, and dialect syntax make it unreliable.

**Open verification**: Test actual ASTs and source ranges for each required construct and dialect, including nested and recursive cases. Find a verified Oracle SELECT parser path; if unavailable, report the limitation and keep the release gate open.

**Oracle candidate, not selected**: [`@guanmingchiu/sqlparser-ts`](https://github.com/guan404ming/sqlparser-ts) documents an Oracle dialect and browser/Node WebAssembly support under Apache-2.0. Its [upstream Oracle tests](https://github.com/guan404ming/sqlparser-ts/blob/main/tests/dialects/oracle.test.ts) include basic SELECT and Oracle-specific syntax; these tests were inspected, not run here. Neither the README nor those tests establish this feature's required construct coverage, accurate spans, 500-table performance, bundling in this Next.js app, or maintenance suitability. Evaluate it against the acceptance fixtures and security/license policies before adding any dependency; do not send user SQL to a hosted parser.

## Source mapping

**Decision**: Record only proven locations using original-input half-open UTF-16 offsets; convert them to Monaco positions at the UI boundary. Prefer grammar/token locations when available. If no reliable mapping exists, mark the stage as unmapped rather than deriving a location from a regex match or guessing.

**Rationale**: Existing MySQL grammar contexts expose token offsets in `src/lib/sql/mysqlObjectParser.ts`. Existing `node-sql-parser` location coverage differs by dialect and AST node even with locations requested. Grammar output and offsets must be validated against repeated clauses, comments, Unicode, quoted identifiers, and nested queries before enabling bidirectional mapping.

**Alternative considered**: Assume AST locations exist consistently for all dialects or match source text after normalization. Rejected because both approaches can highlight the wrong occurrence.

## Feasibility probe (2026-12-01)

**Command**: `npm test -- tests/unit/sql-lifecycle-oracle-feasibility.test.ts` (4 tests passed). The probe parses the local dialect fixtures with installed `node-sql-parser@5.4.0`, requests AST locations, checks that malformed queries do not produce a SELECT root, and exercises the installed Oracle parser in-process. It makes no network requests.

| Dialect / fixture | AST nodes | Nodes with `loc` | Outcome |
|---|---:|---:|---|
| MySQL CTE, nested query, joins, pagination | 31 | 24 | SELECT AST |
| MySQL window | 10 | 6 | SELECT AST |
| MySQL aggregate without GROUP BY | 3 | 2 | SELECT AST |
| MySQL UNION ALL | 4 | 4 | SELECT AST |
| MySQL malformed | 0 | 0 | No SELECT AST |
| PostgreSQL CTE, nested query, joins, pagination | 52 | 6 | SELECT AST |
| PostgreSQL window | 15 | 0 | SELECT AST |
| PostgreSQL aggregate without GROUP BY | 4 | 0 | SELECT AST |
| PostgreSQL UNION ALL | 8 | 0 | SELECT AST |
| PostgreSQL malformed | 0 | 0 | No SELECT AST |
| SQL Server CTE, nested query, joins, pagination | 37 | 1 | SELECT AST |
| SQL Server window/TOP | 9 | 1 | SELECT AST |
| SQL Server aggregate without GROUP BY | 3 | 0 | SELECT AST |
| SQL Server UNION ALL | 4 | 0 | SELECT AST |
| SQL Server malformed | 8 | 2 | Non-SELECT AST; rejected by the probe |

These are narrow fixture results, not full dialect certification. Location availability is inconsistent and must be checked on the exact AST node used by any stage; whole-query `loc` cannot be assumed.

**Oracle candidate result**: With explicit user authorization, added `@guanmingchiu/sqlparser-ts@0.64.0` (Apache-2.0) to `package.json` and `package-lock.json`. The focused probe passed Oracle CTE/nested JOIN/FETCH, analytic window, aggregate without GROUP BY, and UNION ALL fixtures; malformed SQL throws instead of returning a SELECT model. The resulting AST has a `Query` root, structural `Join`, `LimitOffset`, `WindowSpec`, and `SetOperation` nodes, and line/column spans (47 span-bearing nodes for the CTE/nested JOIN/FETCH fixture, 9 for the window fixture, 4 for aggregate, 6 for set operation). These spans are not precomputed UTF-16 offsets; convert only verified locations and keep absent mappings unavailable.

**Worker/Next.js packaging**: A production Webpack `webworker` bundle succeeded with the candidate's `node:fs/promises` dynamic import excluded via `IgnorePlugin`, emitting the worker chunks plus a 3.61 MiB WASM asset. Added this exclusion to the client-side Webpack configuration in `next.config.mjs`. The worker bootstrap must set `globalThis.window = globalThis` before dynamically importing the package: its browser detection tests for `window` and otherwise selects its Node filesystem loader, which is not available in a Web Worker. The webpack probe used this bootstrap. Browser runtime loading and the full Next.js application build still require verification.

**Previous Oracle parser results**: `node-sql-parser@5.4.0` rejects `database: 'Oracle'`; `oracle-sql-parser@0.1.0` is MIT-licensed and loads locally but rejects every SELECT fixture, expecting DDL. Neither provides an Oracle SELECT AST for this feature.

**Dependency decision**: The candidate remains experimental. It is local-only, ships its WASM module in the package, declares no runtime dependencies, and has an Apache-2.0 license. Do not claim complete Oracle dialect coverage from this limited fixture matrix; record unsupported syntax and continue validating AST semantics and spans during adapter work.

**Additional gate**: The constitution requires analysis and graph rendering for queries with more than 50 tables to complete within 1 second, while the feature spec sets a 10-second model-generation target for 500 tables. These targets are not equivalent, and no benchmark has been run. Track both measurements separately and do not claim constitution compliance unless the stricter threshold is met or governance explicitly changes it.

## Logical ordering and special cases

**Decision**: The builder expresses logical semantics per supported dialect and query block, not a purported physical execution plan. Distinguish syntax order from logical order, and avoid constructing a universal sequence for constructs whose semantics are not modeled.

**Rationale**: The [SQL Server SELECT documentation](https://learn.microsoft.com/en-us/sql/t-sql/queries/select-transact-sql?view=sql-server-ver17) distinguishes logical binding order from actual physical execution. [PostgreSQL SELECT](https://www.postgresql.org/docs/current/sql-select.html) notes that `HAVING` can make a grouped query without `GROUP BY`, and that output expression evaluation may differ from the simplified logical order. [Oracle analytic functions](https://docs.oracle.com/en/database/oracle/oracle-database/23/sqlrf/Analytic-Functions.html) occur after joins, WHERE, grouping, and HAVING; a window's own ordering is not necessarily the final result order.

**Alternative considered**: Always produce the same fixed stage list based on textual clause order. Rejected: absent stages, window functions, set operations, aggregation without GROUP BY, TOP/FETCH, and dialect-specific constructs require distinct handling.

**Acceptance**: The dialect fixture matrix must cover aggregates without GROUP BY, window expressions, nested and correlated queries, set operations, `TOP`, `FETCH`, `LIMIT`, and `OFFSET`. Constructs without verified modeling must produce an explicit warning or error rather than an invented sequence.

## Workbench and source synchronization

**Decision**: Preserve the existing authenticated shell; place the data-flow canvas first and provide closable SQL and detail panels.

**Rationale**: The application already has a Monaco editor and an existing React Flow graph. The user explicitly chose a canvas-first layout. The [UI contract](contracts/workbench-ui.md) defines states, accessibility, and mobile adaptation.

**Alternative considered**: A separate standalone demo or an editor-dominated screen. Rejected because it would duplicate the product or conflict with the selected layout.

## Scaling and responsiveness

**Decision**: Preserve a complete canonical lifecycle, generate a simplified or grouped view for large graphs, render progressively, and make individual stages searchable and accessible. Use a feature-specific worker for analysis and explicit request IDs; terminate and replace the worker when cancellation cannot interrupt a parser.

**Rationale**: The existing graph has a simplified mode at 50 tables, but its force layout uses pairwise work and should not be assumed suitable for 500 tables. The current source search did not identify reusable worker infrastructure. Grouping must not alter logical semantics or silently discard operations. Reuse the established `reactflow` v11 integration rather than mixing it with the separately installed `@xyflow/react` v12 API.

**Alternative considered**: Render every detail and apply a force layout to every node at once. Rejected as a scaling risk. If workers cannot be created, show an actionable error instead of silently falling back to an uninterruptible main-thread parse.

**Open verification**: Construct realistic 50- and 500-table fixtures, record reference hardware, measure parse/model/layout/render separately, and test cancellation. The 10-second model target has not been measured.

## Data, export, and privacy

**Decision**: Reuse existing query history and image-export patterns; export the canonical lifecycle as Mermaid, JSON, and Markdown independently of the visible canvas. Illustrative rows are off by default. AI is explicitly opt-in.

**Rationale**: A screenshot of a grouped or virtualized canvas may not represent the complete model. Unknown schemas and row counts must remain unknown.

**Alternative considered**: Persisting a second query history or describing synthetic data as results. Rejected for consistency and correctness.
