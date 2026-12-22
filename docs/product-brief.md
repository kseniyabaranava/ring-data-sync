# Product brief

**Audience.** Oura Ring owners who want a private, spreadsheet-based history they can inspect over time. The demo also gives new users a way to explore the reports before creating an OAuth application.

| Goal | Observable outcome | Requirements |
| --- | --- | --- |
| Keep the available history in one place | Initial import can resume after an interruption, reaches the configured boundary and keeps one row per day. | [RDS-01, RDS-02](requirements-and-verification.md) |
| Keep reports useful as new data arrives | Polling updates recent dates. The owner can distinguish a successful run, a failure and a missing run. | [RDS-03, RDS-05, RDS-10](requirements-and-verification.md) |
| Make trends readable | Reports and current-year calendars use the approved layout and make changes in sleep, activity, recovery and cycle timing visible. | [RDS-04, RDS-06, RDS-07](requirements-and-verification.md) |
| Let people try the workflow safely | Sandbox import and fictional reports can be inspected without personal Oura credentials. | [RDS-09](requirements-and-verification.md) |

## Scope and dependencies

The implementation uses Apps Script with a private Google Sheet. Personal sync requires an Oura account with API access, an owner-managed OAuth application and the owner's public registration pages. The API determines which metrics and dates are available. Cycle dates use the supported manual-input workflow. The separate sample workbook establishes the design reference. v0.1.0 passed clean-install and workbook-upgrade acceptance against the approved report layout. The [acceptance record](test-run.md) lists the evidence and verification limits.

[Mapped activity imports](wiki.md#import-mapped-archive-days) fill missing dates from a supported CSV. [Optional webhooks](webhooks.md) require a separate deployment and live verification. [Getting started](setup.md) · [Open work](https://github.com/kseniyabaranava/ring-data-sync/issues)
