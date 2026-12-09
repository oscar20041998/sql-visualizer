# Feature Specification: SQL Lifecycle Visualization

**Feature Branch**: Current branch

**Created**: 2026-11-30

**Status**: Draft

**Input**: SQL Lifecycle Visualization for developers and DBAs, as described in `docs/ui-prompts/20261130/ui-query-life-cycle.prompt.md`.

## Clarifications

### Session 2026-11-30

- Q: Which desktop layout should the workbench use? → A: Make the canvas primary, with closable SQL and detail panels.
- Q: Should synthetic examples be enabled by default? → A: No; users may enable them.
- Q: How should large queries be handled? → A: Provide solutions both below and above 50 tables, including queries with many tables.
- Q: What large-query scale is required for initial testing? → A: 500 tables; this is a benchmark, not a maximum supported query size.
- Q: What is the default maximum analysis nesting depth? → A: 50 levels, configurable, with a warning when the limit is reached.
- Q: What is the target time to generate the initial model for a 500-table fixture? → A: At most 10 seconds on a documented reference environment.

## User Scenarios & Testing

### User Story 1 - Inspect the logical processing order (Priority: P1)

A developer or DBA opens an existing SQL query and examines the logical stages and their relationships without connecting to a database.

**Why this priority**: An accurate, clearly labeled logical model is the foundation of the feature.

**Independent Test**: Open a supported SELECT query and inspect its dynamically generated stages and explanations.

**Acceptance Scenarios**:

1. **Given** a supported SELECT query, **When** a user opens the lifecycle, **Then** the query's present operations appear in their logical order and absent operations are not presented as executed.
2. **Given** a lifecycle, **When** the user inspects it, **Then** the interface clearly identifies it as a logical simulation, not database execution.
3. **Given** invalid or unsupported syntax, **When** analysis cannot establish a lifecycle, **Then** the user receives an actionable explanation without fabricated stages and can return to editing.
4. **Given** a query with multiple joins, **When** the lifecycle is generated, **Then** each supported join appears as a separate operation with its available condition and source.

### User Story 2 - Explore a stage (Priority: P1)

A user selects a stage in the timeline, graph, or SQL and sees its available source, relationships, transformation, and limitations.

**Why this priority**: Synchronized context lets users understand the relationship between SQL text and logical operations.

**Independent Test**: Select a stage from the timeline and SQL, then verify the other views and detail panel follow the selection.

**Acceptance Scenarios**:

1. **Given** a stage with a known source location, **When** it becomes active, **Then** the corresponding SQL is highlighted and brought into view.
2. **Given** SQL text associated with a known stage, **When** the user selects it, **Then** the matching timeline and graph stage and its details become active.
3. **Given** unavailable schema or source-location information, **When** the user inspects a stage, **Then** the interface identifies the information as unavailable instead of guessing.
4. **Given** a nested query or CTE, **When** a user drills into its supported lifecycle, **Then** its parent relationship is visible and the user can return to the parent.
5. **Given** a desktop viewport, **When** the user opens a lifecycle, **Then** the canvas is the primary work area and the SQL and detail panels can be closed and reopened.

### User Story 3 - Control the walkthrough (Priority: P2)

A user plays or steps through stages at a chosen speed, or directly navigates to a stage.

**Why this priority**: Playback turns the model into a guided educational walkthrough.

**Independent Test**: Play, pause, step forward and back, stop, replay, and change speed in an available lifecycle.

**Acceptance Scenarios**:

1. **Given** a lifecycle, **When** playback starts, **Then** the active stage and corresponding source and graph advance in order.
2. **Given** paused or completed playback, **When** a user steps, jumps, stops, or replays, **Then** the visible active stage and control state match the action.
3. **Given** reduced-motion preferences, **When** a lifecycle is explored, **Then** its information and controls remain usable without relying on motion.

### User Story 4 - Explain and share the analysis (Priority: P3)

A user inspects clearly identified illustrative examples, optionally requests AI explanation, and exports or reopens the logical analysis.

**Why this priority**: Examples and portable artifacts support learning and collaboration after the core model is trustworthy.

**Independent Test**: Toggle examples, export a lifecycle summary, and reopen an existing query through its history.

**Acceptance Scenarios**:

1. **Given** illustrative rows are available, **When** a user explicitly enables them, **Then** they are deterministic and explicitly labeled as examples; they are off by default and can be disabled again.
2. **Given** a user has not enabled AI explanations, **When** a lifecycle is generated, **Then** the feature does not send its SQL to an AI service.
3. **Given** a generated lifecycle, **When** the user exports a supported format, **Then** the output represents that lifecycle and identifies it as a logical simulation.
4. **Given** a saved query accessible to the user, **When** the user reopens it, **Then** the lifecycle can be regenerated without creating a separate, conflicting history.

### Edge Cases

- Empty, partial, malformed, unsupported, or non-SELECT input reports a clear limitation without breaking the editor.
- Dialect-specific pagination and other syntax must not be assigned misleading universal semantics.
- Nested, recursive, or cyclic dependencies must terminate safely; unsupported behavior is disclosed.
- Multiple or repeated clauses, comments, strings, and quoted identifiers must not produce guessed source highlights.
- `SELECT *`, unknown schemas, missing metadata, and outer joins must not produce invented output columns or nullability.
- Changing the query, dialect, or active nested context during analysis or playback must not leave stale results or active timers.
- A query too large for immediate processing must provide responsive progress, cancellation, or a clear limit rather than freezing the workspace.
- Queries above 50 tables must remain supported without a hard 50-table cutoff, while preserving access to individual operations and disclosed limitations.
- The interface remains usable with keyboard navigation, small screens, both supported languages, and both themes.

