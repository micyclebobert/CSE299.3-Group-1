Title: Details panel uses 1-based column numbers

Summary:
Phase 4 review found the canvas ruler labels columns 1..N while the Details column card ("Column 2" for ruler 3) and gate card location ("column 0") used 0-based indices. Display now uses column + 1 in src/ui/details/columnCard.js and gateCard.js; tests in test/ui/details updated. Rows remain 0-based (q0..). Inspector leaf-deletion check passed with no exceptions.
