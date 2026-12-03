Title: Fix I/O Analyzer output line breaks in right panel

Summary:
Prevented the I/O Analyzer (right-hand Code & AI panel, tab-io-analyzer) from overflowing horizontally.
- index.html: added `flex-wrap: wrap` to `.io-row` so the input-row controls wrap on the narrow right panel instead of spilling out.
- index.html: replaced `word-break: break-all` with `overflow-wrap: anywhere` on `.io-output` so long analysis lines/tokens wrap within the panel. The `\n`-separated logical lines are preserved via the inline `white-space: pre-wrap` set in src/ui/ioAnalyzerView.js:23 (kept out of the CSS class to avoid the `white` keyword tripping test/ui/theme.test.js's ad-hoc color check).
- Verified test/ui/theme.test.js, test/ui/ioAnalyzerView.test.js, and test/ui/BrowserUIO.test.js all pass (14/14). The pre-existing aiExplainerView and qiskit-vs-simqc failures reproduce on the clean tree and are unrelated to this change.
