# Validation Guide

These are planned validation scenarios, not claims that the feature has been implemented.

Prerequisites: Node.js and the dependencies already described by `package-lock.json`; an authorized application session for protected routes. The lifecycle must not require a live database or AI service.

1. Run `npm run dev`, open `http://localhost:4028`, and open the lifecycle from an authorized query workflow once it exists.
2. Test supported queries in MySQL, PostgreSQL, SQL Server, and Oracle. Record unsupported cases explicitly; never infer Oracle coverage from dependency presence.
3. Verify timeline, graph, SQL source, and details synchronize in both directions. Check absent ranges and schemas are reported as unavailable.
4. Test playback, cancellation, nested navigation, configurable depth, and query changes while work is running.
5. Verify examples are off by default, every example is labeled, and AI is not called without consent.
6. Check Mermaid, JSON, Markdown, and any supported image export against the complete lifecycle, with a simulation disclaimer.
7. Verify mobile and desktop, both themes, Vietnamese and English, keyboard access, reduced motion, and error/partial/empty states.
8. Run `npm run type-check` and `npm test -- <targeted lifecycle test files>` once those test files exist. Add and run documented performance fixtures below 50, at 50, and at 500 tables; record reference hardware, input sizes, dialect, parser version, warm-up, sampling methodology, parse/model/layout/render timings, and cancellation results. The 500-table model target is 10 seconds.

The current run control starts only for a complete lifecycle analysis with at least one stage. Partial analyses remain inspectable but cannot be played; this includes Oracle analyses while their clause coverage is incomplete. Playback can be paused or resumed, and restarts after completion. Changing SQL or dialect clears playback.
