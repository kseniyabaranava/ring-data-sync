# Release evidence

| Check | Acceptance |
| --- | --- |
| Clean setup | Start with the owner’s public registration pages already available. From an empty spreadsheet, verify the redirect, app registration, both consent screens and the first successful import. Hosting and publishing the pages are owner prerequisites. |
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

## Workbook acceptance details

Use the [requirements matrix](requirements-and-verification.md) to connect each check to its priority and evidence. Treat local checks and live acceptance as separate results.

Run this checklist against one recorded commit. Use a disposable workbook for the clean install, a synthetic fixture for deterministic comparisons, and a private personal workbook for live OAuth and delivery evidence.

- [ ] **Setup and sources (RDS-01, RDS-02, RDS-09).** Follow the setup guide from an empty workbook. Validate the generated redirect, Google and Oura consent, permissions and first successful read. Check the normalized Sandbox rows on the raw tab, with the established header and plain body, independently from the five-year fictional example (Jan 2022–Dec 2026). Verify that the first successful personal batch with records switches every report and chart to Oura, with no future fictional dates or example values leaking into personal output.
- [ ] **History and repeat sync (RDS-02).** Reconcile earliest/latest raw and report dates and the history cursor in Sync Runs. Check the November 2015 request boundary, empty windows, recovery after interruption and idempotent reruns. Keep API coverage and earliest actual record as two separate results. Confirm older batches refresh the reports without user intervention.
- [ ] **Report contracts (RDS-03, RDS-06).** Check the exact column order against the automated schema on all five views. Activity begins with steps, total burn and activity score. Sleep includes score, total and deep hours, HRV and minimum/average sleep HR. Recovery includes readiness, stress and recovery hours, and daytime minimum/average/maximum pulse. Daily also has bedtime, wake time and cycle day. Check newest-first ordering, month labels such as Oct 2025 and quarter labels such as Q1 2025, including year boundaries. Compare zero vs. missing values and spot-check period averages. Check that obsolete data-coverage columns, Compare periods, stray tabs/intro bands, and chart-sized blank space above aggregate tables are absent.
- [ ] **Appearance across refreshes (RDS-04, RDS-06).** Compare widths, row heights, header bands with horizontal section labels and 90° metric labels, and compare wrapping with the approved weekly sheet and current workbook reference. Confirm the date column scrolls on Day view. Verify integer formats and one decimal for hours, conditional formatting in the first and later populated rows, and stress thresholds at 30, 60, 120 and 180 minutes in the agreed colors. Check total burn, sleep, recovery and daytime pulse styling. Make one deliberate width and section-height edit and confirm both survive two refreshes.
- [ ] **Three chart surfaces (RDS-04, RDS-07).** Day view uses the latest 31 dates, with one label per day. Daily-by-year and weekly-by-year charts stay in the same workbook, newest year first, with full-width year headings. Validate representative older years and the readiness series when qualifying data is present. Verify bounds, smooth transitions, gaps, readable labels, chart placement and consistent series colors on all three surfaces after setup and two refreshes. Monthly, quarterly and yearly summary tables start at the top without embedded charts.
- [ ] **Cycle (RDS-07).** Use confirmed starts in the private workbook or synthetic starts for public evidence. Verify blank, single, duplicate and edited starts, daily day-of-cycle styling, pink start/lavender possible PMS on the applicable charts without an unintended gap, and quarter/year average cycle length without conditional highlighting. Record manual entry as the supported flow for this release. Track any automated source separately in #32.
- [ ] **Operations and evidence (RDS-05, RDS-08, RDS-09).** Check the repeated trigger setup, closed-workbook scheduled sync, single sanitized private alert, visible sync status, and recovery. Confirm applicable CI and optional backend checks, then verify the version-tag workflow after tagging. Use synthetic evidence for public screenshots and exclude personal records, account details, private file identifiers, tokens and auth URLs.

Record PASS, FAIL, BLOCKED, NOT RUN or N/A per check, with an evidence link and any residual risk. If the run finds a regression, link its requirement and fix PR, add a focused regression test where applicable, and retest the affected checks plus the short end-to-end smoke test. Critical and High failures or blockers prevent release approval. Mark deferred optional work explicitly rather than treating it as passed.

## GitHub updates for every release

- Give each PR one focused scope and a `Primary issue: #…` link to the owning task, bug, or feature. Reference related issues separately. Include the commit under review and its CI evidence in the release record.
- Land each PR as one distinct squash commit whose message includes the PR number and primary issue. For dependent PRs, rebase or rebuild the next branch on the updated base, then confirm the review diff still contains only its own scope and rerun CI before merging.

- Before merge, verify the release candidate SHA and link its passing CI run. Link each fix PR to its requirement or bug and check that the issue is visible on the roadmap with the right parent, type, priority and status. Use GitHub's Blocked by / Blocking relationship for genuine ordering constraints. Use ordinary references for related work that can proceed independently.
- Update the acceptance issue and linked bugs with the observed result, public-safe evidence and remaining risk. Keep live checks that are pending visible, including the owner and the next verification step.
- After acceptance, merge in dependency order, tag the resulting main commit and verify the tag workflow. Link the release and its workflow run from the acceptance issue and the shipped work items.
- Close verified issues only after the release decision. Move unfinished work and deferred fixes to their actual roadmap status with a follow-up issue. Publish synthetic evidence only.


## Short live smoke test

Run this in a disposable Google Sheet at the candidate commit. Install from the guide, run the demo twice, inspect the run log, and check one known row and one plotted point with the synthetic fixture. Change a column width, refresh, and confirm the edit survives. For changes to OAuth, polling, or alerts, repeat the relevant checks in a separate private personal installation. Record a scheduled run with the workbook closed. For alerts, record failure, repeated failure without a duplicate email, success, and a new failure with a new email.

## Upgrade an existing workbook

Use an isolated workbook seeded with synthetic data from the previous supported revision. Record both SHAs. Before upgrade, edit one column width and one section row height, enter two synthetic cycle starts, and record the source data, chart count and representative plotted values. Replace the script files and manifest using the setup guide. Run two refreshes and compare the following against the baseline.

- Historical rows and manually entered cycle starts survive. A late correction changes the intended date only, with one row per date.
- All five views and the chart sources agree with the updated raw data. Check a representative plotted value on each chart surface.
- The edited width and section height survive. Verify the vertical labels and the shading on the corrected cycle.
- In an isolated private acceptance installation, confirm exactly one personal polling trigger and a new successful unattended run. Record this separately from the synthetic upgrade. Use only synthetic screenshots as public evidence.

## Test run and bug retest record

Record candidate SHA, environment, links to CI and private or synthetic evidence, totals by status, open bug IDs, residual risk, and the QA release decision. Preserve the first failure if a retry passes and investigate it as a possible flaky test.

For each fixed bug, add the requirement and fix PR, a concise root cause, the regression test or manual reproduction, expected and observed behavior, build SHA, environment, retest status, and remaining risk. Run the affected checks and short live smoke test before closing. A regression test should fail on the defective behavior and pass with the fix when both builds can be exercised safely.
