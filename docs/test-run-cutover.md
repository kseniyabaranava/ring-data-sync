# Test run 02 · Source cutover and regression review

**Run date:** 2 December 2026  
**Baseline:** `213b565` on main. The candidate is the patch linked from this report's PR.  
**Environment:** Local Node and Python, mocked Apps Script services and synthetic data. Live Google Sheets acceptance is tracked in #33.

| Suite | Passed | Failed | Blocked | Not run |
| --- | ---: | ---: | ---: | ---: |
| Source cutover | 2 | 0 | 0 | 0 |
| History and failure alerts | 6 | 0 | 0 | 0 |
| Normalization, dates and aggregation | 6 | 0 | 0 | 0 |
| Report layout, chart data and chart worker | 11 | 0 | 0 | 0 |
| Apps Script scheduling and webhooks | 2 | 0 | 0 | 0 |
| Python webhook | 1 | 0 | 0 | 0 |
| Live acceptance scenarios listed below | 0 | 0 | 0 | 4 |
| **Total** | **28** | **0** | **0** | **4** |

## Root cause and regression coverage

| Finding | Cause or evidence | Correction and automated check |
| --- | --- | --- |
| #24 · Sandbox records appeared in demo reports | Both sync and manual report refresh decided the active source from the presence of raw records alone. The older test passed the source directly to the report builder, bypassing that decision. | Make source selection mode-aware in both entry points. Run the sync and chart worker with distinct Sandbox and example dates, then repeat with manual refresh. |
| #24 · Fictional dates or charts remained during personal setup | Reports and charts are written in separate executions. An empty import has no personal observations to publish. A successful data fetch alone does not establish that the chart worker has completed. | Verify that an empty import leaves example data active, a failed fetch leaves the report intact, and the first nonempty batch replaces all five backing reports and the chart input. Retry the same batch and check date uniqueness. Finalization now verifies every displayed daily date against the selected source. |
| #29 · Smoothed lines clipped at the score limits | Curve overshoot can exceed the axis range between source points. | Bounded interpolation from #34. Existing automated checks cover score limits, missing dates and cycle shading. Sheets rendering remains a live check. |
| #31 · Refresh affected manually adjusted layout | Report initialization and subsequent rebuilds had to be distinguished to preserve owner edits. | Existing layout regressions check initial dimensions, header rotation and behavior on repeat refresh. Verify widths and heights in Sheets. |
| #30 and #25 · Reports lagged during backfill and chart generation | Backfill, table rebuild and chart rendering contend for Apps Script execution time and locks. | Existing history and chart worker tests cover yielding, retaining the cursor and retrying an interrupted chart build. Verify unattended catch-up in Sheets. |
| #22 · First import stopped during setup | The recorded rerun succeeded after setting the spreadsheet time zone and repeating setup steps. The earlier failure does not establish a single cause for every OAuth or permission error. | Setup documents the time zone and consent steps. Live OAuth and first import remain acceptance checks. |

## Live scenarios still to run

- **Not run** — Blank private workbook, Google and Oura consent, empty or failed attempt, first nonempty batch and repeat import. Compare all report tabs and charts with the selected source.
- **Not run** — Run history through empty windows, verify earliest returned date and automatic report catch-up.
- **Not run** — Inspect chart gaps, score limits, cycle bands and date labels in Sheets. Verify vertical headers, highlighting, and owner-adjusted widths and heights after two refreshes.
- **Not run** — Close the workbook, observe scheduled sync, verify private failure email and recovery.

**Release decision:** HOLD for live acceptance (#33). The simulated run covers dispatch, aggregation and chart inputs. Google Sheets formula evaluation, chart rendering, OAuth and trigger delivery need live evidence.
