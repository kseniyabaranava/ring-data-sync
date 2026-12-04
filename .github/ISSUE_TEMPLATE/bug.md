---
name: Bug report
about: Report unexpected behavior in Ring Data Sync
labels: bug
---

## Requirements
Link the affected [requirement ID](https://github.com/kseniyabaranava/ring-data-sync/blob/main/docs/requirements-and-verification.md) and note any requirement change.

## Affected version and parent issue
Commit or version:
Parent task or feature: #…

## Reproduction
1.
2.

## Expected and actual behavior

## Impact and verification
Describe who is affected, whether this is a regression, and what would confirm the fix.

Use synthetic data and redact credentials, authorization links, private worksheet IDs, and personal records. Report security vulnerabilities privately through **Security and quality**.

## Before closing

Post a retest comment on this issue with the fix PR and commit, environment and data mode, and each scenario's status (Passed, Failed, Blocked, or Not run). Link the automated regression or record why a manual check is needed. Include sanitized evidence, remaining risks, and the closure or release decision.

Copy and fill in this example in the retest comment:

```markdown
### Retest · YYYY-MM-DD

- **Fix** · PR and tested commit
- **Environment** · Browser or CI, data mode, and relevant configuration
- **Evidence** · Sanitized screenshots, CI run, or test links

| Status | Scenario | Result |
| --- | --- | --- |
| 🟢 **Passed** | | |
| 🔴 **Failed** | | |
| 🟠 **Blocked** | | |
| ⚪ **Not run** | | |

- **Regression coverage** · Automated test link or reason a manual check is needed
- **Remaining risks** ·
- **Decision** · Close, reopen, or hold for release acceptance
```
