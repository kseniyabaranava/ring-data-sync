# Product requirements and release verification

Critical gates protect private data and the integrity of the main sync. High gates cover core usability and recovery. Medium checks cover secondary reporting and maintainability. Low checks cover optional polish. Record any waiver with its owner, impact and follow-up. Future features have their own acceptance criteria.

| ID | Priority | Requirement | How to verify | Issues |
| --- | --- | --- | --- | --- |
| RDS-01 | Critical | A user can connect their Oura account to a private Google Sheet. Credentials and personal records never appear in public artifacts. | Fresh install, both consent screens, successful private import, publication scan. | #20, #22 |
| RDS-02 | Critical | Import all available history, resume safely after interruption, keep one row per date and update reports as each personal batch arrives. | [Pipeline regression](../tests/pipeline.test.cjs) plus history and metrics tests. Compare clean and recovered imports, then check raw/report parity in Sheets. | #21, #30 |
| RDS-03 | High | Display five reports with the approved metric order and correct averages. Treat missing values and recorded zeros differently. | Metric and schema tests; compare five reports with synthetic reference data. | #24 |
| RDS-04 | High | All three chart types show readable dates and smooth lines within −2…+2, without filling gaps or changing observed scores. | Interpolation and chart tests; visual check after setup and two refreshes; synthetic evidence. | #29, #34 |
| RDS-05 | High | Automatically refresh the personal spreadsheet and send one private, sanitized notification when a sync fails. | Trigger and [pipeline alert tests](../tests/pipeline.test.cjs). Verify a closed-workbook poll and the full alert and recovery sequence in Sheets. | #23 |
| RDS-06 | Medium | A new report uses the approved layout; later refreshes preserve manually adjusted column widths and section heights. | Layout and shading tests; compare dimensions, wrapping and formatting before and after two refreshes. | #31 |
| RDS-07 | Medium | Use confirmed cycle starts consistently in daily values, quarterly/yearly averages and chart bands. | Synthetic cycle and chart tests; blank, single, duplicate and edited starts. | #32 |
| RDS-08 | High | Optional webhooks accept only valid requests and support the documented receiver contract. | Python and Apps Script webhook tests; disposable live deployment when shipping webhook changes. | Existing webhook tests and setup guide |
| RDS-09 | Low | The demo instructions and public visuals match the version that users can install. | Publication scan; run the sample walkthrough and compare sanitized screenshots with the release. | #5, #20, #33 |

CI runs the JavaScript suite, Python receiver test and publication scan. Live Google Sheets, consent, email delivery and actual chart rendering are separate checks in the [release checklist](release-checklist.md). Record the commit SHA, result and evidence for each applicable requirement in #33 before the release decision.

## Evidence for the final candidate

See the [test run](test-run.md) for historical results and the later private acceptance outcome. Record the candidate SHA, CI run, live verification and residual risk in [#33](https://github.com/kseniyabaranava/ring-data-sync/issues/33). Carry forward earlier results only for the revision and environment they cover.

| Requirement | Evidence to attach | Current outcome |
| --- | --- | --- |
| RDS-01 | [Publication scan](../scripts/check_publication.py) and private OAuth checklist | Private OAuth verified. Revised guide walkthrough pending. |
| RDS-02 | [History tests](../tests/history.test.cjs) and private raw/report parity check | Private boundary, trigger stop and date parity verified. Synthetic recovery tests cover metric parity. |
| RDS-03 | [Metrics tests](../tests/metrics.test.cjs) and [report schema tests](../tests/report-sources.test.cjs) | Five report periods checked against a manual fixture. Live metric spot checks pending. |
| RDS-04 | [Chart tests](../tests/report-sources.test.cjs) and synthetic screenshots | Final visual review pending |
| RDS-05 | [Schedule tests](../tests/schedule.test.cjs), [alert tests](../tests/history.test.cjs) and delivery confirmation | Private polling, delivery and recovery verified. Full repeated-failure email sequence covered locally. |
| RDS-06 | [Layout tests](../tests/report-sources.test.cjs) and private layout comparison | Repeat-refresh visual review pending |
| RDS-07 | [Cycle tests](../tests/report-sources.test.cjs) and synthetic cycle evidence | Live cycle scenarios pending |
| RDS-08 | [Receiver tests](../tests/test_webhook.py) and [webhook sync tests](../tests/webhooks.test.cjs) | Local coverage; live check applies to webhook deployments |
| RDS-09 | [Publication scan](../scripts/check_publication.py) and synthetic demo walkthrough | Walkthrough of the revised onboarding pending. |


### RDS-10 · Ongoing sync freshness (High)

The owner can distinguish a current scheduled sync, a successful run with no new records, a failed run, and a missing scheduled run using Sync Runs and Apps Script Executions. After completing history once, the owner can reconcile a recent complete date and an older closed period without starting a full backfill. Verify with the daily and monthly checks in the [setup guide](setup.md#check-that-the-sync-stays-current). Live status belongs to the tested candidate and account.
