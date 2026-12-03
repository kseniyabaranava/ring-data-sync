# Ring Data Sync

Keep your Oura Ring history in a Google Sheet you control. Track sleep, activity, readiness, heart rate, stress and recovery, and compare your data over weeks, months, quarters and years.

I built this because devices and apps change, but I want my history to stay useful.

[Getting started](docs/setup.md) · [Portfolio case](docs/portfolio-case.md) · [Product brief](docs/product-brief.md) · [Documentation](docs/wiki.md)

## Try it in Google Sheets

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

You can also request a personal data archive from **Membership Hub → Export data** to keep your own copy. Importing that archive into Ring Data Sync is planned. [Oura export guide](https://support.ouraring.com/hc/en-us/articles/360025441594-Export-Share-Your-Oura-Data)

## What you get

**Sync Runs** identifies the active source. **Raw Data from Oura** and **Example data** are separate. The first personal batch with records switches the reports to Oura, and older batches refresh them as history arrives.

The five report views compare days, weeks, months, quarters, and years. **Year tracker** shows current-year calendars for sleep, activity, stress versus recovery, and cycles. Days without readings remain blank. See the [documentation](docs/wiki.md) for the report details and [acceptance record](docs/test-run.md) for the tested revisions.

## Need help?

See [troubleshooting](docs/setup.md#troubleshooting) for missing menus, connection errors and interrupted imports.

## Verification and release status

The [test evidence](docs/test-run.md) covers synthetic report checks and the private acceptance outcome. The private run verified Oura authorization, full-history import, daily date parity, scheduled polling, and failure email with recovery. It also confirmed that all 11 expected charts were present. Visual rendering and individual plotted values remain open for follow-up. See [issue #33](https://github.com/kseniyabaranava/ring-data-sync/issues/33).

Keep credentials and actual readings in your private installation. Public examples use fictional data. [Privacy policy](https://kseniyabaranava.github.io/ring-data-sync/privacy.html) · [Terms](https://kseniyabaranava.github.io/ring-data-sync/terms.html)

## Developers

Run `node --test tests/*.test.cjs`, `python3 -B -m unittest discover -s tests`, and `python3 scripts/check_publication.py`. See the [requirements and verification matrix](docs/requirements-and-verification.md).
