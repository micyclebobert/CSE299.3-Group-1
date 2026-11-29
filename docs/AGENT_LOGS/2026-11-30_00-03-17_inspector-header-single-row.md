Title: Put Inspector title and sub-tab strip on one row

Summary:
The bottom Inspector panel stacked its `.panel-title` and `#tab-strip` as two
separate flex rows, wasting vertical space in the fixed 150px panel.

`index.html` now wraps both in a `.panel-head` flex row, with scoped CSS that
removes the title/strip bottom borders and margins inside the header so the
"Inspector" label, collapse toggle, and State/Bloch Spheres/Debugger tabs share
a single line. Tab IDs and the existing tab-switching wiring are unchanged.

Verified in headless Chromium: title and tab strip share the same row centre
(y≈439.5), the panel height stays 150px, and switching to Bloch Spheres still
populates `#tab-bloch` with its canvas.