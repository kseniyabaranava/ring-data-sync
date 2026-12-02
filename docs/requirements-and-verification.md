# Product requirements and release verification

Critical gates protect private data and the integrity of the main sync. High gates cover core usability and recovery. Medium checks cover secondary reporting and maintainability. Low checks cover optional polish. Record any waiver with its owner, impact and follow-up. Future features have their own acceptance criteria.

| ID | Priority | Requirement | Automated evidence | Release acceptance |
| --- | --- | --- | --- | --- |
| RDS-01 | Critical | Complete owner OAuth and keep credentials and personal records out of public artifacts. #20 #22 | Publication scan | Fresh workbook and consent; verify personal access and inspect synthetic evidence. |
| RDS-02 | Critical | Scan available history, resume safely, preserve one row per day and refresh from the first personal batch. #21 #30 | History, metrics and report-source suites | Observe two imported batches, compare raw and report dates, and exercise an interrupted refresh. |
| RDS-03 | High | Produce five views with approved columns and correct aggregates, including zero and missing-data behavior. #24 | Metric and report schema regression tests | Compare all five reports with a synthetic reference workbook. |
| RDS-04 | High | Keep all three chart types smooth within −2…+2, preserve gaps, and label real dates. #29 #34 | Bounded interpolation and chart settings tests | Verify every chart after setup and two refreshes; record a screenshot using synthetic values. |
| RDS-05 | High | Run the scheduled sync and deliver one sanitized private failure alert. #23 | Trigger and retry tests | Close the workbook, verify a scheduled refresh, inject a failure and confirm delivery and recovery. |
| RDS-06 | Medium | Preserve manual report widths and heights and apply consistent formatting on clean setup. #31 | Report layout and metric shading tests | Compare dimensions, wrapping and formatting with the approved reference after two refreshes. |
| RDS-07 | Medium | Render cycle values and bands consistently from confirmed dates. #32 | Synthetic cycle and chart tests | Verify blank, single, duplicate and edited starts across the daily report and period averages. |
| RDS-08 | High | Keep the optional webhook receiver contract covered. | Python receiver and Apps Script webhook tests | Exercise a disposable deployment when shipping webhook changes. |
| RDS-09 | Low | Keep demo instructions and public visuals current. | Publication scan | Manually verify the sample walkthrough and compare sanitized visuals with the current release. |

CI runs the JavaScript suite, Python receiver test and publication scan. Live Google Sheets, consent, email delivery and actual chart rendering are separate checks in the [release checklist](release-checklist.md). Record the commit SHA, result and evidence for each applicable requirement in #33 before the release decision.
