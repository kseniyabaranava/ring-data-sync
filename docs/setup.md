# Set up Ring Data Sync from scratch

This guide starts before you have an Oura developer application. You need a desktop browser, a Google account, an Oura account with API access, and somewhere to publish three application pages. You choose and manage your own hosting. Your spreadsheet stays private.

If you only want to explore, follow [Try the demo](#try-the-demo-in-a-separate-spreadsheet). It uses the Oura Sandbox and fictional reports.

## 1. Have your own public application pages ready

You are responsible for choosing where to host the pages, publishing them, and keeping their details accurate. Before starting setup, have a publicly accessible website, privacy policy and terms of service for your own application. Check that the three URLs open without signing in.

The [Ring Data Sync repository](https://github.com/kseniyabaranava/ring-data-sync) and its [project pages](../index.html) are examples. **Do not submit Ring Data Sync URLs or its contact details when registering your own Oura application.** The Ring Data Sync maintainer does not host or maintain your pages or handle your registration.

## 2. Create the private spreadsheet and get its redirect URI

Use the same Google account for creating the spreadsheet, saving script settings and opening the callback after Oura consent.

For each linked GitHub file, open it and click **Raw**. Press **Ctrl+A** (Windows/Linux) or **⌘A** (Mac), then copy. In Apps Script, open the matching file, select all existing text, paste the copied contents, and save. Use all files from the same commit.

1. Open [sheets.new](https://sheets.new). Set the correct time zone under **File → Settings**.
2. Open **Extensions → Apps Script**. Replace the default Code.gs with [Code.gs](../apps-script/Code.gs).
3. Click **+ → Script** next to Files. Name it Metrics and paste [Metrics.gs](../apps-script/Metrics.gs).
4. Open Project Settings and enable **Show "appsscript.json" manifest file in editor**. Return to the editor, replace the manifest with [appsscript.json](../apps-script/appsscript.json), and save. This release's manifest includes OAuth2; no manual library installation is needed.
5. Return to the spreadsheet and reload. The **Wellness Sync** menu should appear.

**Optional file:** Add [Webhooks.gs](../apps-script/Webhooks.gs) only if you follow the [webhook setup](webhooks.md). Standard polling does not require it.

With the script installed, choose **Wellness Sync → Connect personal account**. Review the Google consent screen if it appears. The script uses access to work with the spreadsheet, call the Oura API, manage triggers, show dialogs and send optional failure emails. Run the menu command again if Google returns you to the spreadsheet without showing the redirect. If Google asks you to review an unverified script, check the project and requested permissions before deciding whether to continue. When the menu command displays a **Redirect URI**, copy it.

The redirect URI is the address Oura sends your browser back to after you choose whether to grant access. It belongs to this Apps Script project. Generate a new one if you start over in a different spreadsheet.

**Before you register the application**

- Check that the spreadsheet is private and that you opened the script from this blank spreadsheet. Keep the demo in a separate file.
- In the saved manifest, compare the OAuth2 library version with the manifest from the commit you copied. If they differ, restore the matching manifest before continuing.

## 3. Register your application in Oura

1. Sign in to [Oura Developer Portal](https://developer.ouraring.com/) and choose **Create New** under **Applications**.
2. Fill in the form using your public pages and the exact redirect URI from step 2.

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

3. Review the Oura API agreement and submit the application if you accept it. Open the saved application and locate its **Client ID** and **Client Secret**. If registration or API access is unavailable, contact Oura support.

## 4. Store the keys and authorize the connection

1. In your private sheet, choose **Extensions → Apps Script → Project Settings → Script properties**.
2. Click **Add script property**, enter `OURA_CLIENT_ID` as the name and paste the Client ID as its value. Add `OURA_CLIENT_SECRET` with the Client Secret as its value. Click **Save script properties**. Keep the keys in Apps Script properties and out of sheet cells, source code and GitHub.
3. In Sheets, choose **Wellness Sync → Connect personal account → Authorize in Oura**. On Oura's consent screen, review Daily, Measured heart rate and Daily stress insights. After approval, the callback should say **Connected** and tell you to return to Sheets.

## 5. Verify the first import, load history and enable polling

1. Choose **Wellness Sync → Sync the last four days** for a quick first check.
2. Open **Sync Runs** and look for a personal run marked **OK**. When the run imports records, **Sync Runs → Report source** should show **Raw Data from Oura**. Open **Day view** and check that its dates match the imported days. If the recent window is empty, choose **Import a date range** for a period when you wore the ring.
3. Choose **Import all available history** to retrieve older records. History is scanned back to November 2015 in resumable windows. A pause preserves the cursor; the same menu command resumes it.
4. Once personal import succeeds, choose **Enable 30-minute personal sync**. The spreadsheet can be closed. If a history import is active and a manual sync is blocked, pause history, refresh the reports, then resume history. Wait for an unattended run, then confirm a new personal **OK** entry in **Sync Runs**. After history reaches the configured lower bound, verify that **Apps Script → Triggers** lists the personal polling trigger and that the history trigger has stopped.

## 6. Check that the sync stays current

| When | Check | If something is off |
| --- | --- | --- |
| Once, after first setup | In **Sync Runs**, confirm successful history windows reach the configured lower bound. Confirm that the history trigger has stopped and personal polling is still enabled. Compare the raw and daily dates and spot-check older reports. | If the import paused before the boundary, check the last error and resume using **Import all available history** after resolving it. An empty old window can be valid. |
| Daily while validating the installation | Look for a new personal **OK** in **Sync Runs**. Compare the latest available complete day and a few metrics with Oura after the ring has synced. | If runs are missing, check **Apps Script → Triggers** and **Executions**. If runs fail, check the logged category and authorization. A successful request can return zero new records. |
| Monthly, and after a script update | Compare a recent finished day and a closed historical period with Oura. Check unique dates, the selected report source, and representative report and tracker values. | Use **Import a date range** for older corrections, then refresh reports and compare again. Keep the results private. |

Polling is scheduled every 30 minutes and rechecks the recent days. The daily and monthly checks above are owner checks. Optional failure email is sent when a sync runs and fails. If the trigger never runs, check the run log and trigger list.

## 7. Maintain or disconnect

Use **Import a date range** for older corrections (up to 31 days) and **Refresh reports and Year tracker** to rebuild views. [Optional webhook setup](webhooks.md) is separate. To disconnect, choose **Disconnect locally**, revoke the Oura application grant and delete stored rows if desired. Remove `SYNC_ALERT_EMAIL` from Script properties to remove the alert recipient.

Live acceptance for this release is tracked in [issue #33](https://github.com/kseniyabaranava/ring-data-sync/issues/33). Never include your credentials, authorization links, private workbook IDs or actual readings in bug reports.

## Troubleshooting

| Problem | What to check |
| --- | --- |
| Wellness Sync menu is missing | Save all script files, check the manifest and reload the spreadsheet. |
| Google shows a file-not-found page after Oura consent | Check that the registered redirect URI matches the one shown in Sheets. Open the private spreadsheet in a regular browser profile signed into Google only as the spreadsheet owner. Start **Connect personal account** again from that profile and complete Oura consent there. See [issue #8](https://github.com/kseniyabaranava/ring-data-sync/issues/8). |
| Invalid time zone | Check **File → Settings** in the spreadsheet and save a valid time zone. |
| HTTP 401 or 403 | Check the Client ID and Client Secret in Script properties, the requested Oura permissions and consent. Reconnect if appropriate. |
| No data or import error | Check **Sync Runs** for the result and date range. An empty date range may contain no available records. |
| Import or report refresh is interrupted | Pause history if a manual refresh is blocked, then choose **Refresh reports and Year tracker** and resume with **Import all available history**. Check Sync Runs before retrying. |

If the problem persists, open a [GitHub issue](https://github.com/kseniyabaranava/ring-data-sync/issues) with the script revision, menu action, error code and expected/actual behavior. Do not include real readings, secrets, authorization URLs or private spreadsheet IDs.

## Optional private failure email

In Apps Script project settings, add the script property `SYNC_ALERT_EMAIL` with a single private mailbox you control. Approve Google's send-mail permission when prompted. With no valid address configured, failures remain visible in **Sync Runs**.

The first personal sync failure sends a generic message and a successful sync resets the alert. A failed personal report rebuild alerts once until it succeeds. History import alerts once when three consecutive non-pagination failures pause the import. The email omits credentials, measurements, workbook links, and the original error payload. Review **Sync Runs** in your private workbook for details. To disable email alerts, remove `SYNC_ALERT_EMAIL` from Script properties.

## Try the demo in a separate spreadsheet

Follow only the script installation instructions in step 2 in a separate spreadsheet. Then run the demo.

In a separate demo spreadsheet, select **Wellness Sync → Run demo**. Review and approve Google access if you choose to proceed. Check **Sync Runs** for OK. Inspect the normalized Sandbox rows in **Raw Data from Oura** and the fictional 2022–2026 data in **Example data**. The report tabs and tracker use the fictional dataset. Run the demo twice and check that the daily report contains one row per date. For personal sync, start at step 1 above and create a fresh private spreadsheet.
