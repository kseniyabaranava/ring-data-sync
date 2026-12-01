# Ring Data Sync wiki

Ring Data Sync brings daily sleep, activity, and readiness metrics into a Google Sheet you control. The history stays useful as devices and apps change.

[Run the demo](../README.md#try-it-in-google-sheets) · [Personal setup](../README.md#personal-sync) · [Project website](https://kseniyabaranava.github.io/ring-data-sync/)

## From Oura to the dashboard

```mermaid
flowchart LR
    A["Oura Sandbox or personal Oura API"] --> B["Google Apps Script"]
    B --> C["Daily · one row per date"]
    C --> D["Dashboard and period summaries"]
    B --> E["Sync Runs"]
```

| View | What it shows |
| --- | --- |
| **Dashboard** | Recent trends for sleep, steps, and readiness |
| **Daily** | One row per date with sleep, activity, and readiness metrics |
| **Weekly · Monthly · Quarterly · Yearly** | Averages and coverage for each period, with one row per year in `Yearly` |
| **Sync Runs** | The date range and result of each import |

## What has been verified

- **Sandbox demo** · Two Google Sheets runs each received 14 synthetic days. The repeat left 14 unique dates and two yearly rows.
- **Pull request checks** · GitHub Actions runs tests and the publication scan. [See a successful run](https://github.com/kseniyabaranava/ring-data-sync/actions/runs/46686674656).
- **Personal sync** · Setup is documented. Live OAuth and scheduled execution for this version still need end-to-end verification.

## Data handling

The demo uses the official Oura Sandbox. Personal sync reads from the documented API with your consent and writes to your private Google Sheet. Public examples use synthetic data. See [how Oura’s rules shaped the project](../README.md#how-ouras-rules-shaped-the-project) and the [privacy policy](https://kseniyabaranava.github.io/ring-data-sync/privacy.html).

[Back to the README](../README.md)
