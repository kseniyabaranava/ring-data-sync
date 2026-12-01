# Contributing to Ring Data Sync

1. Open a GitHub issue with the intended change and how to verify it. Use an existing issue when it already covers the work.
2. Create a branch from `main`. Include the issue number in its name, for example `issue-42-fix-date-filter`.
3. Run the tests and publication scan before opening the pull request. Follow the [prepublication review](.agents/skills/prepublication-review/SKILL.md) for private data, OAuth permissions, logs, and screenshots.
4. Open a pull request targeting `main`. Explain what changed and what you verified. Write `Closes #42` when the PR completes issue 42, or `Refs #42` when the issue should remain open.
5. Review the diff and checks, then merge through the pull request. Keep project changes traceable through issues and PRs.

```sh
node --test tests/*.test.cjs
python3 scripts/check_publication.py
```
