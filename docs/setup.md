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

## 2. Try sample data (optional)

In a separate demo spreadsheet, select **Wellness Sync → Run demo**. Review and approve Google access if you choose to proceed. Check **Sync Runs** for OK. Inspect the Sandbox responses in **Raw Data from Oura** and the fictional 2022–2026 data in **Example data**. The report tabs and charts use the fictional dataset. Run the demo twice and check that the daily report contains one row per date. For personal sync, create a separate spreadsheet and repeat step 1 without running the demo.

## 3. Connect Oura

1. Select **Wellness Sync → Connect personal account**. Review Google's requested access to the bound spreadsheet, external requests, triggers, dialogs and email sending. Google may show an unverified-app notice for this private installation. Review the script and permissions before deciding whether to continue.
2. Copy the redirect URI displayed by the script. Open [Oura API Applications](https://cloud.ouraring.com/oauth/applications) and register your own application. Use your contact and policy URLs. Preserve any other redirect addresses you still use. See [Oura registration notes](../oura-registration.txt).
3. Paste the exact redirect URI in Oura. Copy the Client ID and Client Secret.
4. In Apps Script, open **Project Settings → Script properties**. Add OURA_CLIENT_ID and OURA_CLIENT_SECRET with your own values. Save.
5. Return to Sheets, select **Connect personal account**, then **Authorize in Oura**. On Oura's consent screen, review and approve Daily, Measured heart rate and Daily stress insights if you want to continue. Google and Oura permissions are separate.

### Oura application fields

| Field | Example |
| --- | --- |
| Display Name | Ring Data Sync |
| Website | `https://<your-site>/` |
| Privacy Policy | `https://<your-site>/privacy.html` |
| Terms of Service | `https://<your-site>/terms.html` |
| Redirect URI | `https://script.google.com/macros/d/<SCRIPT_ID>/usercallback`. Paste the exact URI shown by your copy. |
| Scopes | `daily`, `heartrate`, and `stress`. |

## 4. Import your data

1. Choose **Wellness Sync → Sync the last four days** for a quick first check.
2. Open Sync Runs and look for OK. Check Start here and Raw Data from Oura.
3. Choose **Import all available history** to retrieve older records. History is scanned back to November 2015 in resumable windows. A pause preserves the cursor; the same menu command resumes it.
4. Once personal import succeeds, choose **Enable 30-minute personal sync**. The spreadsheet can be closed. If a history import is active and a manual sync is blocked, pause history, refresh the reports, then resume history. Verify the schedule rather than assuming it ran.

## 5. Maintain or disconnect

Use **Import a date range** for older corrections (up to 31 days) and **Refresh reports and charts** to rebuild views. Optional webhook setup is separate. To disconnect, choose **Disconnect locally**, revoke the Oura application grant and delete stored rows if desired.

Live acceptance for this release is tracked in [issue #33](https://github.com/kseniyabaranava/ring-data-sync/issues/33). Never include your credentials, authorization links, private workbook IDs or actual readings in bug reports.

## Optional private failure email

In Apps Script project settings, add the script property `SYNC_ALERT_EMAIL` with a single private mailbox you control. Approve Google's send-mail permission when prompted. With no valid address configured, failures remain visible in **Sync Runs**.

The first personal sync failure sends a generic message and a successful sync resets the alert. A failed personal report rebuild alerts once until it succeeds. History import alerts once when three consecutive non-pagination failures pause the import. The email omits credentials, measurements, workbook links, and the original error payload. Review **Sync Runs** in your private workbook for details.
