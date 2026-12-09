# SQL Lifecycle workbench: UI contract

## Design direction

Use the existing workspace shell, theme, user-selected accent, typography, spacing, controls, and localization. The workbench is a technical instrument for developers and DBAs: a logical data-flow canvas is the primary surface, not a physical query plan or a dashboard of simulated metrics.

Existing `design.md` names Geist, but current `src/styles/tokens.css` resolves Inter and JetBrains Mono. Preserve the running application's actual tokens rather than introducing a third type system.

## Desktop layout

```text
 SQL Lifecycle                              Dialect       Export
 Logical SQL processing simulation. Not actual database execution.
 ────────────────────────────────────────────────────────────────
 Query | Details                    Timeline / stage count / warnings
 ┌──────────────┬─────────────────────────────────────────────────┐
 │ SQL panel    │                    Canvas                       │
 │              │   source → join → filter → projection → result │
 │ stage source │        select a node to inspect details         │
 │ highlighted  │                                                 │
 └──────────────┴─────────────────────────────────────────────────┘
 Previous    Play/Pause    Next    Stop    Replay       Speed
```

The drawing describes relative structure, not data. SQL and details are independently closable and reopenable; opening them must not remove access to the selected stage. The primary area gives the graph available space. The timeline remains a keyboard-accessible ordered alternative to the canvas. Selection is identified by text and shape as well as color.

## Small screens

The simulation disclaimer, stage position, timeline, player, and selected stage remain available. SQL, canvas, and details use switchable regions instead of side-by-side narrow panels. Controls wrap without horizontal page overflow and use accessible names and focus states.

## States

| State | Behavior |
|---|---|
| Empty | Explain that a query is needed and link back to the existing editor. |
| Analyzing | Show progress without implying database execution; provide cancellation. |
| Ready | Show the stage timeline, canvas, player, and synchronized SQL and details. |
| Partial | Keep verified stages usable and identify unsupported clauses and unknown source ranges. |
| Error | Explain that the lifecycle could not be generated and provide a route back to editing. |
| Large | Group or progressively render the canvas; provide search and drill-down to every supported stage and preserve logical order. |
| Depth limit | Show where exploration stopped and how to change the configured limit. |

No sample rows are shown by default. When explicitly enabled, clearly label them as illustrative. Unknown schema, counts, nullability, and source ranges are displayed as unavailable rather than fabricated.

## Interaction

- Selecting a timeline item, canvas node, or mapped SQL source selects the same stage in all views.
- A selected node exposes its operation, known source, dependencies, schemas, and warnings without requiring color recognition.
- Player controls support play, pause, stop, replay, previous, next, jump, and speed. Reduced-motion mode retains the state changes without relying on animation.
- Nested query navigation provides the current path and a way to return to the parent.
- Exported artifacts carry the simulation disclaimer. AI explanation is a separate, explicitly enabled action.

## Accessibility and verification

Use semantic controls, visible keyboard focus, localized labels, and status text. Verify desktop and mobile layouts, both themes, Vietnamese and English, reduced motion, keyboard navigation, and empty/loading/partial/error states. A 500-table fixture is a benchmark, not a hard limit; the reference hardware and measured results must be documented.
