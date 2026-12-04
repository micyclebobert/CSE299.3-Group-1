Title: UI/UX overhaul phase 2 step 2 - direct manipulation

Summary:
- True palette drag (new src/ui/sidebar/PaletteDrag.js) driving placementView's drag state machine; plain click still arms, Shift+click arms sticky (AppController setArmSticky/isArmSticky).
- Placed gates stay selected (placementView finishPlace uses selectGate + clearArmedEntry instead of clearSelection).
- Auto-assigned controls/target2 use the free rows nearest the target (new src/editor/freeRows.js, used by Interaction._placeGate and AppControllerPlacement._tryPlace).
- Control dot drag and Alt+click cycling (none -> control -> anti-control -> none) via new pure src/editor/controlEdit.js and AppController.cycleControl/moveControl.
- placementView.js is now the only canvas pointer state machine; BrowserUICanvas only renders ghost/drop feedback and zoom (pointerTo, setDropVisible, update).
- conflictCells wired: AppController.setConflictCells + notify payload; placementView sets them during drags.
- Tests added/updated for all of the above.
