# Set up Ring Data Sync

You need a Google account, a desktop browser and, for personal sync, an Oura account with access to the required API permissions. Use a private spreadsheet. Demo and personal installations must be separate.

## 1. Install the script

For each linked GitHub file, open it and click **Raw**. Press **Ctrl+A** (Windows/Linux) or **⌘A** (Mac), then copy. In Apps Script, open the matching file, select all existing text, paste the copied contents, and save. Use all files from the same commit.

1. Open [sheets.new](https://sheets.new). Set the correct time zone under **File → Settings**.
2. Open **Extensions → Apps Script**. Replace the default Code.gs with [Code.gs](../apps-script/Code.gs).
3. Click **+ → Script** next to Files. Name it Metrics and paste [Metrics.gs](../apps-script/Metrics.gs).
4. Open Project Settings and enable **Show "appsscript.json" manifest file in editor**. Return to the editor, replace the manifest with [appsscript.json](../apps-script/appsscript.json), and save. This release's manifest includes OAuth2; no manual library installation is needed.
5. Return to the spreadsheet and reload. The **Wellness Sync** menu should appear.

**Optional file:** Add [Webhooks.gs](../apps-script/Webhooks.gs) only if you follow the [webhook setup](webhooks.md). Standard polling does not require it.

## 2. Optional Sandbox walkthrough in a separate workbook

In a separate demo spreadsheet, select **Wellness Sync → Run demo**. Review and approve Google access if you choose to proceed. Check **Sync Runs** for OK. Inspect the Sandbox responses in **Raw Data from Oura** and the fictional 2022–2026 data in **Example data**. The report tabs and charts use the fictional dataset. Run the demo twice and check that the daily report contains one row per date. For personal sync, use one clean private spreadsheet. In that workbook, go straight from installation to **Connect personal account**. **Run demo** activates Sandbox mode for its own workbook.

## 3. Connect Oura in your private workbook

1. Select **Wellness Sync → Connect personal account**. Review Google's requested access to the bound spreadsheet, external requests, triggers, dialogs and email sending. Google may show an unverified-app notice for this private installation. Review the script and permissions before deciding whether to continue.
2. Copy the redirect URI displayed by the script. Open [Oura API Applications](https://cloud.ouraring.com/oauth/applications) and register your own application. Use your own contact details and publicly accessible URLs that describe your application. Preserve any other redirect addresses you still use. See [Oura registration notes](../oura-registration.txt).
3. Paste the exact redirect URI in Oura. Copy the Client ID and Client Secret.
4. In Apps Script, open **Project Settings → Script properties**. Click **Add script property**, enter `OURA_CLIENT_ID` as the property name and paste your Client ID as its value. Add a second property named `OURA_CLIENT_SECRET` with your Client Secret as its value. Click **Save script properties**. Never paste the secret into a spreadsheet cell, source file or public issue.
5. Return to Sheets, select **Connect personal account**, then **Authorize in Oura**. On Oura's consent screen, review and approve Daily, Measured heart rate and Daily stress insights if you want to continue. Google and Oura permissions are separate.

### Oura application fields

| Field | Example |
| --- | --- |
| Display Name | Ring Data Sync |
| Description | Imports authorized Oura metrics into my private Google Sheet for personal tracking. |
| Contact email | Your own contact email |
| Website | `https://<your-site>/` |
| Privacy Policy | `https://<your-site>/privacy.html` |
| Terms of Service | `https://<your-site>/terms.html` |
| Redirect URI | `https://script.google.com/macros/d/<SCRIPT_ID>/usercallback`. Paste the exact URI shown by your copy. |
| Scopes | `daily`, `heartrate`, and `stress`. |

The URLs above are placeholders, not links to paste into the form. If you do not have a website, you can publish your own application information, privacy policy and terms using [GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site). The [project website](https://kseniyabaranava.github.io/ring-data-sync/) is a reference for this template; use policy pages that accurately describe your own application. If Oura requires information you cannot provide, ask Oura support before proceeding. You can still run the demo without an Oura application.

## 4. Import your data

1. Choose **Wellness Sync → Sync the last four days** for a quick first check.
2. Open **Sync Runs** and look for **OK**. If the import is empty, the reports may still show the fictional example. After the first import with records, wait for the background chart build and check **Start here → Report source** for **Raw Data from Oura**. Open **Day view** and the two chart tabs to confirm they show the personal source.
3. Choose **Import all available history** to retrieve older records. History is scanned back to the configured November 2015 boundary in resumable windows, including windows with no available records. Check **Sync Runs** for progress. To pause, choose **Pause history import**. Choose **Import all available history** again to resume at the saved cursor.
4. Once personal import succeeds, choose **Enable 30-minute personal sync**. The spreadsheet can be closed. If a history import is active and a manual sync is blocked, pause history, refresh the reports, then resume history. To verify, close the spreadsheet tab and later check **Apps Script → Executions** for a completed time-driven `pollPersonalOura` run, then confirm **OK** in **Sync Runs**.

## 5. Maintain or disconnect

Use **Import a date range** for older corrections (up to 31 days) and **Refresh reports and charts** to rebuild views. [Optional webhook setup](webhooks.md) is separate. To disconnect, choose **Disconnect locally**, revoke the Oura application grant and delete stored rows if desired. Remove `SYNC_ALERT_EMAIL` from Script properties to remove the alert recipient.

Live acceptance for this release is tracked in [issue #33](https://github.com/kseniyabaranava/ring-data-sync/issues/33). Never include your credentials, authorization links, private workbook IDs or actual readings in bug reports.

## Troubleshooting

| Problem | What to check |
| --- | --- |
| Wellness Sync menu is missing | Save all script files, check the manifest and reload the spreadsheet. |
| Google shows a file-not-found page after Oura consent | Check that the generated redirect URI matches the registered URI exactly. Use the Google account that owns the spreadsheet; a browser profile signed into only that account can help diagnose an account mismatch. See [issue #8](https://github.com/kseniyabaranava/ring-data-sync/issues/8). |
| `OAuth2 is not defined` | Reopen the Apps Script editor, paste and save the manifest from the same commit, and verify **OAuth2** appears under **Libraries**. Reload the sheet and repeat the Google consent step if prompted. |
| `400 invalid_request` / `Invalid Token` before Oura consent | Verify that `OURA_CLIENT_ID` actually contains the Client ID from the Oura Developer Portal. Check the callback URI and generate a fresh authorization link. |
| Invalid time zone | Check **File → Settings** in the spreadsheet and save a valid time zone. |
| HTTP 401 or 403 | Check the Client ID and Client Secret in Script properties, the requested Oura permissions and consent. Reconnect if appropriate. |
| No data or import error | Check **Sync Runs** for the result and date range. An empty date range may contain no available records. |
| Import or report refresh is interrupted | Pause history if a manual refresh is blocked, then choose **Refresh reports and charts** and resume with **Import all available history**. Check Sync Runs before retrying. |

If the problem persists, open a [GitHub issue](https://github.com/kseniyabaranava/ring-data-sync/issues) with the script revision, menu action, error code and expected/actual behavior. Do not include real readings, secrets, authorization URLs or private spreadsheet IDs.

## Optional private failure email

In Apps Script project settings, add the script property `SYNC_ALERT_EMAIL` with a single private mailbox you control. Approve Google's send-mail permission when prompted. With no valid address configured, failures remain visible in **Sync Runs**.

The first personal sync failure sends a generic message and a successful sync resets the alert. A failed personal report rebuild alerts once until it succeeds. History import alerts once when three consecutive non-pagination failures pause the import. The email omits credentials, measurements, workbook links, and the original error payload. Review **Sync Runs** in your private workbook for details. To disable email alerts, remove `SYNC_ALERT_EMAIL` from Script properties.
