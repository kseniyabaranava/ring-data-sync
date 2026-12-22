# Product requirements and release verification

Critical gates protect private data and the integrity of the main sync. High gates cover core usability and recovery. Medium checks cover secondary reporting and maintainability. Low checks cover optional polish. Record any waiver with its owner, impact and follow-up. Future features have their own acceptance criteria.

| ID | Priority | Requirement | How to verify | Issues |
| --- | --- | --- | --- | --- |
| RDS-01 | Critical | A user can connect their Oura account to a private Google Sheet. Credentials and personal records never appear in public artifacts. | Fresh install, both consent screens, successful private import, publication scan. | #20, #22 |
| RDS-02 | Critical | Import all available history, resume safely after interruption, keep one row per date and update reports as each personal batch arrives. | [Pipeline regression](../tests/pipeline.test.cjs) plus history and metrics tests. Compare clean and recovered imports, then check raw/report parity in Sheets. | #21, #30 |
| RDS-03 | High | Display five reports with the approved metric order and correct averages. Treat missing values and recorded zeros differently. | Metric and schema tests; compare five reports with synthetic reference data. | #24 |
| RDS-04 | High | Year tracker renders four current-year calendars with one square per valid, populated date and the approved palette. | Tracker formula tests and visual parity after setup and two refreshes. | #52, #53 |
| RDS-05 | High | Automatically refresh the personal spreadsheet and send one private, sanitized notification when a sync fails. | Trigger and [pipeline alert tests](../tests/pipeline.test.cjs). Verify a closed-workbook poll and the full alert and recovery sequence in Sheets. | #23 |
| RDS-06 | Medium | A new report uses the approved layout; later refreshes preserve manually adjusted column widths and section heights. | Layout and shading tests; compare dimensions, wrapping and formatting before and after two refreshes. | #31 |
| RDS-07 | Medium | Use confirmed cycle starts consistently in daily values, quarterly/yearly averages and calendar bands. | Synthetic cycle and tracker tests; blank, single, duplicate and edited starts. | #32 |
| RDS-08 | High | Optional webhooks accept only valid requests and support the documented receiver contract. | Python and Apps Script webhook tests; disposable live deployment when shipping webhook changes. | Existing webhook tests and setup guide |
| RDS-09 | Low | The demo instructions and public visuals match the version that users can install. | Publication scan; run the sample walkthrough and compare sanitized screenshots with the release. | #5, #20, #33 |

CI runs the JavaScript suite, Python receiver test and publication scan. Live Google Sheets, consent, email delivery and actual chart rendering are separate checks in the [release checklist](release-checklist.md). Record the commit SHA, result and evidence for each applicable requirement in #33 before the release decision.

## Evidence for v0.1.0

