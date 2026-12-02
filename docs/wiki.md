# Ring Data Sync wiki

Ring Data Sync brings daily sleep, activity, and readiness metrics into a Google Sheet you control. The history stays useful as devices and apps change.

[Run the demo](../README.md#try-it-in-google-sheets) · [Personal setup](../README.md#personal-sync) · [Project website](https://kseniyabaranava.github.io/ring-data-sync/)

## From Oura to the dashboard

```mermaid
flowchart LR
    A["Oura Sandbox or personal Oura API"] --> B["Google Apps Script"]
    B --> C["Daily · one row per date"]
    C --> D["Dashboard and period summaries"]
    B --> E["Sync Runs"]
```

| View | What it shows |
| --- | --- |
| **Dashboard** | Recent trends for sleep, steps, and readiness |
| **Daily** | One row per date with sleep, activity, and readiness metrics |
| **Weekly · Monthly · Quarterly · Yearly** | Averages and coverage for each period, with one row per year in `Yearly` |
| **Sync Runs** | The date range and result of each import |

## Sync alerts (planned)

The current template records import results in **Sync Runs**. The following controls and emails describe the planned feature.

### Set up alerts in a personal copy

1. On **Dashboard**, find **Sync alerts** next to the last successful sync time. Enter one recipient in **Alert email** and select **Email alerts**.
2. Choose **Wellness Sync → Send test email**. On the first use, approve the Apps Script permission to send email. Confirm delivery in the recipient's inbox.
3. Enable daily sync to receive missed-run alerts. Clear **Email alerts** at any time to stop mail while keeping the on-sheet status and log.

The Sandbox demo shows the controls with an empty recipient and email disabled.

### What the owner sees

| Event | Dashboard | Email |
| --- | --- | --- |
| Test requested | Keep the current sync status | One test message confirming the delivery path |
| Import fails or a scheduled run misses its grace period | Show what failed, the last successful sync and a link to Sync Runs | One attention message per incident, with a short error code and a concrete next step |
| Further failures during the same incident | Update the status and log | Suppress duplicate notifications |
| A later run writes the expected rows and verifies them by reading them back | Show OK and the new successful sync time | One recovery message if an attention email was sent |
| A successful request returns no reading for one metric | Keep the successful run status | No incident notification |

A separate scheduled check compares the expected daily run with the last verified success. This covers failures before the import handler starts. Display times in the spreadsheet time zone. Keep account identifiers, tokens, raw responses and health readings out of messages. If sending fails, keep the sync result and record a separate delivery error.

### Personal updates in Apps Script

Choose **Enable 30-minute personal sync** after your first successful personal import. This checks Oura every half hour, including daytime heart rate. The spreadsheet can remain closed. Late readings within the last four days update the existing rows. Use **Import a date range** for older corrections.

### Optional personal webhook updates

[Installation and delivery checks](webhooks.md). Live Oura delivery is pending verification.

When the owner opens the spreadsheet during the day or after midnight, it should already contain the latest data Oura has made available. A verified webhook for sleep, daily sleep, activity, readiness or stress should queue a refresh of the affected local date. Apply corrections to that date even after midnight. Repeated notifications must leave one row per date.

Fetch daytime heart rate separately because Oura does not list a heart-rate webhook. Keep a scheduled reconciliation to pick up missed changes and new heart-rate samples. Show the last successful refresh time and the date the readings cover on the Dashboard. A new day stays empty until readings arrive. Sandbox refreshes remain scheduled.

### Daily Sandbox refresh

In your demo copy, run **Wellness Sync → Run demo**, then **Enable daily demo sync**. Apps Script schedules one Sandbox refresh per day between 10 and 11 a.m. in the spreadsheet time zone. A second daily trigger runs between noon and 1 p.m. If the recent four-day window has already been imported and the spreadsheet writes have finished, it exits. Otherwise it retries the import once. Enabling the schedule again from the same account fills any missing trigger. Check **Sync Runs** for each result. Choose **Stop daily demo sync** to remove your demo schedule.

### Example messages

**Ring Data Sync — sync needs attention**
Code: SHEET_MISSING. Last successful sync: 09:15 (spreadsheet time). Open Sync Runs to identify the missing sheet and retry.

**Ring Data Sync — sync recovered**
The latest import completed and the written rows were verified. Open Sync Runs for details.

## What has been verified

- **Sandbox demo** · Two Google Sheets runs each received 14 synthetic days. The repeat left 14 unique dates and two yearly rows.
- **Pull request checks** · GitHub Actions runs tests and the publication scan. [See a successful run](https://github.com/kseniyabaranava/ring-data-sync/actions/runs/46686674656).
- **Personal sync** · Setup is documented. Live OAuth and scheduled execution for this version still need end-to-end verification.

## Data handling

The demo uses the official Oura Sandbox. Personal sync reads from the documented API with your consent and writes to your private Google Sheet. Public examples use synthetic data. See [how Oura’s rules shaped the project](../README.md#how-ouras-rules-shaped-the-project) and the [privacy policy](https://kseniyabaranava.github.io/ring-data-sync/privacy.html).

[Back to the README](../README.md)

## Report and metric details

- **Cycle inputs** accepts optional cycle start dates. The day view counts the start date as day 1 and stays blank before the first entry. The quarter and year views average completed cycle lengths, using the last day before the next start to assign each cycle to one period. Repeated start dates count once. Demo starts are fictional.
- **Daily** has one row per date. Sleep duration comes from the longest main sleep session. Average and lowest heart rate, HRV, deep sleep minutes and local bedtime and wake time come from that same session. Scores, steps and total calories burned come from daily summaries.
- **Weekly**, **Monthly**, **Quarterly**, and **Yearly** show means, coverage counts, and the first and last observed date per period. Weeks start on Monday. The yearly tab compares all available years. Missing values are excluded from means, and recorded zeros are included.
- **Dashboard** shows the most recent 28 observed dates. **Sync Runs** records the source, date range and result. Tokens and raw API payloads are excluded from the log.

Each run merges rows by date before rebuilding the summaries. A late value updates its date. If an endpoint fails, the script records the error before changing the daily data. Rerunning the same date range can repair an interrupted spreadsheet write.

## How Oura’s rules shaped the project

- **Use documented interfaces.** The script calls the official Oura API and Sandbox. The planned history import starts with a file you request through Membership Hub. The project does not scrape account pages or reverse-engineer private endpoints.[^oura-access]
- **Ask for the access the dashboard needs.** Personal sync uses Oura’s consent screen and requests the `daily`, `stress` and `heartrate` scopes. The spreadsheet stores selected metrics for the dashboard. The privacy policy explains where they go and how to disconnect and remove them.[^oura-consent]
- **Keep personal records in the owner's installation.** The script writes to your Google Sheet and does not send records to the maintainer. The project does not sell them or use them for advertising. Public demos, tests, and screenshots use synthetic data.[^oura-use]
- **Keep live API data out of AI workflows.** Apps Script calculates summaries and Google Sheets draws the charts. Any Codex-assisted setup or troubleshooting uses code, configuration instructions, and synthetic samples. Real API responses and live spreadsheet rows stay out of prompts and model inputs.[^oura-ai]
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

