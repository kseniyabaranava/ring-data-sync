# Technology stack and architecture

Ring Data Sync is the Oura-to-Google Sheets component of My Life in Data. The broader system also supplies aggregated data to Wrapped 2026 through a separate private export. These are architecture diagrams, not screenshots of a live automation run. The node style does not imply the project uses n8n.

## Technology stack

| Layer | Technologies | Responsibility |
| --- | --- | --- |
| Integration runtime | JavaScript, Google Apps Script V8 | Fetch, normalize, update and rebuild reports |
| Source interface | Oura API, HTTPS/JSON, OAuth 2.0 | Authorized access to available daily and heart-rate records |
| Storage and reports | Google Sheets | Date-based records; daily, weekly, monthly, quarterly and yearly views; Year tracker |
| Scheduling and coordination | Apps Script triggers, LockService, PropertiesService | Polling, bounded history batches, saved cursor, credentials and overlap prevention |
| Monitoring | Sync Runs, Apps Script executions, optional MailApp | Outcomes, sanitized errors and opt-in failure email |
| Automated verification | Node.js `node:test`, Python `unittest` | JavaScript regressions and the optional webhook receiver |
| Delivery | Git, GitHub issues/PRs, GitHub Actions | Traceable changes, unit tests and publication/privacy scan |
| Wider Wrapped integration | Apps Script exporter, Cloudflare Workers, D1, authenticated HTTP/JSON | Aggregate snapshots, validation, storage and public statistics API |
| Workflow tools | Notion, ChatGPT, Codex | Requirements and project context, discussion, implementation and verification support |

Python belongs to the optional webhook receiver, not to the standard Apps Script polling runtime. Cloudflare and D1 belong to Wrapped's separate backend, not to the Ring Data Sync repository's standard installation.

## Ring Data Sync component workflow

![Ring Data Sync component workflow](assets/ring-data-flow.svg)

The manual menu and time-based triggers invoke Apps Script. It obtains authorization, requests Oura data, normalizes returned records and updates rows by date. Reports use the source appropriate to the installation mode. Sync Runs records the outcome; optional private alerts suppress repeated notifications until recovery. The demo has its own workbook and keeps Sandbox raw rows separate from fictional report values.

## Personal import activity

![Ring Data Sync UML activity view](assets/ring-import-activity.svg)

This simplified view shows the normal path and request failure with retry. Later normalization, write and report errors use the same failure handler. Writes are not a transaction: a later error can occur after some source rows have been written. History saves its cursor only after success, can reduce the date window after pagination errors, and pauses after three non-pagination failures. The source code and acceptance record remain authoritative for detailed behavior.

## Reuse in Wrapped 2026

![My Life in Data to Wrapped integration](assets/wrapped-integration.svg)

The private exporter reads the MAIN daily view, calculates an allowed aggregate snapshot and posts it with coverage and generation time. The Cloudflare Worker authenticates the write, validates the schema and stores the snapshot in D1. The public API returns published aggregates according to publication rules. The calendar reads those values. The wellness exporter has a weekly schedule and a year-end finalization action.

The diagram deliberately does not draw an unverified direct connection from the public Ring workbook to the Wrapped backend. The inspected exporter reads MAIN. No credentials, real measurements, account identifiers or private workbook links are embedded.

## Source and verification

Checked against the repository and the separate private integration on 7 December 2026:

- [Code.gs](../apps-script/Code.gs): `sync_`, `syncRecent`, `importHistoryBatch`, `enablePersonalPolling`, `sendSyncFailureAlert_`.
- [Metrics.gs](../apps-script/Metrics.gs), [manifest](../apps-script/appsscript.json), [setup](setup.md), [requirements](requirements-and-verification.md).
- [CI workflow](../.github/workflows/pull-request-checks.yml): JavaScript and Python suites plus publication scan.
- Private Wrapped exporter functions `syncWrappedWellness` and `sendWrappedLiveStats`, Worker handlers and D1 binding configuration. This description is a sanitized summary; private source files are not included.
- [Release acceptance](test-run.md) is revision-specific. Creating these diagrams did not rerun OAuth, polling, email or backend integration.

The SVG files are editable vector assets. Their labels use English for reuse across the portfolio's language versions.
