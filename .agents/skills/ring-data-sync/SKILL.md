---
name: ring-data-sync
description: Develop and verify Ring Data Sync installation, Oura imports, spreadsheet reports, and release evidence.
---

Read docs/setup.md for the owner approval flow and docs/release-checklist.md for acceptance. Use the existing prepublication-review skill before pushing public changes.

- Use a clean private workbook for install verification. Record the exact revision and test data source. Keep credentials, account identifiers, private links, logs containing payloads and private screenshots out of GitHub.
- Preserve the raw import and fictional example as adjacent, independent sheets. Verify all five report views and the four Year tracker calendars against the active source. Test missing values, zeros, duplicate dates, cycle boundaries and the example-to-live transition. Check the rendered trackers in Google Sheets after the report generation completes.
- Import newest first with resumable windows. Preserve the cursor on failure and check that blank months do not end discovery. Verify a real scheduled execution and report its result separately from trigger creation.
- For each issue record requirements, acceptance, result, evidence, remaining risks and release decision. A bug also needs steps, expected and actual behavior, root cause or hypothesis, originating issue and the fix PR. Comment with verification evidence before closing.
