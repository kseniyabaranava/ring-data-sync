# Test run · 2 December 2026

Revision tested: `bc72a30` from PR #26.

| Check | Result |
| --- | --- |
| Node regression suite | 11 passed |
| Python webhook suite | 1 passed |
| Publication scan | Passed |
| Synthetic report data | 1,826 distinct dates across five years. The latest daily window contains 31 dates. |
| Google Sheets smoke check | Opened the weekly chart tab in the existing synthetic demo and confirmed the chart objects are present. |
| Fresh personal install, complete backfill switch, unattended refresh and email | Pending live acceptance of this revision. |

![A 31-day daily balance chart rendered from the synthetic fixture](evidence/daily-balance-synthetic.svg)

The chart is a preview rendered from the revision’s fictional data and scoring logic. It is separate from the Google Sheets smoke check. The public evidence includes only synthetic values and contains no account interface or private logs.

**Decision at the time of this run:** Live acceptance was pending. PR #26 has since merged. Use the [release checklist](release-checklist.md) for a fresh end-to-end run.

For the later automated source-cutover run and root-cause review, see [Test run 02](test-run-cutover.md).
