Title: Put Bloch sub-tab selector on the "Bloch Sphere" heading row

Summary:
`src/ui/inspectorBlochView.js` stacked the "Bloch Sphere" title and the
Register/Qubit sub-tab strip as two rows. They are now wrapped in a single flex
`.panel-head`-style row (title + strip), with the strip margin removed, so the
sub-sub-tab buttons sit on the same line as the heading text.

Verified in headless Chromium: title and strip share the same row centre
(y≈460), with all three sub-tab buttons present. Full suite passes (1140/0).