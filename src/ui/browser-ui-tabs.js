// =============================================================================
// src/ui/browser-ui-tabs.js
// -----------------------------------------------------------------------------
// Scoped tab-strip activation for both the Code/AI strip and the Inspector
// strip. Scoping content lookup to the owning panel prevents selecting a
// Code/AI tab from hiding Inspector content and vice versa.
// DOM-only; imported exclusively by browserApp.js.
// =============================================================================

export function initTabStrips(stripIds, onTabShow) {
  const strips = stripIds.map((id) => document.getElementById(id)).filter(Boolean);

  function activateTab(stripId, target) {
    const strip = document.getElementById(stripId);
    if (!strip) return;
    const stripPanel = strip.closest('.panel');

    for (const t of strip.querySelectorAll('.tab')) {
      const active = t.dataset.tab === target;
      t.classList.toggle('active', active);
      t.setAttribute('aria-selected', active ? 'true' : 'false');
      t.setAttribute('tabindex', active ? '0' : '-1');
    }

    for (const content of document.querySelectorAll('.tab-content')) {
      const contentPanel = content.closest('.panel');
      if (stripPanel && contentPanel && stripPanel !== contentPanel) continue;
      const isActive = content.id === 'tab-' + target;
      content.classList.toggle('active', isActive);
      content.setAttribute('tabindex', isActive ? '0' : '-1');
      if (isActive && typeof onTabShow === 'function') {
        onTabShow(target);
      }
    }
  }

  for (const strip of strips) {
    strip.addEventListener('click', (ev) => {
      const tab = ev.target.closest('.tab');
      if (!tab) return;
      activateTab(strip.id, tab.dataset.tab);
    });

    strip.addEventListener('keydown', (ev) => {
      const tabs = [...strip.querySelectorAll('.tab')];
      const index = tabs.indexOf(ev.target);
      if (index === -1) return;
      let next = index;
      if (ev.key === 'ArrowRight' || ev.key === 'ArrowDown') next = (index + 1) % tabs.length;
      else if (ev.key === 'ArrowLeft' || ev.key === 'ArrowUp') next = (index - 1 + tabs.length) % tabs.length;
      else if (ev.key === 'Home') next = 0;
      else if (ev.key === 'End') next = tabs.length - 1;
      else if (ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault();
        tabs[index].click();
        return;
      }
      if (next !== index) {
        ev.preventDefault();
        tabs[next].focus();
      }
    });
  }

  return { activateTab };
}

export { initTabStrips as browserUiTabs };