# Query History

Every query that finishes analysis on the Query Input page is saved through the authenticated backend history API.

## What Gets Saved

Each successful analysis sends the following data to the backend:

- The SQL text and the selected dialect
- Table count and JOIN count
- The complexity level (LOW / MEDIUM / HIGH / SUPER HIGH)
- The creation timestamp returned by the backend

The backend stores the history and generates any embedding itself. The frontend does not send embeddings or keep a separate local history.

## Opening Query History

Choose **Query History** in the sidebar to open the history page. Results are displayed 50 per page. From there you can:

- **Load** a saved query back into the editor (restores both the SQL and its dialect).
- **Delete** a single entry.
- **Clear all** saved history, with a confirmation step.

## Filtering

Submitting a filter passes it to the backend as the `query` parameter. The backend does not currently implement semantic or exact text search for this parameter, so filtering results may not match the entered text.

_Last Updated: 2026-11-29_
_Version: 3.0_
