Title: `_` prefix exemption; remove unused facade exports

Summary:
Added a CONVENTIONS.md rule: files starting with `_` need no export matching their filename. Removed the 55 unused filename-matching facade/alias exports (frozen facade objects, `export { x as name }` aliases, the `Evaluator` static class) plus declarations that became dead (e.g. `basisLabel`, an unused `ketLabel` import). Renamed those 55 source files and their mirrored tests to `_name.js` / `_name.test.js` with a script that rewrote importers, header comments, string paths and canonical docs; fixed one source-text assertion in `_inspectorHistogramView.test.js`. `npm run lint` and `npm test` pass (2196 pass, 0 fail, 9 skipped).
