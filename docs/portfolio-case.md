# Portfolio case

I wanted a way to compare years of ring data in a spreadsheet I could keep using as devices and apps changed. The first daily export gave me a starting point. As the history grew, a timeout or interrupted refresh could leave the reports behind even when the import had written new rows.

I owned the scope, designed the reports, implemented the Apps Script integration and tested recovery. I chose Google Sheets as the owner’s workspace and split the setup into two paths. Anyone can run the demo with fictional reports. Owners connect their own Oura OAuth application for private sync.

## A defect that changed the acceptance criteria

A demo import wrote Sandbox rows to the raw tab, then selected that tab for the reports because it contained data. The result looked credible while showing the wrong dataset. The fix made the report source depend on the installation mode. A regression test runs the Sandbox import and refresh and checks both the raw tab and the report source. The live retest remains on the clean-install run. [Bug #51](https://github.com/kseniyabaranava/ring-data-sync/issues/51) · [Fix PR #54](https://github.com/kseniyabaranava/ring-data-sync/pull/54)

## What the evidence supports

A private run confirmed OAuth, full-history coverage, matching raw and daily dates, unattended polling and recovery after an alert. The next candidate still needs a walkthrough of the revised instructions and a workbook upgrade check. [Acceptance record](test-run.md)

[See a synthetic report preview](evidence/daily-balance-synthetic.svg) · [Run the demo](setup.md#try-the-demo-in-a-separate-spreadsheet) · [Read the product brief](product-brief.md)
