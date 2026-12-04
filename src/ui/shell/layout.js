import { PANEL_LEFT, PANEL_MAIN, PANEL_RIGHT, PANEL_BOTTOM } from './_panels.js';

const BREAKPOINT_MAX = 1100;
const COLLAPSED_SIZE = 28;
const LEGACY_BOTTOM_HEIGHT = 260; // the pre-adaptive default; treated as "not resized by the user"
const BOTTOM_MIN = 180;
const BOTTOM_DEFAULT_MIN = 220;
const BOTTOM_MAX_DEFAULT = 420;
const KEY_STEP = 16;
const KEY_STEP_BIG = 64;

// Default bottom panel height: ~40% of the app area, never below 220px nor a dominating slab
// (the editor keeps at least ~half of a short app area).
export function adaptiveBottomHeight(appHeight) {
  const wanted = Math.max(BOTTOM_DEFAULT_MIN, Math.min(BOTTOM_MAX_DEFAULT, Math.round(appHeight * 0.4)));
  return Math.max(BOTTOM_MIN, Math.min(wanted, Math.round(appHeight * 0.5)));
}

const SASH_HINT = (what) => `Drag to resize the ${what}. Arrow keys nudge it (Shift for bigger steps); Home and End jump to its limits`;
const setAttr = (el, name, value) => { if (el && typeof el.setAttribute === 'function') el.setAttribute(name, String(value)); };
const COLLAPSIBLE = new Set([PANEL_LEFT, PANEL_RIGHT, PANEL_BOTTOM]);

