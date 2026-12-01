# Release evidence

| Check | Acceptance |
| --- | --- |
| Clean setup | An owner follows the guide from an empty spreadsheet, sees the exact redirect and completes both consent screens. |
| History | Runs from today through 1 November 2015, resumes after failure, crosses empty months and keeps one row per day. |
| Reports | Five period views show the expected metrics and styling. Raw and example sheets remain independent. Reports switch to live after backfill and validation. |
| Charts | The latest 31 days and daily and weekly charts by year render in Sheets with the expected series, axis bounds and gaps. |
| Scheduled refresh | One 30-minute trigger remains after enabling twice. A scheduled run completes while the workbook is closed. |
| Alerts | An injected failure appears in the run log and sends one sanitized notice to the configured private destination. Recovery and rerun are verified. |
| Publication | CI passes and screenshots are reviewed for personal values, file IDs, account details and credentials. |

Record the commit, test environment, expected and observed behavior, evidence, residual risk and release decision in the issue or fix PR. Keep live account evidence private. Use synthetic screenshots for public reproduction.
