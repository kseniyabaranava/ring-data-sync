# Release evidence

| Check | Acceptance |
| --- | --- |
| Clean setup | An owner follows the guide from an empty spreadsheet, sees the exact redirect and completes both consent screens. |
| History | Runs from today through 1 November 2015, resumes after failure, crosses empty months and keeps one row per day. |
| Report schema | Day, Week, Month, Quarter and Year have 19, 16, 16, 17 and 17 report columns respectively, in the order covered by the automated test. Check that the generated content ends at the expected header and that no legacy helper columns or obsolete intro bands appear. Raw and example sheets remain independent. The first personal batch with rows switches reports to Oura. |
| Layout | In a clean workbook, compare widths, title and header heights, wrapping, frozen rows and chart placement with the approved reference. The daily date column scrolls with the chart. Adjust a column width and section row height in the test workbook, then sync twice and verify both edits survive. |
| Formats | Check newest-first dates, readable period labels, integers for steps, calories and pulse, one decimal for hours, and local bedtime and wake times. Check conditional colors for stress boundaries, daytime heart rate, calories, deep sleep and daily cycle days. Quarterly and yearly cycle averages stay unshaded. |
| Charts | The latest 31 days and daily and weekly charts by year render in Sheets with the expected series colors, date labels, fixed −2…+2 bounds and gaps for missing observations. With synthetic cycle starts, check that pink and lavender bands meet where expected. Without starts, check that no cycle values or bands are invented. |
| Smooth transitions | Day view, daily-by-year and weekly-by-year charts stay smooth after a clean install and two refreshes. Lines pass through the original scores, stay within −2…+2, and break where a series has missing data. Compare chart colors, size and position with the approved reference. At normal zoom, check that real observation dates remain readable and interpolation adds no visible date labels. |
| First personal run | Start with a blank spreadsheet and a registered OAuth client. Record the first saved raw batch, the switch from sample to personal data across all reports and charts, and the next automatic update as history arrives. |
| Interrupted refresh | In a disposable workbook, interrupt report generation after a raw write, resume, and verify one row per day, current charts and one scheduled sync trigger. |
| Cycle corrections | Use synthetic starts. Check blank inputs, one start, a duplicate, and an edited historical start against daily cycle days, chart shading, and quarter/year averages. One start leaves average duration blank. |
| Scheduled refresh | One 30-minute trigger remains after enabling twice. A scheduled run completes while the workbook is closed. |
| Alerts | An injected failure appears in the run log and sends one sanitized notice to the configured private destination. Recovery and rerun are verified. |
| Publication | CI passes and screenshots are reviewed for personal values, file IDs, account details and credentials. |

Record the commit, test environment, expected and observed behavior, evidence, residual risk and release decision in the issue or fix PR. Keep live account evidence private. Use synthetic screenshots for public reproduction.

Link the automated test run and record a visual pass or fail for each chart page. Capture both a peak at the axis limit and a missing-data gap in the synthetic evidence. Repeat the check after refresh to catch rendering settings being overwritten.
