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

  function buildMoreTab(strip) {
    let more = strip.querySelector('.tab-more');
    if (!more) {
      more = document.createElement('button');
      more.className = 'tab tab-more';
      more.dataset.tab = 'more';
      more.textContent = '\u2026';
      more.title = 'More tabs';
      strip.appendChild(more);
    }
    return more;
  }

  function removeMoreTab(strip) {
    const more = strip.querySelector('.tab-more');
    if (more) more.remove();
  }

  function getTabs(strip) {
    return [...strip.querySelectorAll('.tab:not(.tab-more)')];
  }

  function checkOverflow(strip) {
    if (!strip.querySelector || !strip.getBoundingClientRect) return;
    const more = strip.querySelector('.tab-more');
    const expanded = more && more.dataset.expanded === 'true';
    if (expanded) {
      for (const t of getTabs(strip)) { t.style.display = ''; }
      more.style.display = '';
      more.dataset.expanded = 'false';
      return;
    }
    const stripWidth = strip.clientWidth || strip.getBoundingClientRect().width;
    if (stripWidth <= 0) return;
    let used = 0;
    let overflowStart = null;
    const tabs = getTabs(strip);
    for (let i = 0; i < tabs.length; i += 1) {
      const t = tabs[i];
      const w = t.offsetWidth || t.getBoundingClientRect().width || 0;
      if (used + w > stripWidth - 40 && i > 0) {
        overflowStart = i;
        break;
      }
      used += w;
    }
    if (overflowStart !== null) {
      const moreEl = buildMoreTab(strip);
      for (let i = overflowStart; i < tabs.length; i += 1) { tabs[i].style.display = 'none'; }
      moreEl.style.display = '';
      moreEl.dataset.expanded = 'false';
      moreEl.addEventListener('click', () => { checkOverflow(strip); });
    } else {
      removeMoreTab(strip);
      for (const t of tabs) { t.style.display = ''; }
    }
  }

  for (const strip of strips) {
    strip.addEventListener('click', (ev) => {
      const tab = ev.target.closest('.tab');
      if (!tab) return;
      if (tab.classList.contains('tab-more')) {
        checkOverflow(strip);
        return;
      }
      activateTab(strip.id, tab.dataset.tab);
    });

    strip.addEventListener('keydown', (ev) => {
      const tabs = [...strip.querySelectorAll('.tab:not([style*="display: none"])')];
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

    checkOverflow(strip);
  }

  if (typeof window !== 'undefined' && window.addEventListener) {
    window.addEventListener('resize', () => {
      for (const strip of strips) { checkOverflow(strip); }
    });
  }

  return { activateTab };
}

export { initTabStrips as browserUiTabs };