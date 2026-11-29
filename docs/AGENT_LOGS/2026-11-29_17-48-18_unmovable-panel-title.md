Title: Pin circuit editor panel title so it cannot scroll or zoom out of view

Summary:
- Added sticky positioning for the circuit editor panel title (#panel-main .panel-title) in index.html: position: sticky, top: 0, z-index: 20, background var(--simqc-background).
- The main circuit editor panel (#panel-main.panel.main) is a scroll container (overflow: auto); the sticky title now stays pinned at the top during panel scroll and remains visible when zoom/pan-induced overflow occurs.

