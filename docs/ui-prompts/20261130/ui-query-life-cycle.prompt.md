# Feature: SQL Lifecycle Visualization Engine

## Project Context

You are working on the existing QueryPilot AI project, evolved from SQL Visualizer.

The application is an AI-powered SQL Intelligence Platform built with:

- Next.js
- React
- TypeScript
- Tailwind CSS
- Monaco Editor
- React Flow
- Existing SQL parser/analyzer infrastructure
- Existing multi-dialect support:
  - MySQL
  - PostgreSQL
  - Microsoft SQL Server
  - Oracle

This feature must extend the existing application. Do not rewrite the project or introduce a separate application.

---

# 1. Feature Objective

Implement a feature called:

**SQL Lifecycle Visualization**

The feature visually demonstrates how a SQL query is logically processed step-by-step.

The user should be able to understand:

- How SQL clauses interact
- The logical processing order
- How data flows through each processing stage
- How JOINs affect the dataset
- How WHERE filters rows
- How GROUP BY transforms rows into groups
- How HAVING filters groups
- How SELECT projects columns
- How DISTINCT removes duplicates
- How ORDER BY sorts data
- How LIMIT / OFFSET / FETCH restrict the final result

The experience should be interactive and educational.

## Critical Requirement

This feature must NOT execute SQL against a real database.

It is a deterministic logical simulation based on SQL parsing and query structure.

Every visualization must clearly communicate:

**Logical SQL Processing Simulation — Not Actual Database Execution**

Do not imply that displayed row counts, execution times, query plans, or data values are real database results.

---

# 2. User Experience

Add a new feature entry point within the existing QueryPilot AI application.

Possible entry points:

- SQL Editor toolbar
- SQL Analysis page
- Query Detail
- SQL Visualization menu
- Dashboard feature navigation

Follow the existing navigation and design system.

The user flow:

1. User enters or selects a SQL query.
2. User opens SQL Lifecycle Visualization.
3. System parses the query.
4. System generates a logical lifecycle model.
5. User sees a visual pipeline of processing stages.
6. User can play the animation.
7. User can pause.
8. User can move forward/backward stage-by-stage.
9. User can select any stage.
10. Monaco Editor highlights the corresponding SQL source.
11. User can inspect the stage explanation and logical transformation.
12. User can inspect input/output snapshots when available.

---

# 3. SQL Logical Processing Lifecycle

Implement the lifecycle according to SQL logical processing semantics.

The lifecycle should support the following stages:

## Stage 0 — Query Initialization

Display:

- SQL query
- Selected SQL dialect
- Query structure
- Detected query type
- Number of tables
- Number of JOINs
- Number of CTEs
- Number of subqueries

Purpose:

Initialize the lifecycle visualization.

---

## Stage 1 — WITH / CTE

Process Common Table Expressions.

Support:

- Multiple CTEs
- Sequential CTE dependencies
- Nested CTEs
- Recursive CTEs where supported
- CTE dependency visualization

Visualize:

```sql
WITH orders_summary AS (
    SELECT customer_id, SUM(amount) AS total_amount
    FROM orders
    GROUP BY customer_id
)
```

Show:

- CTE name
- CTE source
- Dependencies
- Logical output columns
- Whether the CTE is referenced by subsequent stages

CTEs should be displayed as logical intermediate datasets.

Do not claim that the database physically materializes CTEs.

---

## Stage 2 — FROM

Identify the initial source datasets.

Support:

- Tables
- Views
- Derived tables
- Subqueries
- CTE references
- Multiple sources

Visualize:

```sql
FROM orders o
```

Show:

- Source table
- Alias
- Source columns
- Relationships when available
- Source SQL location

---

## Stage 3 — JOIN

Process JOIN operations.

Support:

- INNER JOIN
- LEFT JOIN
- RIGHT JOIN
- FULL OUTER JOIN
- CROSS JOIN
- Multiple JOINs
- Nested JOIN expressions
- JOIN conditions
- USING
- NATURAL JOIN where supported

Each JOIN must be visualized as an independent logical operation.

Display:

- Left dataset
- Right dataset
- JOIN type
- ON condition
- USING columns
- Resulting logical schema
- Potential duplicate columns
- Nullable columns introduced by outer joins
- Source SQL location

Visual representation:

Dataset A + Dataset B
        ↓
JOIN operation
        ↓
Joined logical dataset

---

## Stage 4 — WHERE

Apply row-level filtering.

Display:

- Filter condition
- Referenced columns
- AND / OR conditions
- Nested conditions
- Comparison operators
- IN
- BETWEEN
- LIKE
- IS NULL
- EXISTS
- Subquery dependencies

