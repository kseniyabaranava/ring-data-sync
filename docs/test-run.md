# Acceptance record

## v0.1.0 · 4 December 2026

**Decision:** Passed in the agreed release scope. Candidate `c7e46f3` from PR #57 was merged as `3afb66f`. [Release v0.1.0](https://github.com/kseniyabaranava/ring-data-sync/releases/tag/v0.1.0) · [Tag CI](https://github.com/kseniyabaranava/ring-data-sync/actions/runs/47249644667)

| Check | Result | Evidence |
| --- | --- | --- |
| Sandbox demo | Pass | Two successful runs kept raw Sandbox rows distinct from the 1,826 unique fictional dates in the reports. [#52](https://github.com/kseniyabaranava/ring-data-sync/issues/52) |
| New personal installation | Pass | Registration, OAuth, initial real-data import and the switch to personal reports completed. Five dates and six metrics per date matched the raw source. [#33](https://github.com/kseniyabaranava/ring-data-sync/issues/33) |
| Existing workbook upgrade | Pass on retest | Two rebuilds preserved the raw rows, edited dimensions and manual cycle starts. The fresh visual retest showed alternating cycle colors after the tracker finished building. [#53](https://github.com/kseniyabaranava/ring-data-sync/issues/53) |
| Scheduled refresh and private alerts | Pass | The regular trigger logged OK with the workbook closed. A controlled failure sent a private email, repeated failure was suppressed, and a new failure sent an email after recovery. [#33](https://github.com/kseniyabaranava/ring-data-sync/issues/33) |
| Full historical traversal | Outside this retest | The initial personal import passed. An earlier revision reached the configured boundary. Full traversal was intentionally stopped on this candidate. |
| Live webhook delivery | Outside the standard release flow | The optional deployment has local coverage. It requires its own live acceptance. [Webhook guide](webhooks.md) |

A long history batch can contend with polling. The original white-calendar observation did not recur after generation in the fresh upgrade retest. [Tracker observation #59](https://github.com/kseniyabaranava/ring-data-sync/issues/59)

<details>
<summary>Historical evidence from earlier revisions</summary>

### Test run · 2 December 2026

Revision tested: `bc72a30` from PR #26.

| Check | Result |
| --- | --- |
| Node regression suite | 11 passed |
| Python webhook suite | 1 passed |
| Publication scan | Passed |
| Synthetic report data | 1,826 distinct dates across five years. The latest daily window contains 31 dates. |
| Google Sheets smoke check | Opened the weekly chart tab in the existing synthetic demo and confirmed the chart objects are present. |
| Fresh personal install, complete backfill switch, unattended refresh and email | Pending live acceptance of this revision. |

**Decision at the time of this run:** Live acceptance was pending. PR #26 has since merged. Use the [release checklist](release-checklist.md) for a fresh end-to-end run.


## Follow-up · private acceptance

The later private acceptance run reached the configured history boundary with no gaps between successful import windows. Apps Script showed that the history trigger stopped and the personal polling trigger remained active. Raw data and both daily views had matching unique dates. The weekly, monthly, quarterly, and yearly reports populated. The workbook identified raw Oura data as the active source, and all 11 expected charts were present. Scheduled polling and recovery after an intentional failure were verified, including the alert email.

**Follow-up coverage.** The log showed recoverable heart-rate pagination errors. Visual chart rendering and individual plotted values remain to be checked. The public record uses only sanitized findings. [Acceptance issue #33](https://github.com/kseniyabaranava/ring-data-sync/issues/33)

The dated chart observations apply to those revisions. v0.1.0 uses the Year tracker.

</details>

## Repeating the source cutover check

Run `node --test tests/cutover.test.cjs` for the simulated sync, manual refresh and tracker worker. The fixture uses different dates for Sandbox and example rows. It checks all five periods after the first populated personal batch and a repeat import. Empty and failed imports must leave the example reports intact.

For each candidate, record the tested commit and results separately. The [workbook checklist](release-checklist.md) covers formula evaluation, rendered calendars, formatting after two refreshes and scheduled delivery.
