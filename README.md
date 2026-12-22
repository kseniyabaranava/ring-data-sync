# Ring Data Sync

Keep your Oura Ring history in a Google Sheet you control. Track sleep, activity, readiness, heart rate, stress and recovery, and compare your data over weeks, months, quarters and years.

I developed this with Codex to keep my Oura history useful as devices and apps change. It is the public Oura component of **My Life in Data**, part of my **Me, Myself & I** portfolio. I define the requirements, structure the reporting workflow, and verify updates from source records through the final reports. The [case study](docs/portfolio-case.md) explains the wider project, my contribution, technical decisions and defects that shaped the requirements.

[Release v0.1.0](https://github.com/kseniyabaranava/ring-data-sync/releases/tag/v0.1.0) · [Portfolio case](docs/portfolio-case.md) · [Getting started](docs/setup.md) · [Wiki](https://github.com/kseniyabaranava/ring-data-sync/wiki) · [How it works](https://github.com/kseniyabaranava/ring-data-sync/wiki/How-it-works)

## Recover a stale report

A refresh stops just after Weekly is written. One more day arrives before the retry. Publishing the old weekly value would make the report look current while it still covers only one day.

From the root of a clean checkout with Node.js 22 or later, run the [pipeline test](tests/pipeline.test.cjs).

```sh
node --test \
  --test-name-pattern="after Weekly" \
  tests/pipeline.test.cjs
```

Look for one passing match. The synthetic values 80 and 70 produce a weekly average of 75. The test then changes the annual value to zero. Verification refuses to advance the revision until a rebuild restores 75.

The [data flow](docs/assets/ring-data-flow.svg) separates raw rows from published reports. The extra verification pass costs time but prevents a partial write from appearing complete. This offline test uses no account. See the [connected checks and limits](docs/test-run.md) and [history roadmap](https://github.com/kseniyabaranava/ring-data-sync/issues/21).

## Try it in Google Sheets

To see the output before installing, open the [fictional report preview](docs/portfolio-case.md#preview-the-output).

You only need a Google account and a desktop browser. No Oura account or API keys are needed for the demo.

For each linked GitHub file, open it and click **Raw**. Press **Ctrl+A** (Windows/Linux) or **⌘A** (Mac), then copy. In Apps Script, open the matching file, select all existing text, paste the copied contents, and save. Use all files from the same commit.

1. Open [sheets.new](https://sheets.new) and create a blank spreadsheet. Choose **File → Settings** and select your time zone.
2. Open **Extensions → Apps Script**. Replace the contents of **Code.gs** with [Code.gs](apps-script/Code.gs).
3. Next to **Files**, click **+ → Script**, name it **Metrics**, and paste [Metrics.gs](apps-script/Metrics.gs).
4. Open **Project Settings** (the gear icon). Enable **Show "appsscript.json" manifest file in editor**.
5. Return to the editor. Replace **appsscript.json** with [appsscript.json](apps-script/appsscript.json) and save.
6. Return to your spreadsheet, reload it, and select **Wellness Sync → Run demo**. Review the Google permissions and approve them if you want to continue. Run the menu command again if needed.
7. Open **Sync Runs** and check for **OK**. Open **Day view** and **Raw Data from Oura** to see the reports and the normalized Sandbox rows, respectively. Run the demo again and check that the report contains one row per date.

On the first run, the demo requests the latest 366 calendar days from the Oura Sandbox. The raw Sandbox record count depends on availability. Reports and the Year tracker use a separate fictional dataset covering 1 January 2022 through 31 December 2026. To update the demo daily, select **Enable daily demo sync**. To stop it, choose **Stop daily demo sync**.

**Optional file:** `Webhooks.gs` is only needed for [webhook setup](docs/webhooks.md). The regular demo and scheduled sync use the three files above.

## Personal sync

Use a separate private spreadsheet. Follow the [owner setup guide](docs/setup.md) to install, connect Oura, and run your first import. The manifest includes the pinned OAuth2 library. Use your own publicly accessible website, privacy policy and terms for Oura registration. The Ring Data Sync pages are examples only. Do not submit their URLs or contact details for your own application.

Use **Sync the last four days** for a quick check, **Refresh reports and Year tracker** to rebuild the workbook, **Import a date range** for older corrections, and **Enable 30-minute personal sync** for scheduled refreshes. [Optional webhooks](docs/webhooks.md) are an advanced setup.

See the [Oura registration notes](oura-registration.txt) for the application fields and a sample redirect URI.

## Start with your full history

After connecting your Oura account, choose **Wellness Sync → Import all available history**. Ring Data Sync scans backward from today to 1 November 2015 in resumable windows of up to 31 days. It imports the records your account returns and continues through empty windows. Choose **Pause history import** to pause and **Import all available history** to resume. Check **Sync Runs** for progress.

You can also request a personal data archive from **Membership Hub → Export data** to keep your own copy. [Import activity days](docs/wiki.md#import-mapped-archive-days) from a supported CSV before continuing with recent API updates. [Oura export guide](https://support.ouraring.com/hc/en-us/articles/360025441594-Export-Share-Your-Oura-Data)

## What you get

**Sync Runs** identifies the active source. **Raw Data from Oura** and **Example data** are separate. The first personal batch with records switches the reports to Oura, and older batches refresh them as history arrives.

The five report views compare days, weeks, months, quarters, and years. **Year tracker** shows current-year calendars for sleep, activity, stress versus recovery, and cycles. Days without readings remain blank. See the [documentation](docs/wiki.md) for the report details and [acceptance record](docs/test-run.md) for the tested revisions.

## Optional 14-day score comparison

After refreshing reports, add [ScoreComparison.gs](examples/ScoreComparison.gs) to the same Apps Script project and run `addScoreComparison` once. It leaves an existing **Score comparison** tab untouched. The standard sync and Year tracker work without this file.

The chart compares Sleep, Activity and Readiness with each score’s median over the preceding 28 calendar days. Gaps indicate a missing score or fewer than 14 prior observations. Cycle labels come from **Day view**.

## Need help?

See [troubleshooting](docs/setup.md#troubleshooting) for missing menus, connection errors and interrupted imports.

## Verification and release status

[v0.1.0](https://github.com/kseniyabaranava/ring-data-sync/releases/tag/v0.1.0) passed clean-install and workbook-upgrade checks. The private run verified OAuth, initial import, sampled report parity, scheduled polling with the spreadsheet closed, and failure-email delivery and recovery. The complete historical traversal was outside this release retest. See the [acceptance record](docs/test-run.md) and [release decision](https://github.com/kseniyabaranava/ring-data-sync/issues/33).

Keep credentials and actual readings in your private installation. Public examples use fictional data. [Privacy policy](https://kseniyabaranava.github.io/ring-data-sync/privacy.html) · [Terms](https://kseniyabaranava.github.io/ring-data-sync/terms.html)

## Developers

Run `node --test tests/*.test.cjs`, `python3 -B -m unittest discover -s tests`, and `python3 scripts/check_publication.py`. See the [requirements and verification matrix](docs/requirements-and-verification.md).

### Checking a report refresh

The **Sync Runs** status shows the last checked revision. A refresh queues its work before replacing the report tables. The worker compares Daily with its source and reads back the weekly, monthly, quarterly and yearly values before recording the new revision. If a write stops halfway, leave the scheduled worker enabled so it can rebuild from saved rows. A failed check leaves the previous revision on display.
