# Ring Data Sync

I wanted to keep years of Oura Ring history in a spreadsheet I could inspect and keep using when devices, apps, or export options changed. This is the Oura part of a broader personal tracking project. I started with one source so I could get the import, reporting and recovery right before adding more.

[Release v0.1.0](https://github.com/kseniyabaranava/ring-data-sync/releases/tag/v0.1.0) · [Preview the output](#preview-the-output) · [Run the demo](setup.md#try-the-demo-in-a-separate-spreadsheet)

## My role

I defined the scope and acceptance criteria, designed the reports, implemented the Apps Script integration, and ran the release checks. I used GitHub issues to connect requirements, defects, fixes and test evidence. The two acceptance runs covered a new installation and an upgrade to an existing workbook, since those users have different things to lose when an update goes wrong.

## What I chose and why

- **Google Sheets as the owner’s workspace.** The owner can inspect daily records, compare periods, and keep the spreadsheet under their own account. Apps Script handles regular polling without a server to maintain. Optional webhooks are documented separately.
- **Separate demo and personal installs.** In the demo, the raw tab shows what the Oura Sandbox returns, while the reports use five years of fictional data so people can explore longer trends. The personal install uses the owner’s OAuth application and switches reports to their Oura data after the first successful import with records.
- **A resumable initial import and smaller daily updates.** The history import saves its progress between date windows. Scheduled runs recheck recent days and update existing rows by date when Oura has late readings. Older corrections can be requested for a specific range.

The daily view keeps the readings behind the summaries visible. Weekly, monthly, quarterly and yearly views make it easier to compare periods. The Year tracker gives an at-a-glance view of sleep, activity, stress versus recovery, and cycles. Owners can enter confirmed cycle start dates manually.

## A defect that changed how I tested it

The demo originally selected the raw tab as soon as it contained rows. The reports looked credible, but they showed the short Sandbox range instead of the fictional history. I changed source selection to depend on the installation mode, added a regression test that checks both datasets after import and refresh, and verified the result with two real demo runs. The daily report retained 1,826 unique fictional dates. [Bug #51](https://github.com/kseniyabaranava/ring-data-sync/issues/51) · [Fix PR #54](https://github.com/kseniyabaranava/ring-data-sync/pull/54) · [Clean install #52](https://github.com/kseniyabaranava/ring-data-sync/issues/52)

## What I verified before release

The private run started with a blank spreadsheet and a new Oura app. It verified consent, the first personal import, samples from the reports, scheduled sync with the workbook closed, and email delivery and recovery. The upgrade run checked that two refreshes preserved rows, manually entered cycle starts, and owner-adjusted dimensions. On retest, the yearly cycle colors appeared after the report finished building.

The released revision passed CI on the version tag. The v0.1.0 retest excluded a full traversal back to November 2015. The initial tracker rendering observation remains documented. [Acceptance decision](https://github.com/kseniyabaranava/ring-data-sync/issues/33) · [Upgrade #53](https://github.com/kseniyabaranava/ring-data-sync/issues/53) · [Tracker observation #59](https://github.com/kseniyabaranava/ring-data-sync/issues/59)

## Preview the output

These are three rows from the fictional demo fixture. The workbook contains additional metrics and period summaries.

| Date | Steps | Activity score | Sleep (h) | Sleep score | Readiness |
| --- | ---: | ---: | ---: | ---: | ---: |
| 2026-12-31 | 9,685 | 84 | 7.5 | 79 | 85 |
| 2026-12-30 | 8,951 | 83 | 7.4 | 83 | 84 |
| 2026-12-29 | 7,488 | 78 | 7.3 | 77 | 82 |

[Setup guide](setup.md) · [Product brief](product-brief.md) · [Acceptance record](test-run.md)
