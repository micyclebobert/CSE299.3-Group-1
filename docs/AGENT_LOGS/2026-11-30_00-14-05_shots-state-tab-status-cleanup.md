Title: Scope Shots control to State tab and drop Ready status

Summary:
The Shots input/Sample button lived in the bottom Inspector panel outside the
tab panes, so it stayed visible on every sub-tab and sat below/over other
content. `index.html` now places the Shots field inside `#tab-state` directly
after `#inspector-content` (below the shot histogram). The status line is hidden
when empty (`.status:empty { display: none; }`).

The "Ready. Click a palette gate to place it on the canvas." message is no longer
set on reset/new circuit; `app-controller-structure.js` clears the status
instead, and the corresponding assertion in
`test/ui/app-controller-structure.test.js` now expects an empty status.

Verified in headless Chromium: Shots control is visible only in the State tab
(parent `#tab-state`), hidden on Bloch/Debugger, and the empty status line is not
displayed. Full suite passes (1140 pass / 0 fail).