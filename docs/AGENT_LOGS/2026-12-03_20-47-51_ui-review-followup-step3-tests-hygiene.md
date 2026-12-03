Title: UI review follow-up Step 3 — tests and hygiene

Summary:
- Restored the placement cases lost with the kebab test twin as test/ui/AppControllerPlacementCells.test.js (snap geometry via gridGeometry, occupied row, insufficient free rows, out-of-range cells, append at length); the old hard-coded 80/48 geometry was not reintroduced.
- Play-until-breakpoint test polls instead of a fixed 1 s sleep.
- main.test.js now really checks that panelModel/history/interaction/cache differ between createShell() calls.
- Removed the dead tab-* keydown loop in browserApp.js (and its unused PANEL_* import); debugger status says "Rewound"; runToBreakpoint no longer reports a hit twice; stale kebab-file references fixed in test headers and docs/STUDY_GUIDE.md.
- Left as is: limits.evaluate stderr advisory (CLI diagnostic), `text-wrap: nowrap` (the theme test forbids the word "white" in index.html), and the alias exports documented in docs/NamingIssues.md (user decision pending).
Verification: lint clean (202 files); npm test 1218 pass, 0 fail, 22 skipped.