See the [acceptance record](test-run.md) and [release decision #33](https://github.com/kseniyabaranava/ring-data-sync/issues/33) for revisions, environments and verification limits.

| Requirement | Release evidence | Outcome |
| --- | --- | --- |
| RDS-01 | [Clean install #52](https://github.com/kseniyabaranava/ring-data-sync/issues/52) | Fresh private installation, registration, consent and initial import passed. |
| RDS-02 | [History tests](../tests/history.test.cjs) and [#33](https://github.com/kseniyabaranava/ring-data-sync/issues/33) | Initial import, raw-to-report samples and repeat refresh passed. Full historical traversal was outside this retest. |
| RDS-03 | [Metrics tests](../tests/metrics.test.cjs) and [#33](https://github.com/kseniyabaranava/ring-data-sync/issues/33) | All five schemas, sampled metrics, and zero versus missing values checked. |
| RDS-04 | [Tracker tests](../tests/report-sources.test.cjs) and [upgrade #53](https://github.com/kseniyabaranava/ring-data-sync/issues/53) | Tracker visual retest passed after generation. The original rendering observation remains in #59. |
| RDS-05 | [Schedule tests](../tests/schedule.test.cjs) and [#33](https://github.com/kseniyabaranava/ring-data-sync/issues/33) | Closed-workbook polling, private delivery, duplicate suppression and recovery passed. |
| RDS-06 | [Upgrade #53](https://github.com/kseniyabaranava/ring-data-sync/issues/53) | Edited dimensions survived two refreshes. Vertical headings were verified in Google Sheets. |
| RDS-07 | [Cycle and layout evidence in #33](https://github.com/kseniyabaranava/ring-data-sync/issues/33) | Manual dates survived the upgrade. Live probes covered blank, single, duplicate and edited starts in quarterly and yearly averages. |
| RDS-08 | [Receiver tests](../tests/test_webhook.py) and [webhook sync tests](../tests/webhooks.test.cjs) | Local coverage. Live verification applies to optional webhook deployments. |
| RDS-09 | [Clean install #52](https://github.com/kseniyabaranava/ring-data-sync/issues/52) | Demo walkthrough passed twice with the two sources kept separate. |

### RDS-10 · Ongoing sync freshness (High)

The owner can distinguish a current scheduled sync, a successful run with no new records, a failed run, and a missing scheduled run using Sync Runs and Apps Script Executions. After completing history once, the owner can reconcile a recent complete date and an older closed period without starting a full backfill. Verify with the daily and monthly checks in the [setup guide](setup.md#6-check-that-the-sync-stays-current). Live status belongs to the tested candidate and account.

### RDS-06 · Approved workbook layout baseline

Use the owner-approved Google Sheets layout captured on 4 December 2026. Preserve each tab's order and visibility, column widths, row heights, frozen panes, merged ranges, content placement, header wording and line breaks, wrap mode, rotation, alignment, typography, number formats, fills, borders and conditional-format precedence. Keep tracker positions and sizes aligned with the approved version. Preserve the owner’s subsequent layout edits on an existing workbook refresh. Record any intentional change to the baseline before implementing it.

**22 December 2026 amendment for newly generated reports.** Allow 176 px for rotated metric headers, 106 px for Month view column A and 136 px for Sync Runs column H. Check that the full month label, longest heart rate heading and last report check label are readable. Leave previously initialized layouts and manual dimensions unchanged.

On a clean install and again after two refreshes of an existing workbook, compare each visible report tab, plus the visibility of helper tabs, with the baseline. Verify representative dimensions and visual states in Google Sheets. Compare stored numbers and formula display separately. In the annual tracker, verify that the current year is selected, days without records are blank, and the cycle calendar changes fill only when a new cycle starts. The daily cycle fill must leave existing metric colors readable. Quarterly and yearly cycle averages stay unshaded.

Record the candidate SHA, baseline date, differences and status in the acceptance run. Keep the private reference workbook, its file identifier and the exported snapshot out of public evidence. Use verified synthetic screenshots to document visual results.


## Backlog and verification links

Issues are the source for current status. Use the linked run to record the tested build and outcome.

| Requirement | Work item | Verification |
| --- | --- | --- |
| RDS-01, RDS-09 | [Owner onboarding](https://github.com/kseniyabaranava/ring-data-sync/issues/20) | [Clean install](https://github.com/kseniyabaranava/ring-data-sync/issues/52) |
| RDS-02, RDS-04 | [Sandbox source bug](https://github.com/kseniyabaranava/ring-data-sync/issues/51) and [fix](https://github.com/kseniyabaranava/ring-data-sync/pull/54) | [Pipeline regression](../tests/pipeline.test.cjs) and [live retest](https://github.com/kseniyabaranava/ring-data-sync/issues/52) |
| RDS-06, RDS-07 | [Layout regression](https://github.com/kseniyabaranava/ring-data-sync/issues/31) and [cycle inputs](https://github.com/kseniyabaranava/ring-data-sync/issues/32) | [Workbook upgrade](https://github.com/kseniyabaranava/ring-data-sync/issues/53) |
| RDS-05, RDS-10 | [Polling and alerts](https://github.com/kseniyabaranava/ring-data-sync/issues/23) | [Acceptance record](test-run.md) and [clean install](https://github.com/kseniyabaranava/ring-data-sync/issues/52) |
