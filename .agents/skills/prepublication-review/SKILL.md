---
name: prepublication-review
description: Review Ring Data Sync before opening a PR, pushing, publishing GitHub Pages, or sharing a demo. Check Git history for private material and review data destinations, permissions, logs, and public assets.
---

# Review before publication

1. Run `python3 scripts/check_publication.py` from the repository root. It checks Git history, the index, and candidate working-tree files. Report the file, revision, and finding category. Keep secret values, personal measurements, and private URLs out of comments and logs.
2. Review the diff against the last intended public version. Trace any outbound request, redirect, storage, OAuth permission, sharing change, and log entry. The intended live flow is Oura OAuth and the official Oura API to the owner's bound Google spreadsheet. Tests and public examples use synthetic data.
3. Review all new screenshots and other assets for visible private data and metadata. Check that public documentation points to sanitized examples. If the scanner flags an asset that has passed manual review, add that specific path to its reviewed-assets list and record why in the review.
4. Run `node --test tests/*.test.cjs` and `git diff --check`. Treat a failed scan or an unresolved disclosure as a release issue. If data appears in reachable history, a deletion in the latest commit is insufficient. Report the history affected and get approval before rewriting it.
5. Summarize findings in severity order and say which checks ran. Confirm actual Apps Script consent and a scheduled run in Google before claiming live verification.
