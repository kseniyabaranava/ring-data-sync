# Acceptance record

## Test run · 2 December 2026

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


## Follow-up · private acceptance

The later private acceptance run reached the configured history boundary with no gaps between successful import windows. Apps Script showed that the history trigger stopped and the personal polling trigger remained active. Raw data and both daily views had matching unique dates. The weekly, monthly, quarterly, and yearly reports populated. The workbook identified raw Oura data as the active source, and all 11 expected charts were present. Scheduled polling and recovery after an intentional failure were verified, including the alert email.

**Follow-up coverage.** The log showed recoverable heart-rate pagination errors. Visual chart rendering and individual plotted values remain to be checked. The public record uses only sanitized findings. [Acceptance issue #33](https://github.com/kseniyabaranava/ring-data-sync/issues/33)


## Workbook baseline decision · 4 December 2026

The owner selected the 4 December workbook as the release target. Year tracker supersedes the earlier chart views. The historical chart evidence above remains evidence for its own revision. Candidate checks cover the tracker, daily cycle colors, source parity, and preservation of the approved workbook layout.

## Next candidate

| Scope | Status | Evidence or limitation |
| --- | --- | --- |
| Clean setup with the revised guide | Not run | [Test run #52](https://github.com/kseniyabaranava/ring-data-sync/issues/52). Requires a blank workbook and owner-managed application pages. |
| Existing workbook upgrade | Not run | [Test run #53](https://github.com/kseniyabaranava/ring-data-sync/issues/53). Compare against the approved layout after two refreshes. |
| Latest workbook layout and current-year tracker in a fresh install | Not run | The separate sample establishes the design baseline. Live parity with the generator remains open. |
| Live webhook delivery | Not run | Applies to a candidate that ships webhook changes. |
