import { PANEL_LEFT, PANEL_MAIN, PANEL_RIGHT, PANEL_BOTTOM } from './panels.js';

const BREAKPOINT_MAX = 900;
const COLLAPSED_SIZE = 28;
const COLLAPSIBLE = new Set([PANEL_LEFT, PANEL_RIGHT, PANEL_BOTTOM]);

export function initLayout({ app, panelModel, renderInspector }) {
  const narrowMQ = typeof window.matchMedia === 'function'
    ? window.matchMedia(`(max-width: ${BREAKPOINT_MAX}px)`)
    : { matches: false, addEventListener() {}, removeEventListener() {} };

  function viewportForApp() {
    const rect = (document.getElementById('app') || {}).getBoundingClientRect || {};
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
  }

  function positionResizeHandles() {
    const vp = viewportForApp();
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
      lh.style.display = (leftW > 0) ? '' : 'none';
    }
    const rh = document.getElementById('resize-main-right');
    if (rh) {
      rh.style.right = (rightW > 0) ? rightW + 'px' : '-4px';
      rh.style.top = '0';
      rh.style.bottom = bottomH + 'px';
      rh.style.display = (rightW > 0) ? '' : 'none';
    }
    const bh = document.getElementById('resize-main-bottom');
    if (bh) {
      bh.style.bottom = (bottomH > 0) ? bottomH + 'px' : '-4px';
      bh.style.left = '0';
      bh.style.right = '0';
      bh.style.display = (bottomH > 0) ? '' : 'none';
    }
  }

  const resizeHandle = document.getElementById('resize-left-main');
  let resizeStartX = 0, resizeStartWidth = 0;
  if (resizeHandle) {
    resizeHandle.addEventListener('pointerdown', (ev) => {
      resizeStartX = ev.clientX;
      const leftRegion = panelModel.getRegion('left');
      resizeStartWidth = leftRegion ? leftRegion.rect.w : 260;
      resizeHandle.setPointerCapture(ev.pointerId);
    });
    window.addEventListener('pointermove', (ev) => {
      if (!resizeStartX) return;
      const dx = ev.clientX - resizeStartX;
      const newWidth = Math.max(120, Math.min(500, resizeStartWidth + dx));
      panelModel.resizeRegion('left', { width: newWidth });
      applyLayout();
      renderInspector();
    });
    window.addEventListener('pointerup', () => {
      resizeStartX = 0;
      resizeHandle.releasePointerCapture();
    });
  }

  const resizeHandleRight = document.getElementById('resize-main-right');
  let resizeStartRX = 0, resizeStartRWidth = 0;
  if (resizeHandleRight) {
    resizeHandleRight.addEventListener('pointerdown', (ev) => {
      resizeStartRX = ev.clientX;
      const rightRegion = panelModel.getRegion('right');
      resizeStartRWidth = rightRegion ? rightRegion.rect.w : 260;
      resizeHandleRight.setPointerCapture(ev.pointerId);
    });
    window.addEventListener('pointermove', (ev) => {
      if (!resizeStartRX) return;
      const dx = ev.clientX - resizeStartRX;
      const newWidth = Math.max(120, Math.min(500, resizeStartRWidth - dx));
      panelModel.resizeRegion('right', { width: newWidth });
      applyLayout();
      renderInspector();
    });
    window.addEventListener('pointerup', () => {
      resizeStartRX = 0;
      resizeHandleRight.releasePointerCapture();
    });
  }

  const resizeHandleBottom = document.getElementById('resize-main-bottom');
  let resizeStartBY = 0, resizeStartBHeight = 0;
  if (resizeHandleBottom) {
    resizeHandleBottom.addEventListener('pointerdown', (ev) => {
      resizeStartBY = ev.clientY;
      const bottomRegion = panelModel.getRegion('bottom');
      resizeStartBHeight = bottomRegion ? bottomRegion.rect.h : 140;
      resizeHandleBottom.setPointerCapture(ev.pointerId);
    });
    window.addEventListener('pointermove', (ev) => {
      if (!resizeStartBY) return;
      const dy = ev.clientY - resizeStartBY;
      const newHeight = Math.max(80, Math.min(300, resizeStartBHeight - dy));
      panelModel.resizeRegion('bottom', { height: newHeight });
      applyLayout();
      renderInspector();
    });
    window.addEventListener('pointerup', () => {
      resizeStartBY = 0;
      resizeHandleBottom.releasePointerCapture();
    });
  }

  window.addEventListener('resize', () => { applyLayout(); });
  narrowMQ.addEventListener('change', () => { applyLayout(); });

  return { applyLayout };
}
