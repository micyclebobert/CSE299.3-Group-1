import { PANEL_LEFT, PANEL_MAIN, PANEL_RIGHT, PANEL_BOTTOM } from './panels.js';

const BREAKPOINT_MAX = 900;
const COLLAPSED_SIZE = 28;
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

  function applyLayout() {
    const appEl = document.getElementById('app');
    if (!appEl) return;
    const vp = viewportForApp();
    const isNarrow = narrowMQ.matches;
    if (isNarrow) {
      appEl.style.gridTemplateColumns = '';
      appEl.style.gridTemplateRows = '';
    } else {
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
        panel.style.display = 'flex';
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
    if (typeof onLayout === 'function') onLayout();
  }

  function positionResizeHandles() {
    const isNarrow = narrowMQ.matches;
    const leftRegion = panelModel.getRegion(PANEL_LEFT);
    const rightRegion = panelModel.getRegion(PANEL_RIGHT);
    const bottomRegion = panelModel.getRegion(PANEL_BOTTOM);
    const leftW = (leftRegion && leftRegion.visible) ? leftRegion.rect.w : COLLAPSED_SIZE;
    const rightW = (rightRegion && rightRegion.visible) ? rightRegion.rect.w : COLLAPSED_SIZE;
    const bottomH = (bottomRegion && bottomRegion.visible) ? bottomRegion.rect.h : COLLAPSED_SIZE;

    const lh = document.getElementById('resize-left-main');
    if (lh) {
      lh.style.left = (leftW > 0) ? leftW + 'px' : '-4px';
      lh.style.top = '0';
      lh.style.bottom = bottomH + 'px';
      lh.style.display = (!isNarrow && leftW > COLLAPSED_SIZE) ? '' : 'none';
    }
    const rh = document.getElementById('resize-main-right');
    if (rh) {
      rh.style.right = (rightW > 0) ? rightW + 'px' : '-4px';
      rh.style.top = '0';
      rh.style.bottom = bottomH + 'px';
      rh.style.display = (!isNarrow && rightW > COLLAPSED_SIZE) ? '' : 'none';
    }
    const bh = document.getElementById('resize-main-bottom');
    if (bh) {
      bh.style.bottom = (bottomH > 0) ? bottomH + 'px' : '-4px';
      bh.style.left = '0';
      bh.style.right = '0';
      bh.style.display = (!isNarrow && bottomH > COLLAPSED_SIZE) ? '' : 'none';
    }
  }

  // One drag-to-resize binding per splitter. Capture is taken on pointerdown and released
  // with the same pointer id, so unrelated clicks never touch pointer capture.
  function bindResize(handleId, { regionId, axis, dimension, direction, min, max, fallback }) {
    const handle = document.getElementById(handleId);
    if (!handle) return;
    const sizeKey = dimension === 'width' ? 'w' : 'h';
    const coord = (ev) => (axis === 'x' ? ev.clientX : ev.clientY);
    let drag = null;
    handle.addEventListener('pointerdown', (ev) => {
      const region = panelModel.getRegion(regionId);
      drag = { pointerId: ev.pointerId, start: coord(ev), size: region ? region.rect[sizeKey] : fallback };
      handle.setPointerCapture(ev.pointerId);
    });
    window.addEventListener('pointermove', (ev) => {
      if (!drag || ev.pointerId !== drag.pointerId) return;
      const next = Math.max(min, Math.min(max, drag.size + direction * (coord(ev) - drag.start)));
      panelModel.resizeRegion(regionId, { [dimension]: next });
      applyLayout();
      renderInspector();
    });
    const end = (ev) => {
      if (!drag || ev.pointerId !== drag.pointerId) return;
      if (typeof handle.hasPointerCapture === 'function' && handle.hasPointerCapture(drag.pointerId)) {
        handle.releasePointerCapture(drag.pointerId);
      }
      drag = null;
    };
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  }

  bindResize('resize-left-main', { regionId: 'left', axis: 'x', dimension: 'width', direction: 1, min: 120, max: 500, fallback: 260 });
  bindResize('resize-main-right', { regionId: 'right', axis: 'x', dimension: 'width', direction: -1, min: 120, max: 500, fallback: 260 });
  bindResize('resize-main-bottom', { regionId: 'bottom', axis: 'y', dimension: 'height', direction: -1, min: 80, max: 300, fallback: 140 });

  window.addEventListener('resize', () => { applyLayout(); });
  narrowMQ.addEventListener('change', () => { applyLayout(); });

  return { applyLayout };
}