export function layout({ app, panelModel, renderInspector, onLayout }) {
  const narrowMQ = typeof window.matchMedia === 'function'
    ? window.matchMedia(`(max-width: ${BREAKPOINT_MAX}px)`)
    : { matches: false, addEventListener() {}, removeEventListener() {} };

  function viewportForApp() {
    const appEl = document.getElementById('app');
    const rect = appEl && typeof appEl.getBoundingClientRect === 'function' ? appEl.getBoundingClientRect() : {};
    const w = rect.width || 1200;
    const h = rect.height || 800;
    return { x: 0, y: 0, w, h };
  }

  // Wide <-> narrow: side panels and the bottom panel start closed on narrow screens (the editor gets the
  // space) and the wide-mode visibility comes back afterwards. Narrow toggles are never autosaved.
  let narrow = false;
  let wideVisibility = null;
  const REGIONS = [PANEL_LEFT, PANEL_RIGHT, PANEL_BOTTOM];

  function syncMode() {
    if (narrowMQ.matches === narrow) return;
    narrow = narrowMQ.matches;
    if (narrow) {
      wideVisibility = {};
      for (const id of REGIONS) {
        const region = panelModel.getRegion(id);
        wideVisibility[id] = region ? region.visible : true;
        if (region && typeof panelModel.setVisible === 'function') panelModel.setVisible(id, false);
      }
    } else if (wideVisibility) {
      for (const id of REGIONS) {
        if (panelModel.getRegion(id) && typeof panelModel.setVisible === 'function') panelModel.setVisible(id, wideVisibility[id]);
      }
      wideVisibility = null;
    }
  }

  // One-shot per layout: a bottom height still at the old fixed default becomes the adaptive default.
  function adaptBottom(vp) {
    const region = panelModel.getRegion(PANEL_BOTTOM);
    if (!region || region.rect.h !== LEGACY_BOTTOM_HEIGHT || typeof panelModel.resizeRegion !== 'function') return;
    panelModel.resizeRegion(PANEL_BOTTOM, { height: adaptiveBottomHeight(vp.h) });
  }

  function applyLayout() {
    const appEl = document.getElementById('app');
    if (!appEl) return;
    syncMode();
    const vp = viewportForApp();
    if (narrow) {
      const bottomRegion = panelModel.getRegion(PANEL_BOTTOM);
      const open = bottomRegion && bottomRegion.visible;
      const bottomH = open ? Math.max(BOTTOM_MIN, Math.min(bottomRegion.rect.h, Math.round(vp.h * 0.35))) : COLLAPSED_SIZE;
      appEl.style.gridTemplateColumns = '';
      appEl.style.gridTemplateRows = `1fr ${bottomH}px`;
      setAttr(appEl, 'data-narrow', '');
    } else {
      adaptBottom(vp);
      if (typeof appEl.removeAttribute === 'function') appEl.removeAttribute('data-narrow');
      const layout = panelModel.applyLayoutRects(vp);
      const leftRegion = panelModel.getRegion(PANEL_LEFT);
      const rightRegion = panelModel.getRegion(PANEL_RIGHT);
      const bottomRegion = panelModel.getRegion(PANEL_BOTTOM);
      const leftW = (leftRegion && leftRegion.visible) ? layout.leftW : COLLAPSED_SIZE;
      const rightW = (rightRegion && rightRegion.visible) ? layout.rightW : COLLAPSED_SIZE;
      const bottomH = (bottomRegion && bottomRegion.visible) ? layout.bottomH : COLLAPSED_SIZE;
      const mainW = Math.max(0, vp.w - leftW - rightW);
      const mainH = Math.max(0, vp.h - bottomH);
      appEl.style.gridTemplateColumns = `${leftW}px ${mainW > 0 ? '1fr' : '0px'} ${rightW}px`;
      appEl.style.gridTemplateRows = `${mainH > 0 ? '1fr' : '0px'} ${bottomH}px`;
    }
    for (const id of [PANEL_LEFT, PANEL_MAIN, PANEL_RIGHT, PANEL_BOTTOM]) {
      const panel = document.getElementById('panel-' + id);
      const region = panelModel.getRegion(id);
      if (panel && region) {
        panel.style.display = narrow && !region.visible && (id === PANEL_LEFT || id === PANEL_RIGHT) ? 'none' : 'flex';
        if (region.visible || !COLLAPSIBLE.has(id)) {
          panel.classList.remove('collapsed');
        } else {
          panel.classList.add('collapsed');
        }
        for (const btn of document.querySelectorAll('button[data-toggle="' + id + '"]')) btn.classList.toggle('selected', region.visible);
      }
    }
    app.draw();
    positionResizeHandles();
    if (typeof onLayout === 'function' && !narrow) onLayout();
  }

  function positionResizeHandles() {
    const isNarrow = narrow;
    const leftRegion = panelModel.getRegion(PANEL_LEFT);
    const rightRegion = panelModel.getRegion(PANEL_RIGHT);
    const bottomRegion = panelModel.getRegion(PANEL_BOTTOM);
    const leftW = (leftRegion && leftRegion.visible) ? leftRegion.rect.w : COLLAPSED_SIZE;
    const rightW = (rightRegion && rightRegion.visible) ? rightRegion.rect.w : COLLAPSED_SIZE;
    const bottomH = (bottomRegion && bottomRegion.visible) ? bottomRegion.rect.h : COLLAPSED_SIZE;

    const lh = document.getElementById('resize-left-main');
    if (lh) {
      lh.style.left = (leftW > 0) ? leftW + 'px' : '0px';
      lh.style.top = '0';
      lh.style.bottom = bottomH + 'px';
      lh.style.display = (!isNarrow && leftW > COLLAPSED_SIZE) ? '' : 'none';
      setAttr(lh, 'aria-valuenow', Math.round(leftW));
    }
    const rh = document.getElementById('resize-main-right');
    if (rh) {
      rh.style.right = (rightW > 0) ? rightW + 'px' : '0px';
      rh.style.top = '0';
      rh.style.bottom = bottomH + 'px';
      rh.style.display = (!isNarrow && rightW > COLLAPSED_SIZE) ? '' : 'none';
      setAttr(rh, 'aria-valuenow', Math.round(rightW));
    }
    const bh = document.getElementById('resize-main-bottom');
    if (bh) {
      bh.style.bottom = (bottomH > 0) ? bottomH + 'px' : '0px';
      bh.style.left = '0';
      bh.style.right = '0';
      bh.style.display = (!isNarrow && bottomH > COLLAPSED_SIZE) ? '' : 'none';
      setAttr(bh, 'aria-valuenow', Math.round(bottomH));
    }
  }

  // One drag-to-resize binding per splitter. Capture is taken on pointerdown and released
  // with the same pointer id, so unrelated clicks never touch pointer capture.
  function bindResize(handleId, { regionId, axis, dimension, direction, min, max, fallback, label, hint }) {
    const handle = document.getElementById(handleId);
    if (!handle) return;
    setAttr(handle, 'aria-label', label);
    setAttr(handle, 'title', hint);
    setAttr(handle, 'aria-valuemin', min);
    setAttr(handle, 'aria-valuemax', max);
    const current = () => { const region = panelModel.getRegion(regionId); return region ? region.rect[sizeKey] : fallback; };
    const setSize = (value) => {
      panelModel.resizeRegion(regionId, { [dimension]: Math.max(min, Math.min(max, value)) });
      applyLayout();
      renderInspector();
    };
    const sizeKey = dimension === 'width' ? 'w' : 'h';
    const coord = (ev) => (axis === 'x' ? ev.clientX : ev.clientY);
    const grow = axis === 'x' ? { ArrowRight: 1, ArrowLeft: -1 } : { ArrowDown: 1, ArrowUp: -1 };
    let drag = null;
    // Arrow keys move the splitter along its axis (Shift = bigger steps); Home/End jump to the limits.
    handle.addEventListener('keydown', (ev) => {
      const sign = grow[ev.key];
      if (sign === undefined && ev.key !== 'Home' && ev.key !== 'End') return;
      if (typeof ev.preventDefault === 'function') ev.preventDefault();
      if (ev.key === 'Home') setSize(min);
      else if (ev.key === 'End') setSize(max);
      else setSize(current() + direction * sign * (ev.shiftKey ? KEY_STEP_BIG : KEY_STEP));
    });
    handle.addEventListener('pointerdown', (ev) => {
      const region = panelModel.getRegion(regionId);
      drag = { pointerId: ev.pointerId, start: coord(ev), size: region ? region.rect[sizeKey] : fallback };
      handle.setPointerCapture(ev.pointerId);
      if (handle.classList && typeof handle.classList.add === 'function') handle.classList.add('dragging');
    });
    window.addEventListener('pointermove', (ev) => {
      if (!drag || ev.pointerId !== drag.pointerId) return;
      setSize(drag.size + direction * (coord(ev) - drag.start));
    });
    const end = (ev) => {
      if (!drag || ev.pointerId !== drag.pointerId) return;
      if (typeof handle.hasPointerCapture === 'function' && handle.hasPointerCapture(drag.pointerId)) {
        handle.releasePointerCapture(drag.pointerId);
      }
      if (handle.classList && typeof handle.classList.remove === 'function') handle.classList.remove('dragging');
      drag = null;
    };
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  }

  bindResize('resize-left-main', { regionId: 'left', axis: 'x', dimension: 'width', direction: 1, min: 120, max: 500, fallback: 260, label: 'Resize side bar', hint: SASH_HINT('side bar') });
  bindResize('resize-main-right', { regionId: 'right', axis: 'x', dimension: 'width', direction: -1, min: 120, max: 500, fallback: 260, label: 'Resize details panel', hint: SASH_HINT('details panel') });
  bindResize('resize-main-bottom', { regionId: 'bottom', axis: 'y', dimension: 'height', direction: -1, min: 80, max: 520, fallback: 260, label: 'Resize bottom panel', hint: SASH_HINT('bottom panel') });

  // Narrow screens: a drawer closes when the editor is used (so an armed gate can be placed right away).
  const editorBody = document.getElementById('editor-body');
  if (editorBody && typeof editorBody.addEventListener === 'function') {
    editorBody.addEventListener('pointerdown', () => {
      if (!narrow) return;
      let changed = false;
      for (const id of [PANEL_LEFT, PANEL_RIGHT]) {
        const region = panelModel.getRegion(id);
        if (region && region.visible && typeof panelModel.setVisible === 'function') { panelModel.setVisible(id, false); changed = true; }
      }
      if (changed) applyLayout();
    });
  }

  window.addEventListener('resize', () => { applyLayout(); });
  narrowMQ.addEventListener('change', () => { applyLayout(); });

  return { applyLayout, isNarrow: () => narrow };
}