Visualize:

Input Dataset
        ↓
WHERE condition
        ↓
Filtered Dataset

Provide an explanation of the condition.

Do not invent actual row counts.

If example rows are displayed, they must be explicitly marked as synthetic examples.

---

## Stage 5 — GROUP BY

Process grouping operations.

Support:

- Single-column grouping
- Multiple-column grouping
- Expressions
- GROUPING SETS
- ROLLUP
- CUBE where supported by dialect

Display:

- Grouping keys
- Aggregate functions
- Logical transformation from rows into groups

Explain:

Before:

```text
Individual records
```

After:

```text
Groups based on selected grouping keys
```

---

## Stage 6 — HAVING

Apply group-level filtering.

Display:

- HAVING conditions
- Aggregate functions used
- Difference between WHERE and HAVING

Provide educational explanation:

WHERE filters rows before grouping.

HAVING filters groups after grouping.

Visualize:

Grouped Dataset
        ↓
HAVING Condition
        ↓
Filtered Groups

---

## Stage 7 — SELECT

Process projection.

Support:

- Explicit columns
- Aliases
- Expressions
- Arithmetic expressions
- CASE
- Scalar functions
- Aggregate functions
- Window functions
- Wildcards

Display:

- Selected columns
- Column aliases
- Expression dependencies
- Output schema
- Columns removed from the logical dataset

Highlight SELECT expressions in Monaco.

---

## Stage 8 — DISTINCT

If DISTINCT exists:

Display duplicate-removal operation.

Explain:

DISTINCT removes duplicate rows from the projected result.

If DISTINCT does not exist:

Skip the stage or display it as inactive.

---

## Stage 9 — ORDER BY

Process sorting.

Support:

- Multiple sort columns
- ASC
- DESC
- NULLS FIRST
- NULLS LAST
- Expressions
- Column aliases
- Ordinal ordering where supported

Display:

- Sort keys
- Sorting priority
- Direction
- NULL ordering

Visualize:

Dataset
        ↓
Sort
        ↓
Ordered Dataset

---

## Stage 10 — OFFSET / LIMIT / FETCH

Support dialect-specific pagination:

MySQL:

```sql
LIMIT 10 OFFSET 20
```

PostgreSQL:

```sql
LIMIT 10 OFFSET 20
```

SQL Server:

```sql
OFFSET 20 ROWS
FETCH NEXT 10 ROWS ONLY
```

Oracle:

```sql
FETCH FIRST 10 ROWS ONLY
```

Display:

- Offset
- Limit
- Fetch count
- Pagination explanation

---

## Stage 11 — Final Logical Result

Display the final logical output structure.

Include:

- Output columns
- Column aliases
- Data types when known
- Expression definitions
- Query structure summary
- Final lifecycle overview

Do not generate fake execution statistics.

---

# 4. Nested Query Lifecycle

The engine must support nested SQL queries.

Example:

```sql
SELECT *
FROM (
    SELECT customer_id, SUM(amount) AS total
    FROM orders
    GROUP BY customer_id
) t
WHERE t.total > 1000;
```

Each nested query must have its own lifecycle.

Requirements:

- Detect nested SELECT statements.
- Build separate lifecycle models.
- Establish parent-child relationships.
- Allow users to enter a nested query lifecycle.
- Allow users to return to the parent lifecycle.
- Display nested query dependencies.
- Avoid infinite recursion.
- Support maximum nesting depth configuration.

Visualization:

Parent Query
    ↓
Derived Table
    ↓
Nested Query Lifecycle
    ↓
Parent WHERE
    ↓
Parent SELECT

---

# 5. AST-Driven Architecture

Do not implement the feature using regex-based SQL clause extraction.

Reuse the existing parser and AST infrastructure.

Create an architecture similar to:

SQLLifecycleParser
    ↓
SQLLifecycleBuilder
    ↓
SQLLifecycleModel
    ↓
LifecycleEventGenerator
    ↓
LifecycleVisualization
    ↓
LifecyclePlayer

Suggested components:

## SQLLifecycleParser

Responsibilities:

- Parse SQL
- Identify query structure
- Detect lifecycle stages
- Extract source locations
- Detect nested queries
- Detect CTEs
- Detect dependencies

## SQLLifecycleBuilder

Responsibilities:

- Build deterministic lifecycle model
- Establish stage dependencies
- Generate logical transformation descriptions
- Generate schema snapshots
- Generate synthetic visualization metadata when needed

## LifecycleEventGenerator

Responsibilities:

