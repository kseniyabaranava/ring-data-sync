# Ring Data Sync — from personal history to a reusable integration

I wanted to keep years of Oura history in a place where I could inspect the records, compare periods and keep using the data as devices and apps changed. Google Sheets was already part of my workflow: I could see the source rows, adjust the summaries and review long periods without building another interface first.

Ring Data Sync is the public Oura component of **My Life in Data**, within my **Me, Myself & I** portfolio. In the broader personal system, I exported 4.5 years of history, structure and store data across different periods, and supply it to a backend for further use. That describes my personal system; this repository covers the Oura-to-Sheets integration. The fictional demo and the evidence for each release have their own scope.

[Release v0.1.0](https://github.com/kseniyabaranava/ring-data-sync/releases/tag/v0.1.0) · [Run the demo](setup.md#try-the-demo-in-a-separate-spreadsheet) · [Acceptance record](test-run.md)

## Stack and architecture

**Integration:** JavaScript / Apps Script V8, Oura API, HTTPS/JSON, OAuth 2.0 and Google Sheets. **Operations:** Apps Script triggers, saved cursors, LockService and optional MailApp. **Verification:** Node.js tests, Python receiver tests and GitHub Actions. The wider Wrapped integration uses a separate Apps Script exporter, Cloudflare Workers and D1.

![Ring Data Sync component workflow](assets/ring-data-flow.svg)

[Import activity diagram](assets/ring-import-activity.svg) · [Full technology stack and diagram notes](architecture.md)

### Reuse in Wrapped 2026

The private MAIN integration calculates aggregate snapshots and sends them to a Cloudflare Worker. D1 stores the snapshots and the public API supplies published metrics to the advent calendar. This is a separate integration in My Life in Data.

![My Life in Data to Wrapped integration](assets/wrapped-integration.svg)

## My contribution and development process

I defined the problem, scope, data and reporting requirements, priorities and acceptance criteria. With Codex, I developed the Apps Script integration and reports, worked through defects and regression checks, and checked the user-visible result. ChatGPT helped me discuss alternatives and clarify requirements; Codex supported implementation and automated verification.

I used Notion for project context and GitHub issues and pull requests to connect requirements, defects, changes and evidence. I checked both a new installation and an existing workbook upgrade: an upgrade also has to preserve the owner's history, manual inputs and layout adjustments.

## What the integration does

The flow is **Oura API → raw records → normalized daily data → five report periods and Year tracker**.

- Import available history in resumable windows of up to 31 days.
- Refresh recent dates so late readings can update existing records.
- Reimport a selected older range without replacing the rest of the history.
- Compare days, weeks, months, quarters and years.
- Show the active source and run outcome in Sync Runs, with scheduled polling and private failure notifications.
- Display current-year calendars for sleep, activity, stress versus recovery, and cycles. Owners can enter confirmed cycle starts manually.

The personal installation uses the owner's OAuth application and private spreadsheet. In the demo, raw Oura Sandbox responses and the fictional reporting dataset remain separate.

## Decisions that shaped the requirements

**Preserve history during updates.** A repeat import must keep one row per date. A late correction must update the intended date without erasing surrounding history. Missing readings and recorded zeros have different meanings in averages. These became explicit, testable rules rather than assumptions about what a successful import means.

**Separate long-running work from regular refreshes.** In the earlier personal system, one daily function combined loading and recalculation across several sources; two runs hit the roughly six-minute execution limit. We split processing into stages and limited routine recalculation. That experience informed the public component's resumable history import and smaller recent-date updates. The earlier incident belongs to the personal system, rather than a new defect claimed for this release.

**Verify the report's source.** The demo originally selected raw data as soon as the raw tab contained rows. Its reports then showed the short Sandbox range instead of the intended fictional history. I clarified the expected behavior: source selection must follow the installation mode. With Codex, I changed the selection logic and added regression coverage. Two live demo runs retained **1,826 unique fictional dates** in the reports while keeping Sandbox rows separate. [Bug #51](https://github.com/kseniyabaranava/ring-data-sync/issues/51) · [Fix #54](https://github.com/kseniyabaranava/ring-data-sync/pull/54) · [Retest #52](https://github.com/kseniyabaranava/ring-data-sync/issues/52)

## What I verified before release

The v0.1.0 acceptance covered a blank spreadsheet and new Oura application, consent, the first personal import, samples from the reports, polling with the workbook closed, and failure-email delivery and recovery. The source comparison covered five dates and six metrics per date. Two workbook refreshes preserved rows, manual cycle starts and owner-adjusted dimensions. The cycle tracker passed its visual retest after generation.

[Acceptance decision #33](https://github.com/kseniyabaranava/ring-data-sync/issues/33) · [Upgrade #53](https://github.com/kseniyabaranava/ring-data-sync/issues/53) · [Tracker observation #59](https://github.com/kseniyabaranava/ring-data-sync/issues/59)

The version tag passed CI. A full historical traversal was outside this release retest; earlier history-import evidence is recorded separately. Optional live webhooks require their own acceptance. The 4.5-year personal history, 1,826 fictional demo dates and sampled release checks describe different things.

## How I use the result

I return to the shared history to compare periods and relate changes to my notes. Some records are useful months later, rather than something I inspect every day. Keeping the collection and update process organized leaves more attention for reviewing the data.

The public result is an installable component with instructions, a fictional demo, requirements and release evidence. I have not measured time or monetary savings, and do not present either as a proven outcome.

## Preview the output

These are three rows from the fictional demo fixture. The workbook contains additional metrics and period summaries.

| Date | Steps | Activity score | Sleep (h) | Sleep score | Readiness |
| --- | ---: | ---: | ---: | ---: | ---: |
| 2026-12-31 | 9,685 | 84 | 7.5 | 79 | 85 |
| 2026-12-30 | 8,951 | 83 | 7.4 | 83 | 84 |
| 2026-12-29 | 7,488 | 78 | 7.3 | 77 | 82 |

[Setup guide](setup.md) · [Product brief](product-brief.md) · [Requirements and verification](requirements-and-verification.md) · [Acceptance record](test-run.md)
