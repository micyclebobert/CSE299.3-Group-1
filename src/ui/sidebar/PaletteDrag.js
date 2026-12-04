// =============================================================================
// src/ui/sidebar/PaletteDrag.js
// -----------------------------------------------------------------------------
// Turns a pointerdown + move on a palette gate button into a true drag. A press
// that never leaves the threshold stays a plain click (click-to-arm). DOM-only;
// the drag itself runs in placementView's state machine.
// =============================================================================

export const DRAG_THRESHOLD = 5;

export function PaletteDrag(paletteEl, app, placement, { doc = document, onArm = () => {} } = {}) {
  let press = null;
  let dragging = false;
  let swallowClick = false;

  const finish = () => {
    press = null;
    dragging = false;
  };

  paletteEl.addEventListener('pointerdown', (ev) => {
    swallowClick = false;
    if (ev.button !== undefined && ev.button !== 0) return;
    const btn = ev.target && typeof ev.target.closest === 'function' ? ev.target.closest('button[data-name]') : null;
    const entry = btn ? app.findEntry(btn.dataset.name) : null;
    press = entry ? { entry, x: ev.clientX, y: ev.clientY, sticky: ev.shiftKey === true } : null;
  });

  doc.addEventListener('pointermove', (ev) => {
    if (!press) return;
    if (!dragging) {
      if (Math.hypot(ev.clientX - press.x, ev.clientY - press.y) < DRAG_THRESHOLD) return;
      dragging = true;
      app.setSelectedEntry(press.entry);
      app.setArmSticky(press.sticky);
      placement.beginPaletteDrag(press.entry, ev.clientX, ev.clientY);
      onArm();
    }
    placement.movePaletteDrag(ev.clientX, ev.clientY);
  });

  doc.addEventListener('pointerup', (ev) => {
    if (!press) return;
    if (dragging) {
      swallowClick = true;
      placement.endPaletteDrag(ev.clientX, ev.clientY);
      onArm();
    }
    finish();
  });

  doc.addEventListener('pointercancel', () => {
    if (dragging) placement.cancel();
    finish();
  });

  // A drag that ends on a palette button must not also arm that button.
  paletteEl.addEventListener('click', (ev) => {
    if (!swallowClick) return;
    swallowClick = false;
    ev.stopImmediatePropagation();
    ev.stopPropagation();
  }, true);
}