- Convert lifecycle stages into animation events
- Generate deterministic transitions
- Generate highlighting information
- Generate dataset transformation animations

## LifecyclePlayer

Responsibilities:

- Play
- Pause
- Resume
- Stop
- Previous stage
- Next stage
- Jump to stage
- Change speed
- Replay

---

# 6. Lifecycle Data Model

Design strongly typed TypeScript models.

Example:

```typescript
export type SQLLifecycleStageType =
  | "INITIALIZATION"
  | "CTE"
  | "FROM"
  | "JOIN"
  | "WHERE"
  | "GROUP_BY"
  | "HAVING"
  | "SELECT"
  | "DISTINCT"
  | "ORDER_BY"
  | "PAGINATION"
  | "FINAL_RESULT";

export type SQLLifecycleSimulationType =
  | "LOGICAL_SIMULATION"
  | "ACTUAL_EXECUTION";

export interface SQLLifecycleStage {
  id: string;
  type: SQLLifecycleStageType;
  sequence: number;
  title: string;
  description: string;
  explanation: string;

  sqlSourceRange?: {
    startLine: number;
    endLine: number;
    startColumn?: number;
    endColumn?: number;
  };

  inputSchema?: SQLColumn[];
  outputSchema?: SQLColumn[];

  operation?: SQLLifecycleOperation;

  dependencies?: string[];

  metadata?: Record<string, unknown>;
}

export interface SQLLifecycleModel {
  id: string;
  queryId?: string;
  dialect: SQLDialect;
  simulationType: SQLLifecycleSimulationType;

  stages: SQLLifecycleStage[];

  nestedQueries?: SQLLifecycleModel[];

  warnings?: SQLLifecycleWarning[];

  generatedAt: string;
}
```

Adapt these models to existing project architecture.

Do not blindly create duplicate models if equivalent types already exist.

---

# 7. Visualization Design

Create a modern interactive visualization.

The UI should include:

## A. Lifecycle Timeline

Horizontal or vertical timeline.

Each stage:

- Stage number
- Icon
- Name
- Active state
- Completed state
- Skipped state
- Warning state

Example:

CTE → FROM → JOIN → WHERE → GROUP BY → HAVING → SELECT → DISTINCT → ORDER BY → LIMIT

The timeline must dynamically reflect the SQL query.

Stages absent from the SQL should not be treated as executed operations.

---

## B. Data Flow Canvas

Use existing React Flow infrastructure where appropriate.

Visual nodes:

- Table
- CTE
- Subquery
- JOIN
- Filter
- Group
- Aggregate
- Projection
- Sort
- Pagination
- Final Result

Edges should represent logical data flow.

Requirements:

- Automatically arrange nodes.
- Support zoom.
- Support pan.
- Support node selection.
- Highlight active lifecycle stage.
- Highlight active data flow.
- Avoid overlapping nodes.
- Support nested query visualizations.

---

## C. Animation Player

Controls:

- Play
- Pause
- Stop
- Previous
- Next
- Replay
- Speed selector

Suggested speeds:

- 0.5x
- 1x
- 1.5x
- 2x
- 4x

Display:

```text
Stage 4 of 9

WHERE

Filtering rows based on:
o.status = 'ACTIVE'
```

---

## D. SQL Editor Integration

Use Monaco Editor.

When a lifecycle stage becomes active:

- Highlight the corresponding SQL clause.
- Scroll to the relevant SQL section.
- Display inline explanation.
- Highlight related tables or columns when possible.

When a user clicks SQL text:

- Identify the corresponding lifecycle stage.
- Navigate to that stage.
- Update the visualization.

Two-way synchronization is required.

---

## E. Stage Detail Panel

Display:

- Stage name
- Logical processing description
- SQL source
- Input schema
- Output schema
- Operation details
- Dependencies
- Related columns
- Related tables
- Educational explanation
- Warnings

---

# 8. Synthetic Dataset Visualization

The visualization may optionally show synthetic example rows to help users understand transformations.

Example:

```text
Input:

| customer_id | amount |
|-------------|-------:|
| 1           | 100    |
| 1           | 200    |
| 2           | 300    |
```

GROUP BY:

```text
customer_id
```

Synthetic output:

```text
| customer_id | total_amount |
|-------------|-------------:|
| 1           | 300          |
| 2           | 300          |
```

Requirements:

- Synthetic data must be deterministic.
- Clearly label it as illustrative.
- Never represent it as actual database data.
- Never claim the query was executed.
- Never generate real execution metrics.
- Use schema-aware synthetic values where possible.
- Support a toggle to disable synthetic rows.

---

# 9. Dialect Awareness

The engine must understand dialect-specific syntax.

