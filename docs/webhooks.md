# Personal webhook updates

Use a private Oura application for a single owner. The Sandbox demo runs on its existing schedule. The receiver accepts signed notifications. Apps Script reads its queue every five minutes and uses the existing OAuth connection to fetch records, rebuild the affected local dates and recalculate the reports. Daily reconciliation also retrieves heart-rate samples, which have no dedicated webhook event.

## Hosting options

The steps below use the included Python receiver and SQLite on persistent storage. A managed function such as a Cloudflare Worker is another possible implementation. To use it, implement the verification challenge and signed deliveries at `/oura`, back the authenticated `/pending` and `/ack` routes with durable storage, and schedule subscription renewal. Verify that a repeated delivery during processing survives acknowledgment of the earlier event. The repository currently ships the Python implementation only.

## Set up the Python receiver

1. Deploy `webhook/receiver.py` on a Python WSGI host with public HTTPS and a persistent writable volume. For example, with Gunicorn installed, run `gunicorn --chdir webhook --bind 127.0.0.1:8000 receiver:application` behind your HTTPS proxy. Disable request query-string and body logging at the proxy and host. The verification challenge contains a secret in the query string.
2. Configure server environment secrets: `OURA_CLIENT_SECRET`, the owner's `OURA_USER_ID`, and two distinct random values for `VERIFY_TOKEN` and `QUEUE_TOKEN`. Set `QUEUE_DB` to a private absolute path on the persistent volume outside the web root. The owner ID must match the Oura API user ID for this account (available from personal_info with personal scope). Use a private test installation before pointing a live application at the receiver.
3. In the bound Apps Script project, install the three script files and manifest. Set `WEBHOOK_RECEIVER_URL` to the HTTPS origin without a trailing slash and `WEBHOOK_QUEUE_TOKEN` to the receiver's queue token. Connect the personal account and complete an import. Import existing date ranges you want indexed using **Import a date range** (up to 31 days per import). This replaces Oura values in that range with the current API results. Manual cycle entries are stored separately.
4. On the host, set `OURA_CLIENT_ID` and the same `WEBHOOK_RECEIVER_URL`. Run `python3 webhook/subscriptions.py` at setup and daily through your scheduler. It creates missing subscriptions and renews those approaching expiry for this callback. Monitor nonzero exits.
5. Run `enableWebhookSync` in the Apps Script editor. This installs the queue consumer and the existing daily reconciliation and retry triggers. After a ring sync, check **Sync Runs** and the affected daily row. Delivery occurs after the data reaches Oura and a queue check runs.

## Corrections and recovery

The queue keeps one pending change per collection and object ID. Apps Script checks the current object, its previous indexed dates and all current Oura collections for each affected date. It acknowledges the queued sequence after the spreadsheet writes finish. A later change received during processing stays pending. A confirmed missing object whose date was never indexed generates a REVIEW entry; reimport the original range to reconcile it. A temporary API or sheet failure leaves the batch available for retry. Inspect Apps Script Executions for queue errors before an import starts.

To stop, choose **Disconnect locally**, remove the subscriptions for your callback in Oura and stop the subscription renewal job and receiver. Keep the queue and hidden index private. A private host and live Oura delivery are required for an end-to-end installation check.

[Oura webhook API and subscriptions](https://cloud.ouraring.com/v2/docs)
