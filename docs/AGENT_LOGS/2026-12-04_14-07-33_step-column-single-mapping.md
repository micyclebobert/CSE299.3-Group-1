Title: Single step/column mapping for every "where am I" label

Summary:
Added src/ui/controller/stepColumnMap.js (pure: makeStepColumnMap, stepToBoundary, columnToStep, appliedColumn, stepLabel) and routed the playhead label, ruler highlight (last applied column), debug bar, status bar, breakpoint hit messages, Output pause messages, Find step, Verify, Explain, Insights scope, and Details column/summary cards through the controller's describeStep(). Labels read like "after column 3 (step 3/5)" or "inside column 3 (step 4/9)". Mirrored test covers an empty column plus a subcircuit box. Updated insightsSetup test that encoded the old "at step 2" wording.
