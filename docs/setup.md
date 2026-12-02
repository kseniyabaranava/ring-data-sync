# Owner setup

1. Create a private blank Google Sheet. Under **File → Settings**, choose your time zone. Open **Extensions → Apps Script**, copy Code.gs and Metrics.gs, and install the repository manifest in Project Settings. Reload Sheets.
2. Select **Wellness Sync → Connect personal account**. Review and approve Google access in your own browser. The bound script needs access to the current spreadsheet, outbound requests to Oura, permission to manage its time-driven triggers, and permission to show dialogs. Google may show an unverified-app notice for this private installation. Review the project identity and permissions before deciding whether to continue.
3. Copy the displayed Redirect URI into your Oura Developer application. Use your own contact and policy URLs. Preserve any registered redirect addresses you still use. See [registration notes](../oura-registration.txt).
4. In Apps Script **Project Settings → Script properties**, save your own OURA_CLIENT_ID and OURA_CLIENT_SECRET. Connect again. On the Oura consent screen approve Daily, Measured heart rate and Daily stress insights. Account login and consent are owner actions.
5. Select **Import all available history**. Check Sync Runs for progress and Start here for the active report source. Once the first personal import is successful, choose **Enable 30-minute personal sync** for ongoing refreshes.

For a demo, use a separate spreadsheet and choose **Run demo**. The official Oura Sandbox supplies synthetic data. The optional fixed example fixture exercises multi-year reporting.

Google's spreadsheet and script permissions are separate from Oura's data permissions. Mail delivery requires its own permission and live acceptance check when implemented.

## Optional private failure email

In Apps Script project settings, add the script property `SYNC_ALERT_EMAIL` with a single private mailbox you control. Approve Google's send-mail permission when prompted. With no valid address configured, failures remain visible in **Sync Runs**.

The first personal sync failure sends a generic message and a successful sync resets the alert. A failed personal report rebuild alerts once until it succeeds. History import alerts once when three consecutive non-pagination failures pause the import. The email omits credentials, measurements, workbook links, and the original error payload. Review **Sync Runs** in your private workbook for details.
