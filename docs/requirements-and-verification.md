# Product requirements and release verification

Critical gates protect private data and the integrity of the main sync. High gates cover core usability and recovery. Medium checks cover secondary reporting and maintainability. Low checks cover optional polish. Record any waiver with its owner, impact and follow-up. Future features have their own acceptance criteria.

| ID | Priority | Requirement | How to verify | Issues |
| --- | --- | --- | --- | --- |
| <a name="rds-01"></a>RDS-01 | Critical | A user can connect their Oura account to a private Google Sheet. Credentials and personal records never appear in public artifacts. | Fresh install, both consent screens, successful private import, publication scan. | #20, #22 |
| <a name="rds-02"></a>RDS-02 | Critical | Import all available history, resume safely after interruption, keep one row per date and update reports as each personal batch arrives. | History, metrics and source tests; check two batches, compare raw/report dates, interrupt and resume. | #21, #30 |
| <a name="rds-03"></a>RDS-03 | High | Display five reports with the approved metric order and correct averages. Treat missing values and recorded zeros differently. | Metric and schema tests; compare five reports with synthetic reference data. | #24 |
| <a name="rds-04"></a>RDS-04 | High | All three chart types show readable dates and smooth lines within −2…+2, without filling gaps or changing observed scores. | Interpolation and chart tests; visual check after setup and two refreshes; synthetic evidence. | #29, #34 |
| <a name="rds-05"></a>RDS-05 | High | Automatically refresh the personal spreadsheet and send one private, sanitized notification when a sync fails. | Trigger and retry tests; run while Sheets is closed, inject a failure and confirm delivery and recovery. | #23 |
| <a name="rds-06"></a>RDS-06 | Medium | A new report uses the approved layout; later refreshes preserve manually adjusted column widths and section heights. | Layout and shading tests; compare dimensions, wrapping and formatting before and after two refreshes. | #31 |
| <a name="rds-07"></a>RDS-07 | Medium | Use confirmed cycle starts consistently in daily values, quarterly/yearly averages and chart bands. | Synthetic cycle and chart tests; blank, single, duplicate and edited starts. | #32 |
| <a name="rds-08"></a>RDS-08 | High | Optional webhooks accept only valid requests and support the documented receiver contract. | Python and Apps Script webhook tests; disposable live deployment when shipping webhook changes. | Existing webhook tests and setup guide |
| <a name="rds-09"></a>RDS-09 | Low | The demo instructions and public visuals match the version that users can install. | Publication scan; run the sample walkthrough and compare sanitized screenshots with the release. | #5, #20, #33 |
| <a name="rds-10"></a>RDS-10 | Critical | Sandbox responses stay separate from the fictional demo reports. In a private workbook, the first nonempty personal import switches all reports and chart inputs to Oura. An empty or failed initial import retains the example. Repeating a batch does not duplicate dates. | [Source cutover tests](../tests/cutover.test.cjs) and a clean-workbook retest of all five reports and rendered charts. | #24, #33 |

Use a requirement ID and its link in each related issue, for example [RDS-10](#rds-10).

CI runs the JavaScript suite, Python receiver test and publication scan. Live Google Sheets, consent, email delivery and actual chart rendering are separate checks in the [release checklist](release-checklist.md). Record the commit SHA, result and evidence for each applicable requirement in #33 before the release decision.

## Evidence for the final candidate

The implementation is available in main. [Automated checks passed for `776bf274`](https://github.com/kseniyabaranava/ring-data-sync/actions/runs/46800490362); live acceptance remains pending.

Record the final tested commit, result, evidence URL and residual risk in [#33](https://github.com/kseniyabaranava/ring-data-sync/issues/33). An earlier run is evidence for its own commit; the latest live acceptance is pending.

| Requirement | Evidence to attach | Current outcome |
| --- | --- | --- |
| <a name="rds-01"></a>RDS-01 | [Publication scan](../scripts/check_publication.py) and private OAuth checklist | Final clean-install consent pending |
| <a name="rds-02"></a>RDS-02 | [History tests](../tests/history.test.cjs) and private raw/report parity check | Automatic catch-up and full cursor pending |
| <a name="rds-03"></a>RDS-03 | [Metrics tests](../tests/metrics.test.cjs) and [report schema tests](../tests/report-sources.test.cjs) | Final workbook comparison pending |
| <a name="rds-04"></a>RDS-04 | [Chart tests](../tests/report-sources.test.cjs) and synthetic screenshots | Final visual review pending |
| <a name="rds-05"></a>RDS-05 | [Schedule tests](../tests/schedule.test.cjs), [alert tests](../tests/history.test.cjs) and delivery confirmation | Live delivery and recovery pending |
| <a name="rds-06"></a>RDS-06 | [Layout tests](../tests/report-sources.test.cjs) and private layout comparison | Repeat-refresh visual review pending |
| <a name="rds-07"></a>RDS-07 | [Cycle tests](../tests/report-sources.test.cjs) and synthetic cycle evidence | Live cycle scenarios pending |
| <a name="rds-08"></a>RDS-08 | [Receiver tests](../tests/test_webhook.py) and [webhook sync tests](../tests/webhooks.test.cjs) | Local coverage; live check applies to webhook deployments |
| <a name="rds-09"></a>RDS-09 | [Publication scan](../scripts/check_publication.py) and synthetic demo walkthrough | Final walkthrough pending |
