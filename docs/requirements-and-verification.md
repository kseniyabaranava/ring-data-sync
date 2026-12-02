# Product requirements and release verification

Critical gates protect private data and the integrity of the main sync. High gates cover core usability and recovery. Medium checks cover secondary reporting and maintainability. Low checks cover optional polish. Record any waiver with its owner, impact and follow-up. Future features have their own acceptance criteria.

| ID | Priority | Requirement | How to verify | Issues |
| --- | --- | --- | --- | --- |
| RDS-01 | Critical | A user can connect their Oura account to a private Google Sheet. Credentials and personal records never appear in public artifacts. | Fresh install, both consent screens, successful private import, publication scan. | #20, #22 |
| RDS-02 | Critical | Import all available history, resume safely after interruption, keep one row per date and update reports as each personal batch arrives. | History, metrics and source tests; check two batches, compare raw/report dates, interrupt and resume. | #21, #30 |
| RDS-03 | High | Display five reports with the approved metric order and correct averages. Treat missing values and recorded zeros differently. | Metric and schema tests; compare five reports with synthetic reference data. | #24 |
| RDS-04 | High | All three chart types show readable dates and smooth lines within −2…+2, without filling gaps or changing observed scores. | Interpolation and chart tests; visual check after setup and two refreshes; synthetic evidence. | #29, #34 |
| RDS-05 | High | Automatically refresh the personal spreadsheet and send one private, sanitized notification when a sync fails. | Trigger and retry tests; run while Sheets is closed, inject a failure and confirm delivery and recovery. | #23 |
| RDS-06 | Medium | A new report uses the approved layout; later refreshes preserve manually adjusted column widths and section heights. | Layout and shading tests; compare dimensions, wrapping and formatting before and after two refreshes. | #31 |
| RDS-07 | Medium | Use confirmed cycle starts consistently in daily values, quarterly/yearly averages and chart bands. | Synthetic cycle and chart tests; blank, single, duplicate and edited starts. | #32 |
| RDS-08 | High | Optional webhooks accept only valid requests and support the documented receiver contract. | Python and Apps Script webhook tests; disposable live deployment when shipping webhook changes. | Existing webhook tests and setup guide |
| RDS-09 | Low | The demo instructions and public visuals match the version that users can install. | Publication scan; run the sample walkthrough and compare sanitized screenshots with the release. | #5, #20, #33 |

CI runs the JavaScript suite, Python receiver test and publication scan. Live Google Sheets, consent, email delivery and actual chart rendering are separate checks in the [release checklist](release-checklist.md). Record the commit SHA, result and evidence for each applicable requirement in #33 before the release decision.