## Requirements

### Functional Requirements

- **FR-001**: Users MUST open the lifecycle from an existing query in the application and identify the selected dialect.
- **FR-002**: The feature MUST describe itself as a logical simulation and MUST NOT execute user SQL or connect to a database.
- **FR-003**: The lifecycle MUST be derived from parsed query structure rather than regular-expression clause extraction.
- **FR-004**: The feature MUST model supported query initialization, CTE, FROM, individual JOIN, WHERE, GROUP BY, HAVING, SELECT, DISTINCT, ORDER BY, pagination, and final-result stages in their applicable logical order.
- **FR-005**: The feature MUST omit operations absent from the query and explain unsupported or ambiguous constructs.
- **FR-006**: The feature MUST support MySQL, PostgreSQL, SQL Server, and Oracle syntax to the extent verified by dialect-specific tests and disclose unsupported constructs without treating guesses as facts.
- **FR-007**: A user MUST be able to select stages in a timeline and a zoomable, pannable data-flow view.
- **FR-007a**: On desktop the canvas MUST be the main work area, with independently closable and reopenable SQL and stage-detail panels.
- **FR-008**: Selecting a stage MUST show its available explanation, source, dependencies, operations, input and output information, and warnings.
- **FR-009**: Known source ranges MUST synchronize selection between the lifecycle and SQL in both directions; unknown ranges MUST be identified as unavailable.
- **FR-010**: Supported nested queries and CTEs MUST be navigable with parent-child relationships and cycle protection. The default maximum depth MUST be 50 levels and configurable; reaching it MUST produce a warning.
- **FR-011**: Users MUST play, pause, stop, step in either direction, jump, replay, and choose playback speed; playback MUST clean up when its context changes.
- **FR-012**: The model and any illustrative data MUST be deterministic for the same query, dialect, and configuration.
- **FR-013**: Illustrative rows MUST be off by default, optionally enabled, and visibly distinguished from database data; execution time, actual row counts, query plans, and real results MUST NOT be implied.
- **FR-014**: Schema, nullability, column identity, dependencies, and source locations MUST be presented only when supported by available evidence; unknown information MUST be labeled.
- **FR-015**: Invalid, partial, unavailable, and unsupported input MUST produce understandable, actionable states without blocking existing editing and analysis features.
- **FR-016**: Analysis MUST support cancellation and avoid repeated work on unchanged input; large inputs MUST not make the interface unresponsive.
- **FR-016a**: For queries above 50 tables, the visualization MUST support progressive or grouped presentation and drill-down without silently dropping operations or changing lifecycle semantics; 50 tables MUST NOT be a maximum supported size.
- **FR-017**: Deterministic lifecycle generation MUST work without AI. AI explanations MUST be opt-in, separately labeled, and unable to alter deterministic facts.
- **FR-018**: Users MUST be able to export a query-specific Mermaid diagram, JSON model, and Markdown or text summary, and image export where supported.
- **FR-019**: Query history, authentication, user isolation, entitlement, and existing persistence policies MUST be respected; the feature MUST NOT introduce a duplicate history.
- **FR-020**: The interface MUST provide Vietnamese and English, light and dark themes, responsive layouts, visible keyboard focus, and accessible control names and states.
- **FR-021**: Available existing query, editor, visualization, and export integrations MUST remain usable and lifecycle entry points MUST preserve the user's query and dialect.

### Key Entities

- **Lifecycle**: A query-specific, dialect-aware logical model with stages, warnings, and nested relationships.
- **Stage**: One logical operation with a stable identity, order, known source, dependencies, available transformation details, and warnings.
- **Nested lifecycle**: A related query model linked to the stage and parent context that references it.
- **Illustrative snapshot**: Optional deterministic example data, explicitly not a database result.
- **Playback state**: The selected lifecycle, active stage, playback status, and speed.

## Success Criteria

### Measurable Outcomes

- **SC-001**: All accepted fixture queries across the four dialects show only their supported, applicable stages in the expected logical order.
- **SC-002**: In tested supported queries, selecting a stage with a known source range highlights that range, and selecting its source returns to the corresponding stage.
- **SC-003**: Every lifecycle view and exported artifact clearly labels the analysis as a logical simulation; no feature action executes user SQL.
- **SC-004**: Every playback control completes its stated action in automated tests, including transitions at the first and final stages.
- **SC-005**: The primary workflow and error states are operable by keyboard at desktop and mobile widths in Vietnamese and English, in light and dark themes.
- **SC-006**: For the agreed test corpus, repeated analysis produces equivalent stage ordering, dependencies, and illustrative data.
- **SC-007**: Performance tests MUST cover queries with fewer than 50, exactly 50, and 500 tables, and verify that users can cancel work and reach individual supported stages without a hard table-count cutoff. The 500-table fixture is a benchmark, not a maximum supported size.
- **SC-008**: Nested-query tests MUST verify the default 50-level limit, an adjusted limit, and an explicit warning when the limit is reached.
- **SC-009**: The initial lifecycle model for a supported 500-table benchmark MUST be available within 10 seconds on a documented reference environment; the test MUST separately report model generation and rendering times.

## Assumptions

- The feature analyzes logical semantics, not an optimizer's physical execution order.
- Existing application authentication and query history define access and persistence.
- When source metadata or schemas are unavailable, the feature reports uncertainty rather than inferring database facts.
- Existing parser coverage, Oracle grammar limitations, source mapping, and large-query performance require verification during planning.
- Representative hardware and the exact supported benchmark fixtures must be documented before performance validation. Existing performance requirements for other application features remain unchanged.
