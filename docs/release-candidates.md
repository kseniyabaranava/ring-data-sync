# Release candidates and QA sign-off

Track each candidate by immutable commit SHA. A new commit needs its own entry when it is selected for acceptance. Keep previous entries so changes and release decisions remain traceable.

## Oura personal sync · candidate log

| Candidate | Scope | Test results | Bugs and remaining risks | QA decision |
| --- | --- | --- | --- | --- |
| `bc72a30` · #26 | Initial setup and history candidate | [Test run 01](test-run.md) · 12 automated checks passed across Node and Python, publication scan passed, existing demo chart objects observed | Fresh personal install, complete cutover, scheduling and email pending | 🟠 **HOLD** |
| `f76f531` · #50 | Keep Sandbox separate and verify the personal cutover | [Test run 02 and RCA](test-run-cutover.md) · 28 automated tests passed, 4 live scenarios not run, [CI and publication scan passed](https://github.com/kseniyabaranava/ring-data-sync/actions/runs/46801400260) | #24 covered by automation. Live formulas, charts, OAuth, scheduling and email remain unverified. | 🟠 **HOLD** · #33 |

## Release outcome

**Status** · 🟠 **HOLD** · no release published  
**Acceptance** · #33  
**QA approval** · pending live acceptance against the final SHA

### Final sign-off record

- **Release** · version, tag, date and exact SHA
- **Included** · features and fixes, linked PRs and requirement IDs
- **Verification** · environment, tested SHA, totals by status, CI and dated test-run links
- **Defects** · discovered, fixed and retested, or deferred with impact, owner and follow-up
- **Remaining risks** · severity, mitigation and any explicit waiver
- **QA decision** · Approved or Hold, reviewer, date and evidence
- **Published release** · GitHub release link and post-release smoke result
