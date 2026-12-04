Title: Hide add-control buttons on fixed-count gates

Summary:
The Details panel offered "Add control" and "Add anti-control" on SWAP, but the placement check refuses any control add on SWAP, so those buttons always failed. The panel only locked gates with fixed controls (controls > 0), not SWAP (second target). Added `hasFixedControlCount(entry)` to `src/editor/gateCatalog.js` and used it in both `DetailsPanel.js` (locks the add/remove rows) and `AppControllerPlacement.js` (the refusal check), so the two rules cannot drift. Tests: `_gateCard.test.js` covers the helper and that SWAP gets no addable rows. Full suite 2335 pass, 0 fail; lint clean.