Implement dialect abstraction:

```typescript
interface SQLLifecycleDialectAdapter {
  dialect: SQLDialect;

  getPaginationStage(): SQLLifecycleStage | null;

  normalizeQueryStructure(
    parsedQuery: ParsedQuery
  ): NormalizedSQLLifecycleQuery;

  getSupportedFeatures(): SQLLifecycleFeature[];
}
```

Support:

- MySQL
- PostgreSQL
- SQL Server
- Oracle

Unsupported syntax must produce warnings instead of crashing.

---

# 10. Error Handling

Handle:

- Invalid SQL
- Unsupported syntax
- Partial SQL
- Parser failures
- Missing lifecycle stage metadata
- Deeply nested queries
- Recursive CTEs
- Unsupported dialect features

The UI should gracefully degrade.

If parsing fails:

Display:

```text
Unable to generate SQL Lifecycle.

Reason:
The query contains unsupported or invalid syntax.

You can still use SQL Editor and other available analysis features.
```

Never crash the application.

---

# 11. Performance Requirements

The lifecycle engine should:

- Be deterministic.
- Avoid unnecessary AI calls.
- Prefer AST-based analysis.
- Support large SQL queries.
- Avoid blocking the UI.
- Use memoization when appropriate.
- Avoid repeatedly parsing unchanged SQL.
- Support cancellation for long-running analysis.
- Prevent animation events from being generated repeatedly.
- Clean up animation timers and event listeners.

The core lifecycle generation must work without AI.

AI may optionally generate enhanced explanations, but AI-generated explanations must be separated from deterministic lifecycle facts.

---

# 12. AI Integration

AI is optional.

The deterministic engine should generate:

- Stage
- Processing order
- SQL source mapping
- Query dependencies
- Schema transformations
- Structural metadata

AI may generate:

- Natural-language explanation
- Educational examples
- Beginner-friendly explanation
- Performance considerations
- Best practices

AI must never override the deterministic SQL structure.

Display AI-generated content separately.

---

# 13. Integration Requirements

Integrate with existing QueryPilot AI capabilities:

- SQL Editor
- Query Analysis
- CTE Analysis
- Relationship Graph
- Metrics
- SQL Explain
- Database AI Assistant
- Query History

Users should be able to:

- Start lifecycle visualization from an existing query.
- Save lifecycle analysis.
- Reopen previous analysis.
- Export lifecycle visualization.
- Copy lifecycle summary.
- Export Mermaid diagram.
- Share query analysis if supported by existing architecture.

Avoid duplicating existing query storage and history systems.

---

# 14. Export

Support:

## Mermaid

Generate logical lifecycle diagram.

Example:

```mermaid
flowchart TD
    A[CTE] --> B[FROM]
    B --> C[JOIN]
    C --> D[WHERE]
    D --> E[GROUP BY]
    E --> F[HAVING]
    F --> G[SELECT]
    G --> H[DISTINCT]
    H --> I[ORDER BY]
    I --> J[LIMIT]
    J --> K[Final Result]
```

The Mermaid diagram must dynamically reflect the query.

## Other Export Options

- PNG/SVG visualization where existing infrastructure allows
- JSON lifecycle model
- SQL lifecycle summary
- Markdown explanation

---

# 15. Security and Data Privacy

- Do not execute user SQL.
- Do not connect to databases.
- Do not send SQL to AI unless the user explicitly enables AI explanation.
- Respect existing authentication.
- Respect current subscription and entitlement architecture.
- Do not leak SQL between users.
- Do not persist query content without respecting existing user data policies.

---

# 16. Spec-Kit SDD Workflow

Before implementation, execute the Spec-Kit workflow.

## Step 1 — Specify

Create a complete feature specification.

Define:

- Problem
- Goals
- Non-goals
- User stories
- UX requirements
- Functional requirements
- Non-functional requirements
- Acceptance criteria
- Edge cases
- Supported SQL dialects
- Performance requirements
- Security requirements

## Step 2 — Clarify

Identify ambiguities.

Do not invent requirements silently.

Document:

- SQL logical processing semantics
- Unsupported syntax
- Nested-query behavior
- Recursive CTE behavior
- Synthetic data behavior
- AI integration boundaries
- Export behavior

## Step 3 — Plan

Create:

- Technical architecture
- Component architecture
- Data models
- Parser integration
- Lifecycle generation architecture
- UI architecture
- Animation architecture
- State management plan
- Testing strategy

## Step 4 — Analyze

Analyze the existing codebase.

Identify:

