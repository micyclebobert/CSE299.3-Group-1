Title: Fix false tab overflow in single-row Inspector header

Summary:
After moving the Inspector title and sub-tab strip onto one row, the strip was
shrink-to-fit (`flex: 0 1 auto`), so `browser-ui-tabs.js` `checkOverflow`
measured a ~187px strip and hid the Bloch/Debugger tabs behind the "…" menu even
though the panel had ample free space.

`index.html` now gives `.panel-head .tab-strip` `flex: 1 1 auto; min-width: 0`,
so the strip fills the remaining header width. Verified in headless Chromium:
strip clientWidth 653px, no `.tab-more`, all three tabs visible with their normal
display. Full test suite passes (1140 pass / 0 fail).