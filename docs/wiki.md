# Ring Data Sync wiki

Ring Data Sync brings daily sleep, activity, and readiness metrics into a Google Sheet you control. The history stays useful as devices and apps change.

## Use Ring Data Sync

- [Getting started](setup.md) covers the demo, personal setup, permissions and first sync.
- [Project website](https://kseniyabaranava.github.io/ring-data-sync/) links to the project's privacy policy and terms.

## Explore the project

- [Portfolio case](portfolio-case.md) covers the problem, decisions and a real regression.
- [Product brief](product-brief.md) defines the audience, outcomes and scope.
- [Requirements and backlog](requirements-and-verification.md) links behavior, work items and tests.
- [Acceptance record](test-run.md) and [release checklist](release-checklist.md) cover evidence and verification.

## From setup to reports

Follow the [owner setup guide](setup.md) for the manual steps and the Google and Oura permission prompts. After a successful first import, choose **Import all available history** to scan backward to 1 November 2015, save progress and continue through gaps. Check **Sync Runs** for each processed range.

| View | What it shows |
| --- | --- |
| **Sync Runs** | Run history, active source and report checks |
| **Raw Data from Oura** | Imported daily metrics, with one row per date; Sandbox responses in demo mode |
| **Example data** | Fictional daily metrics and cycle dates for 2022–2026 |
| **Day, Week, Month, Quarter and Year views** | Period reports built from the active source |
| **Year tracker** | Current-year calendars for sleep, activity, stress versus recovery, and cycles. |

The first personal batch with Oura rows replaces the fictional example in the reports. The background refresh reads the latest imported rows as history arrives and checks report keys and schemas.

## Report and metric details

Daily summaries use one row per date. Sleep duration, deep sleep, bedtime, wake time, HRV and minimum and average sleep pulse come from the longest main sleep session. Daytime minimum, mean and maximum use waking samples, including workouts, grouped in the spreadsheet time zone. Weeks start on Monday. Missing values are excluded from averages; recorded zeros are included.

Year tracker uses the active daily report. Cycle inputs accept confirmed starts. The daily count starts at 1. Quarter and year averages include completed cycles with duplicates removed.

### Confirmed cycle starts

In personal mode, enter the first day of each cycle as a date in **Cycle inputs**, starting at A2. Leave uncertain dates blank. Correct a date by replacing it. The daily count restarts at one and each distinct start changes the calendar color once. Refresh the reports after a correction. With no dates, the calendar legend explains where to enter them. The demo reads its own dates.

The [Oura API](https://cloud.ouraring.com/v2/docs) describes tags that can span multiple days or repeat. A repeated label or the beginning of a range alone does not establish a confirmed start. The importer ignores these tags. No automatic cycle mapping is enabled.

## Private sync alerts

Configure `SYNC_ALERT_EMAIL` in Script Properties and approve the Google send-mail permission. Repeated failures in the same process are suppressed until a successful run. The [v0.1.0 acceptance run](test-run.md) verified delivery, duplicate suppression and recovery. [Setup details](setup.md#optional-private-failure-email)

## Personal updates in Apps Script

Choose **Enable 30-minute personal sync** after your first successful personal import. This checks Oura every half hour, including daytime heart rate. The spreadsheet can remain closed. Late readings within the last four days update the existing rows. Use **Import a date range** for older corrections.

## Optional personal webhook updates

[Installation and delivery checks](webhooks.md). Live Oura delivery is pending verification.

When the owner opens the spreadsheet during the day or after midnight, it should already contain the latest data Oura has made available. A verified webhook for sleep, daily sleep, activity, readiness or stress should queue a refresh of the affected local date. Apply corrections to that date even after midnight. Repeated notifications must leave one row per date.

Fetch daytime heart rate separately because Oura does not list a heart-rate webhook. Keep a scheduled reconciliation to pick up missed changes and new heart-rate samples. Show the last successful refresh time and the date the readings cover in Sync Runs. A new day stays empty until readings arrive. Sandbox refreshes remain scheduled.

## Daily Sandbox refresh

In your demo copy, run **Wellness Sync → Run demo**, then **Enable daily demo sync**. Apps Script schedules one Sandbox refresh per day between 10 and 11 a.m. in the spreadsheet time zone. A second daily trigger runs between noon and 1 p.m. If the recent four-day window has already been imported and the spreadsheet writes have finished, it exits. Otherwise it retries the import once. Enabling the schedule again from the same account fills any missing trigger. Check **Sync Runs** for each result. Choose **Stop daily demo sync** to remove your demo schedule.

## What has been verified

See the [v0.1.0 acceptance record](test-run.md) for test results, environments and verification limits. The [release decision](https://github.com/kseniyabaranava/ring-data-sync/issues/33) links to the clean install, upgrade, and CI evidence.

## How Oura’s rules shaped the project

- **Use documented interfaces.** The script calls the official Oura API and Sandbox. The API history import scans available records. The offline archive converter accepts a limited activity CSV layout. The project does not scrape account pages or reverse-engineer private endpoints.[^oura-access]
- **Ask for the access the dashboard needs.** Personal sync uses Oura’s consent screen and requests the `daily`, `stress` and `heartrate` scopes. The spreadsheet stores selected metrics for the dashboard. The privacy policy explains where they go and how to disconnect and remove them.[^oura-consent]
- **Keep personal records in the owner's installation.** The script writes to your Google Sheet and does not send records to the maintainer. The project does not sell them or use them for advertising. Public demos, tests, and screenshots use synthetic data.[^oura-use]
- **Keep live API data out of AI workflows.** Apps Script calculates summaries and Google Sheets displays the reports and calendars. Any Codex-assisted setup or troubleshooting uses code, configuration instructions, and synthetic samples. Real API responses and live spreadsheet rows stay out of prompts and model inputs.[^oura-ai]
- **Identify the source clearly.** Ring Data Sync is the OAuth application name. The documentation identifies Oura Ring as a data source and the project as independent.[^oura-brand]

[^oura-access]: [Oura API and MCP Agreement, §§ 4(a)(xi) and 8(c)](https://cloud.ouraring.com/legal/api-agreement). See also the [official export guide](https://support.ouraring.com/hc/en-us/articles/360025441594-Export-Share-Your-Oura-Data).
[^oura-consent]: [Oura API and MCP Agreement, § 5(a)–(g)](https://cloud.ouraring.com/legal/api-agreement) covers consent, disclosure, revocation, and deletion.
[^oura-use]: [Oura API and MCP Agreement, §§ 4(a)(vi)–(viii) and 5(j)–(k)](https://cloud.ouraring.com/legal/api-agreement) covers downstream use, disclosure, and privacy settings.
[^oura-ai]: [Oura API and MCP Agreement, §§ 4(d) and 6(g)](https://cloud.ouraring.com/legal/api-agreement) covers API data as model input and the prohibition on AI training with user data.
[^oura-brand]: [Oura API and MCP Agreement, §§ 4(f) and 6(e)](https://cloud.ouraring.com/legal/api-agreement) covers endorsement and branding.

## Project history

- **July 2026** · A private daily Oura export existed by July 2. A Google Sheets migration workbook was prepared later that month.
- **November 2026** · Production timeouts led to smaller refresh windows, manual backfill and a sync log. A manual recovery run completed after a transient Google error.
- **December 2026** · This standalone template was started with an official Sandbox demo and a separate personal OAuth path.

[Back to the README](../README.md)

## Import mapped archive days

Use a private personal workbook after the first successful sync. Keep a backup. From a [Membership Hub download](https://support.ouraring.com/hc/en-us/articles/360025441594-Export-Share-Your-Oura-Data), select daily summaries by local calendar day. Extract the archive locally. The converter supports a [reported activity layout](https://peakappsstudio.com/oura-export-viewer/export-oura-data/) with semicolon separators and unique day, steps and score columns. It maps score to activity_score and ignores unrelated fields. Sleep and readiness remain blank unless mapped manually. Other layouts need manual mapping.

With Python 3.10 or later, run `python3 scripts/map_archive.py /path/to/dailyactivity.csv /path/to/private/days.tsv` from the repository. Use a new local destination outside Git and cloud sync. Review the counts and keep both files private. The converter rejects malformed rows before staging. The sheet counts only rows pasted into it. If the file structure is invalid, no output is created. If a date or unit is unclear, stop before pasting.

Create an **Archive import** tab, format column A as plain text and paste the TSV including its header as values only. Keep dates and steps as plain values. Use these five headings in this order.

| day | steps | activity_score | sleep_score | readiness_score |
| --- | ---: | ---: | ---: | ---: |
| 2024-02-29 | 0 |  | 78 | 70 |

Use YYYY-MM-DD, a nonnegative whole step count and whole daily scores from 0 to 100. Leave unknown fields blank. Supply at least one measurement. Never paste identifiers, notes or tokens.

Select **Wellness Sync → Import mapped archive days**. The notice counts imported, skipped and rejected rows. Existing days win, then the first valid archive row per date. Later API readings can update those dates. Wait for the queued rebuild, compare the raw dates and reports, then remove the staging tab. If interrupted, repeat the same import. To undo, restore the private backup and refresh reports.