- Existing parser
- Existing AST
- Existing SQL dialect adapters
- Existing Monaco integration
- Existing React Flow integration
- Existing query analysis models
- Existing state management
- Existing animation libraries
- Existing export utilities

Reuse existing infrastructure.

Do not create duplicate parser or visualization systems.

## Step 5 — Tasks

Break implementation into small tasks.

Each task must include:

- Objective
- Files/components affected
- Dependencies
- Acceptance criteria
- Unit tests
- Integration tests

---

# 17. TDD Requirements

Implement using strict TDD.

For every component:

RED:
Write tests first.

GREEN:
Implement the minimum code required.

REFACTOR:
Improve architecture without breaking tests.

Tests must cover:

## Parser Tests

- Simple SELECT
- CTE
- Multiple CTEs
- JOIN
- WHERE
- GROUP BY
- HAVING
- DISTINCT
- ORDER BY
- LIMIT
- OFFSET
- FETCH
- Nested subqueries
- Derived tables
- Window functions
- Recursive CTEs
- Invalid SQL
- Dialect-specific syntax

## Lifecycle Builder Tests

Verify:

- Correct logical stage order
- Stage omission when clauses are absent
- Source range mapping
- Dependency mapping
- Nested lifecycle generation
- Deterministic output
- Schema transformation
- Warnings for unsupported syntax

## Player Tests

- Play
- Pause
- Resume
- Stop
- Next
- Previous
- Jump
- Replay
- Speed change
- End-of-lifecycle behavior

## UI Tests

- Timeline rendering
- Active stage
- Stage selection
- SQL highlighting
- Nested lifecycle navigation
- Warning display
- Invalid query handling
- Responsive layout

## Integration Tests

- SQL Editor → Lifecycle
- Query Analysis → Lifecycle
- Lifecycle → Query History
- Lifecycle → Export
- Lifecycle → SQL Editor synchronization

---

# 18. Implementation Phases

## Phase 1 — Core Engine

Implement:

- Lifecycle models
- AST-driven parser integration
- Lifecycle builder
- Stage generation
- SQL source mapping
- Nested query support

No animation yet.

## Phase 2 — Visualization

Implement:

- Timeline
- Data-flow graph
- Stage detail panel
- SQL highlighting
- Schema visualization

## Phase 3 — Animation

Implement:

- Player
- Play/Pause
- Step controls
- Speed
- Transitions
- Active data-flow animation

## Phase 4 — Education

Implement:

- Logical explanations
- Synthetic examples
- WHERE vs HAVING explanations
- JOIN explanations
- Aggregate transformations

## Phase 5 — Integration

Integrate with:

- SQL Editor
- Query Analysis
- Query History
- CTE Analysis
- Relationship Graph

## Phase 6 — Export

Implement:

- Mermaid
- JSON
- Markdown
- Image export where supported

## Phase 7 — Polish

Implement:

- Responsive design
- Accessibility
- Performance optimization
- Error handling
- Localization
- Dark mode
- Vietnamese and English

---

# 19. Definition of Done

The feature is complete when:

1. SQL can be parsed using existing parser infrastructure.
2. Lifecycle stages are generated deterministically.
3. Logical processing order is correct.
4. Four supported SQL dialects are handled.
5. Nested queries are supported.
6. SQL source ranges are mapped to lifecycle stages.
7. Timeline visualization works.
8. Data-flow visualization works.
9. Animation controls work.
10. Monaco synchronization works.
11. Synthetic data is clearly labeled.
12. No real database execution occurs.
13. Invalid SQL is handled gracefully.
14. AI explanations are optional.
15. Unit tests pass.
16. Integration tests pass.
17. Existing functionality is not broken.
18. Vietnamese and English localization are supported.
19. Feature works on desktop and mobile responsive layouts.
20. Feature documentation is updated.

---

# 20. Agent Execution Instructions

Do not immediately start implementing the entire feature.

First inspect the repository.

Provide an initial report containing:

1. Existing architecture relevant to this feature.
2. Existing SQL parser and AST capabilities.
3. Existing visualization infrastructure.
4. Existing animation libraries.
5. Components that can be reused.
6. Missing infrastructure.
7. Risks and technical constraints.
8. Proposed implementation architecture.
9. Proposed Spec-Kit specification.
10. Task breakdown and implementation order.

Then proceed through the Spec-Kit workflow.

Do not skip specification, clarification, planning, analysis, or testing.

Implement incrementally.

Do not rewrite existing functionality.

Do not introduce unnecessary dependencies.

Do not use regex as the primary SQL parser.

Do not simulate actual database execution.

The final result must be a production-quality feature integrated into QueryPilot AI, not an isolated demo.
