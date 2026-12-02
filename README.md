# Ring Data Sync

Keep your Oura Ring history in a Google Sheet you control. Track sleep, activity, readiness, heart rate, stress and recovery, and compare your data over weeks, months, quarters and years.

I built this because devices and apps change, but I want my history to stay useful.

[Project website](https://kseniyabaranava.github.io/ring-data-sync/) · [Wiki](docs/wiki.md)

## Try it in Google Sheets

You only need a Google account and a desktop browser. No Oura account or API keys are needed for the demo.

For each linked GitHub file, open it and click **Raw**. Press **Ctrl+A** (Windows/Linux) or **⌘A** (Mac), then copy. In Apps Script, open the matching file, select all existing text, paste the copied contents, and save. Use all files from the same commit.

1. Open [sheets.new](https://sheets.new) and create a blank spreadsheet. Choose **File → Settings** and select your time zone.
2. Open **Extensions → Apps Script**. Replace the contents of **Code.gs** with [Code.gs](apps-script/Code.gs).
3. Next to **Files**, click **+ → Script**, name it **Metrics**, and paste [Metrics.gs](apps-script/Metrics.gs).
4. Open **Project Settings** (the gear icon). Enable **Show "appsscript.json" manifest file in editor**.
5. Return to the editor. Replace **appsscript.json** with [appsscript.json](apps-script/appsscript.json) and save.
6. Return to your spreadsheet, reload it, and select **Wellness Sync → Run demo**. Review the Google permissions and approve them if you want to continue. Run the menu command again if needed.
7. Open **Sync Runs** and check for **OK**. Open **Dashboard** and **Daily** to see the sample data. Run the demo again and check that each date appears only once.

The demo requests the latest 366 calendar days from the Oura Sandbox. The number of records depends on the available synthetic data. To update the demo daily, select **Enable daily demo sync**. To stop it, choose **Stop daily demo sync**.

**Optional file:** `Webhooks.gs` is only needed for [webhook setup](docs/webhooks.md). The regular demo and scheduled sync use the three files above.

## Personal sync

Use a separate blank spreadsheet. Follow steps 1–5 above without running the demo.

1. In Apps Script, next to **Libraries**, click **+**. Follow the [OAuth2 library setup](https://github.com/googleworkspace/apps-script-oauth2#setup). Add the library with identifier **OAuth2**, using a numbered version, and save.
2. Reload the spreadsheet. Select **Wellness Sync → Connect personal account** and copy the displayed redirect URI.
3. Open [Oura API Applications](https://cloud.ouraring.com/oauth/applications). Register your own application using your contact and application details. Enter the exact redirect URI. The script requests the **daily**, **stress** and **heartrate** scopes.
4. In Apps Script, open **Project Settings → Script properties**. Add **OURA_CLIENT_ID** and **OURA_CLIENT_SECRET** using the corresponding values from Oura. Save.
5. In Sheets, select **Connect personal account** again. Click **Authorize in Oura**, review the requested permissions and grant access.
6. Return to Sheets and choose **Sync the last four days**. Check **Sync Runs** for **OK** and inspect **Daily**.
7. Once the first personal import succeeds, select **Enable 30-minute personal sync**. This refreshes the latest four days while the spreadsheet is closed.

To import older data, choose **Import a date range** and enter two dates separated by a space, for example `2026-11-01 2026-11-30`. Both dates are included. Each run supports up to 31 days.

Live OAuth and scheduled execution of the published version still need end-to-end verification. New setup and automatic historical import are under review.

See the [English registration notes in PR #43](https://github.com/kseniyabaranava/ring-data-sync/blob/docs/english-project-notes/oura-registration.txt) for the application fields and a sample redirect URI.

### Oura application fields

| Field | Example |
| --- | --- |
| Display Name | Ring Data Sync |
| Website | `https://<your-site>/` |
| Privacy Policy | `https://<your-site>/privacy.html` |
| Terms of Service | `https://<your-site>/terms.html` |
| Redirect URI | `https://script.google.com/macros/d/<SCRIPT_ID>/usercallback`. Paste the exact URI shown by your copy. |
| Scopes | `daily`, `heartrate`, and `stress`. |

## Start with your full history

You can request a copy of your archive through Oura Membership Hub. The published script supports manual API imports of up to 31 days at a time. Automatic history scanning is part of the release candidate and is tracked in [issue #33](https://github.com/kseniyabaranava/ring-data-sync/issues/33). Archive-file import is planned. [Oura export guide](https://support.ouraring.com/hc/en-us/articles/360025441594-Export-Share-Your-Oura-Data)

## What you get

- **Dashboard** — recent sleep, steps and readiness trends.
- **Daily** — one row per date, with sleep, deep sleep, bedtime, wake time, steps, activity, readiness, heart rate, HRV, stress, recovery and total calories burned when available.
- **Weekly / Monthly / Quarterly / Yearly** — period averages and coverage counts. Missing readings are excluded from averages; recorded zeros are included.
- **Cycle inputs** — optional cycle start dates.
- **Sync Runs** — import dates, result and errors.

## Troubleshooting

| Problem | What to do |
| --- | --- |
| Wellness Sync menu is missing | Save the Apps Script files and reload the spreadsheet. |
| OAuth2 is not defined | Add the OAuth2 library using the exact identifier OAuth2. |
| Google callback fails | Check the exact registered redirect URI and the Google account that owns the script. See [issue #8](https://github.com/kseniyabaranava/ring-data-sync/issues/8); the workaround still needs verification. |
| Oura returns HTTP 401 or 403 | Check authorization and the requested Oura permissions. Reconnect if appropriate. |
| Sandbox returns no records | Check Sync Runs. The Sandbox may have no sample data for the requested period. |
| Import fails or times out | Read Sync Runs, correct the cause and retry the same date range. |

Report bugs in [GitHub Issues](https://github.com/kseniyabaranava/ring-data-sync/issues) using synthetic data only.

## Privacy and project status

Keep your spreadsheet and script private. Store credentials in Script properties, never in cells or repository files. Your personal data stays in your own Google Sheet. Public examples use synthetic data.

To stop personal sync, select **Disconnect locally**, then revoke the application's access in Oura. Existing rows remain in your spreadsheet until you delete them.

The earlier Sandbox demo imported 14 synthetic dates twice without duplicates. The current 366-day request logic needs a fresh test. [Verified CI run](https://github.com/kseniyabaranava/ring-data-sync/actions/runs/46684860385).

Archive-file import and email alerts are planned. [Optional webhooks](docs/webhooks.md) are an advanced setup; live delivery is not yet verified.

## How Oura’s rules shaped the project

Use the official API and Sandbox, request only the required permissions, keep live data in the owner's installation, and keep real API data out of AI prompts and model inputs. This is an independent project, not affiliated with Oura. See the [data-handling notes](docs/wiki.md#how-ouras-rules-shaped-the-project) for the agreement references.

[Oura API Agreement](https://cloud.ouraring.com/legal/api-agreement) · [Privacy policy](https://kseniyabaranava.github.io/ring-data-sync/privacy.html) · [Terms](https://kseniyabaranava.github.io/ring-data-sync/terms.html)

## Developers

Run `node --test tests/*.test.cjs` and `python3 scripts/check_publication.py`. See [prepublication review](.agents/skills/prepublication-review/SKILL.md) and [PR checks](.github/workflows/pull-request-checks.yml).

[Project history](docs/wiki.md#project-history) · [Roadmap](https://github.com/users/kseniyabaranava/projects/2)
