# Ring Data Sync wiki

Ring Data Sync brings daily sleep, activity, and readiness metrics into a Google Sheet you control. The history stays useful as devices and apps change.

[Run the demo](../README.md#try-it-in-google-sheets) · [Personal setup](../README.md#personal-sync) · [Project website](https://kseniyabaranava.github.io/ring-data-sync/)

## From setup to reports

Follow the [owner setup guide](setup.md) for the manual steps and the Google and Oura permission prompts. The first personal import scans backward through November 2015, saves its progress and continues through gaps. Check **Sync Runs** for each processed range.

| View | What it shows |
| --- | --- |
| **Start here** | Active report source and report checks |
| **Raw Data from Oura** | Imported daily metrics, with one row per date |
| **Example data** | Fictional daily metrics and cycle dates for 2022–2026 |
| **Day, Week, Month, Quarter and Year views** | Period reports built from the active source |
| **Daily and weekly charts per year** | Sleep, activity and readiness relative to prior observations. The daily report also shows the latest 31 days. |

The first personal batch with Oura rows replaces the fictional example in the reports. The background refresh reads the latest imported rows as history arrives and checks report keys and chart counts.

## Sync alerts (planned)

The current template records import results in **Sync Runs**. The following controls and emails describe the planned feature.

### Set up alerts in a personal copy

1. On **Start here**, find **Sync alerts** next to the last successful sync time. Enter one recipient in **Alert email** and select **Email alerts**.
2. Choose **Wellness Sync → Send test email**. On the first use, approve the Apps Script permission to send email. Confirm delivery in the recipient's inbox.
3. Enable daily sync to receive missed-run alerts. Clear **Email alerts** at any time to stop mail while keeping the on-sheet status and log.

The Sandbox demo shows the controls with an empty recipient and email disabled.

### What the owner sees

| Event | Start here | Email |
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

Fetch daytime heart rate separately because Oura does not list a heart-rate webhook. Keep a scheduled reconciliation to pick up missed changes and new heart-rate samples. Show the last successful refresh time and the date the readings cover on Start here. A new day stays empty until readings arrive. Sandbox refreshes remain scheduled.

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
- **Personal sync** · An earlier private clean install completed OAuth and two manual imports without duplicates. The updated clean install, full switch to personal history, unattended 30-minute refresh and email delivery are open. See the [release checklist](release-checklist.md) and [PR #26](https://github.com/kseniyabaranava/ring-data-sync/pull/26).

## Data handling

The demo uses the official Oura Sandbox. Personal sync reads from the documented API with your consent and writes to your private Google Sheet. Public examples use synthetic data. See [how Oura’s rules shaped the project](../README.md#how-ouras-rules-shaped-the-project) and the [privacy policy](https://kseniyabaranava.github.io/ring-data-sync/privacy.html).

[Back to the README](../README.md)
