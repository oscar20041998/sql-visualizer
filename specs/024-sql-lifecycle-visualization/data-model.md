# Lifecycle Data Model

This is a proposed contract; field shapes must be validated against each dialect's parser before implementation.

## Lifecycle

- Stable ID derived from query context, not fabricated execution metadata.
- SQL dialect and `logical-simulation` mode.
- Ordered stages, nested lifecycle references, and warnings.
- Model generation may be timestamped for display, but deterministic semantic output excludes timestamps.
- Status is `complete`, `partial`, or `error`, with diagnostics scoped to a query or stage.

## Stage

- Stable stage ID, sequence, operation kind, and localized display key.
- Source range when reliably established; otherwise unavailable with a warning.
- Dependencies and nested-lifecycle references.
- Known source objects, operation details, and input/output schemas; unknown facts remain explicitly unknown.
- Presentation state such as active/completed belongs to the player, not the canonical model.
- Source ranges use half-open UTF-16 offsets into the original SQL, or are explicitly unavailable. Repeated operations have distinct IDs even when their SQL text is identical.

## Nested lifecycle

- Parent lifecycle and referencing stage.
- Ordered child stages and dependency information.
- Configurable depth limit (default 50); cycles and limit termination produce explicit warnings.

## Player state

- Lifecycle context, selected stage ID, playing/paused/stopped/completed status, and speed.
- Context changes invalidate timers and stale events.
- Play advances to the next existing stage; pause retains the selected stage; stop returns to the initial stage; replay restarts at the initial stage; next and previous clamp at the boundaries; reaching the last stage ends playback. A new stage selection cancels any in-flight playback timer before scheduling the next.

## Illustrative snapshot

- Optional deterministic example rows and an explicit example label.
- Disabled by default and never represented as actual database results.

## Large-query presentation

- Graph group, visible-node set, and viewport are a presentation projection of the canonical model.
- Grouping and progressive rendering preserve discoverability of every supported stage.
- Search and timeline selection must work even when a node is not currently rendered.

## Analysis request lifecycle

- Each query or dialect edit increments a request ID and invalidates the previous result. A cancelled or stale response cannot replace the current one.
- Parsing and model construction have explicit loading, success, partial, error, and cancelled outcomes. Cancelled work must stop consuming compute, including terminating the worker when the parser cannot be interrupted.
- Cache keys include exact query text, dialect, nesting limit, and parser/model versions. Cached SQL is session-scoped, memory-only, and cleared on session change or feature disposal.
