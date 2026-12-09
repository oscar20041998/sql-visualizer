# Lifecycle Engine Contract

This is a planned internal contract, not an implemented public API.

## Input and analysis

- Input is the current SQL text, explicit selected dialect, nesting limit (default 50), and an analysis request ID.
- The analyzer accepts one supported SELECT query and recursively processes supported nested query expressions. Invalid or unsupported statements return structured diagnostics; no partial interpretation is presented as complete.
- The analyzer never executes SQL, opens database connections, sends network requests, or calls AI. The editor and other app features remain available on failure.
- An implementation may use a worker. Cancellation must interrupt computation, not merely ignore a result; when the parser cannot cooperate, terminate its worker. Request IDs prevent a stale response from replacing newer SQL or dialect state. Terminate workers and timers on disposal.
- Cache only in memory and scope by exact SQL, dialect, relevant options, parser version, and model version. Do not retain SQL across users or sessions; release it when the feature unmounts or the session changes.

## Result

- Success returns a versioned logical-simulation model, a deterministically ordered list of stages and dependencies, nested models, and diagnostics.
- A partial result identifies exactly which scope or construct could not be modeled and which relationships or source mappings are unknown. Invalid input returns an error and no fabricated stages.
- Stage IDs are unique inside a model and stable for identical inputs and parser/model versions. Output order is deterministic; timestamps, runtime measurements, and browser layout state are not part of semantic equality.
- Source spans refer to the unmodified SQL input and use half-open UTF-16 offsets; convert offsets to Monaco line/column positions through the editor model. A range is exposed only when verified. Source clicks select the smallest containing mapped stage; ties follow a documented deterministic rule. Unknown ranges have no click target.
- Missing schema, output columns, nullability, dependencies, or actual database values remain unknown; wildcards do not imply a known schema. Do not present CTEs as physically materialized or the timeline as an actual execution plan.

## Player and view

- The player addresses a lifecycle ID and stage ID. `play`, `pause`, `stop`, `previous`, `next`, `jump`, `replay`, and `speed` update view state only; no database action occurs.
- Grouping and viewport virtualization are presentation-only: exports, search, timeline navigation, and stage details read the complete canonical model, including off-screen stages.
- Exported Mermaid, JSON, and Markdown include the logical-simulation disclaimer. A PNG or SVG must explicitly state whether it represents the current view or the complete graph.
- AI explanation, if available, is a separate opt-in request with a disclosure that SQL will be sent; AI output cannot mutate the canonical model.
