# Oura Ring data in Google Sheets

Ring Data Sync

Devices change, apps come and go, and export options can disappear. Keep your history in a spreadsheet you control, so it stays useful when you switch devices.

I like spreadsheets because I can see the daily records behind a chart, change the view, and compare years. I started with Oura Ring and built the date-based summaries so I can add other sources over time.

A personal Google Sheets dashboard for sleep, activity, readiness, heart rate, stress and recovery. Apps Script imports daily Oura metrics into your spreadsheet and creates weekly, monthly, quarterly and multi-year summaries. Period averages use the days with a recorded value for each metric.

[Project wiki](docs/wiki.md) · [Project website](https://kseniyabaranava.github.io/ring-data-sync/)

## Demo & verification

The demo pulls synthetic sleep, steps, and readiness data from the official Oura Sandbox. [Run it in your own Google Sheet](#try-it-in-google-sheets) without an Oura account or Oura keys.

- **Google Sheets** · Ran **Wellness Sync → Run demo** twice. Both runs logged `OK` and received 14 days. After the second import, `Daily` still had 14 unique dates, and `Yearly` showed 2023 and 2024.
- **GitHub Actions** · Four tests and the publication privacy scan passed. [View the verified CI run](https://github.com/kseniyabaranava/ring-data-sync/actions/runs/46684860385).
- **Personal sync** · OAuth setup is documented below. A clean installation completed Oura authorization and a manual personal import. Scheduled execution still needs verification.

## Try it in Google Sheets

1. Create a blank Google Sheet and open **Extensions → Apps Script**.
2. Copy `Code.gs` and `Metrics.gs` from [apps-script](apps-script/) into separate script files. Enable **Show appsscript.json manifest file** in Project Settings and paste in the supplied manifest.
3. Save, reload the spreadsheet and choose **Wellness Sync → Run demo**. Approve the Google permissions if prompted.

The demo reads synthetic data from Oura Sandbox, covering the latest 366 days on a fresh installation. Later runs retain existing history and refresh through today in the spreadsheet time zone. The source sheets, period reports and chart pages are created on the first successful run. Run the demo twice and check that each date appears only once. The yearly view shows one row for each calendar year represented in the data.

For the planned alert settings, test email and failure/recovery behavior, see [Sync alerts](docs/wiki.md#sync-alerts-planned).

## Personal sync

Follow the [owner setup guide](docs/setup.md) for the manual steps, Google and Oura permission prompts, and first import. The initial import checks history back to November 2015 and continues in resumable windows. See the [release checklist](docs/release-checklist.md) for verification status and acceptance criteria.

### Optional webhook updates

The standard setup runs entirely in Apps Script. For updates shortly after Oura reports a change, you can separately deploy a public HTTPS receiver, verify Oura’s signatures, store pending events in a durable queue and register and renew the Oura subscriptions. Apps Script checks that queue every five minutes. The included Python receiver has been tested locally; live delivery is pending verification. [Webhook setup and hosting options](docs/webhooks.md)

## Start with your full history

You can request a copy of your personal data from **Membership Hub → Export data → Request your data**. Oura says the export can take up to 10 days. You can request it without an active membership. [Oura export guide](https://support.ouraring.com/hc/en-us/articles/360025441594-Export-Share-Your-Oura-Data)

**Planned workflow.** Import the archive once to populate the historical dashboard, then use OAuth to sync recent days and the date-range script to fill specific gaps. The archive importer is planned. The current script supports API imports of up to 31 days per run.

## What the workbook shows

- **Daily balance** plots Sleep, Activity and Readiness scores over the latest 14 calendar days, with the cycle day beside each date when available. Each score is compared with its own median over the previous 28 calendar days. Differences below 5 points map to zero, 5 to under 10 points to ±1, and 10 or more to ±2. A score needs 14 previous observations. Gaps indicate missing data or insufficient history. These bands describe changes from personal history.

- **Cycle inputs** accepts optional cycle start dates. The day view counts the start date as day 1 and stays blank before the first entry. The quarter and year views average completed cycle lengths, using the last day before the next start to assign each cycle to one period. Repeated start dates count once. Demo starts are fictional.
- **Daily** has one row per date. Sleep duration comes from the longest main sleep session. Average and lowest heart rate, HRV, deep sleep minutes and local bedtime and wake time come from that same session. Scores, steps and total calories burned come from daily summaries.
- **Weekly**, **Monthly**, **Quarterly**, and **Yearly** show means, coverage counts, and the first and last observed date per period. Weeks start on Monday. The yearly tab compares all available years. Missing values are excluded from means, and recorded zeros are included.
- **Raw Data from Oura** holds the imported daily metrics. **Example data** contains the fixed fictional 2022–2026 fixture and its fictional cycle dates. During the initial personal history import, the five reports and charts use the example. When the history scan completes with personal rows, they switch together to Oura and use the owner’s cycle entries. **Start here** identifies the active source.
- **Day view** includes the latest 31 calendar days. **Daily charts per year** and **Weekly charts per year** show sleep, activity and readiness relative to each metric’s prior 28 days. Each score needs 14 recorded prior days. Missing values create gaps. **Sync Runs** records the source, date range and result. Tokens and raw API payloads are excluded from the log.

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

## Where this fits

Ring Data Sync is the Oura component of my private life and health tracker. The broader workbook brings together activity and sleep, weight, blood pressure, calories, lab results and visits, alongside selected messages I sent and audio transcripts. The goal is to spend less time collecting and organizing information before a monthly review. I can choose a small, relevant subset for a monthly ChatGPT review. This public repository implements the Oura component. Its demo and public evidence use fictional records.

## Project history

- **July 2026** · A private daily Oura export existed by July 2. A Google Sheets migration workbook was prepared later that month.
- **November 2026** · Production timeouts led to smaller refresh windows, manual backfill and a sync log. A manual recovery run completed after a transient Google error.
- **December 2026** · This standalone template was started with an official Sandbox demo and a separate personal OAuth path.

## Tests and project pages

Run `node --test tests/*.test.cjs` to check dated upserts, missing values, zeros, and calendar boundaries.

Before publishing, run `python3 scripts/check_publication.py`. The [prepublication review skill](.agents/skills/prepublication-review/SKILL.md) covers the Git scan, network destinations, Google permissions, and public screenshots. The script is designed for a bound spreadsheet and requests access to that spreadsheet. Enable the repository’s pre-push check in a new clone with `git config core.hooksPath .githooks`.

GitHub Pages can publish [the project page](index.html), [privacy policy](privacy.html), and [terms](terms.html) from the root of `main`. Verify the deployed links before registering with Oura. The Pages site hosts documentation only.

The daily Recovery and daytime heart rate block shows minimum, arithmetic mean and maximum across waking heart-rate samples, including workouts, grouped by the spreadsheet time zone. Missing readings stay blank.
