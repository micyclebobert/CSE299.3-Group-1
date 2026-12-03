// =============================================================================
// src/ui/BrowserUITabs.js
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

  function buildDropdown(strip) {
    let dd = strip.querySelector('.tab-dropdown');
    if (!dd) {
      dd = document.createElement('div');
      dd.className = 'tab-dropdown';
      dd.style.position = 'absolute';
      dd.style.zIndex = '1000';
      dd.style.display = 'none';
      dd.style.background = 'var(--simqc-panel)';
      dd.style.border = '1px solid var(--simqc-border)';
      dd.style.borderRadius = '3px';
      dd.style.boxShadow = '0 4px 8px rgba(0,0,0,0.4)';
      dd.style.marginTop = '2px';
      dd.style.minWidth = '120px';
      strip.appendChild(dd);
    }
    return dd;
  }

  function removeDropdown(strip) {
    const dd = strip.querySelector('.tab-dropdown');
    if (dd) dd.remove();
  }

  function getTabs(strip) {
    return [...strip.querySelectorAll('.tab:not(.tab-more)')];
  }

  function checkOverflow(strip) {
    if (!strip.querySelector || !strip.getBoundingClientRect) return;
    const more = strip.querySelector('.tab-more');
    const stripWidth = strip.clientWidth || strip.getBoundingClientRect().width;
    if (stripWidth <= 0) return;
    let used = 0;
    let overflowStart = null;
    const tabs = getTabs(strip);
    // Hidden tabs measure 0 wide, so un-hide everything before measuring; otherwise a tab that
    // once overflowed could never come back after the panel grows.
    for (const t of tabs) { t.style.display = ''; }
    for (let i = 0; i < tabs.length; i += 1) {
      const t = tabs[i];
      const w = t.offsetWidth || t.getBoundingClientRect().width || 0;
      if (used + w > stripWidth - 40 && i > 0) {
        overflowStart = i;
        break;
      }
      used += w;
    }
    const hiddenTabs = overflowStart !== null ? tabs.slice(overflowStart) : [];
    if (hiddenTabs.length > 0) {
      const moreEl = buildMoreTab(strip);
      for (let i = overflowStart; i < tabs.length; i += 1) { tabs[i].style.display = 'none'; }
      moreEl.style.display = '';
      moreEl.onclick = (ev) => {
        ev.stopPropagation();
        const dd = buildDropdown(strip);
        if (dd.style.display === 'block') {
          dd.style.display = 'none';
          return;
        }
        dd.textContent = '';
        for (const t of hiddenTabs) {
          const item = document.createElement('button');
          item.className = 'tab-dropdown-item';
          item.textContent = t.textContent || t.dataset.tab;
          item.dataset.tab = t.dataset.tab;
          item.style.width = '100%';
          item.style.padding = '6px 10px';
          item.style.background = 'none';
          item.style.border = 'none';
          item.style.color = 'var(--simqc-foreground)';
          item.style.font = 'inherit';
          item.style.fontSize = '12px';
          item.style.textAlign = 'left';
          item.style.cursor = 'pointer';
          item.style.borderBottom = '1px solid var(--simqc-border)';
          item.onclick = (e) => {
            e.stopPropagation();
            dd.style.display = 'none';
            // Click the real tab so every listener on the strip (not just activation) runs.
            t.click();
          };
          item.onmouseenter = () => { item.style.background = 'var(--simqc-selection)'; };
          item.onmouseleave = () => { item.style.background = 'none'; };
          dd.appendChild(item);
        }
        const rect = moreEl.getBoundingClientRect();
        dd.style.display = 'block';
        // Measure the dropdown now that it's visible, then clamp horizontally
        const ddWidth = dd.offsetWidth || dd.getBoundingClientRect().width || 120;
        const stripRect = strip.getBoundingClientRect();
        let left = rect.left;
        if (left + ddWidth > stripRect.right) {
          left = stripRect.right - ddWidth;
        }
        if (left < stripRect.left) left = stripRect.left;
        dd.style.left = left + 'px';
        dd.style.top = (rect.bottom + 2) + 'px';
      };
    } else {
      strip.querySelector('.tab-more')?.remove();
      removeDropdown(strip);
      for (const t of tabs) { t.style.display = ''; }
    }
  }

  function hideDropdown() {
    document.querySelectorAll('.tab-dropdown').forEach((dd) => { dd.style.display = 'none'; });
  }

  for (const strip of strips) {
    strip.addEventListener('click', (ev) => {
      const tab = ev.target.closest('.tab');
      if (!tab) return;
      hideDropdown();
      if (tab.classList.contains('tab-more')) {
        tab.onclick && tab.onclick(ev);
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

  if (typeof ResizeObserver !== 'undefined') {
    const observer = new ResizeObserver(() => { for (const strip of strips) { checkOverflow(strip); } });
    for (const strip of strips) observer.observe(strip);
  }
  if (typeof window !== 'undefined' && window.addEventListener) {
    window.addEventListener('resize', () => {
      hideDropdown();
      for (const strip of strips) { checkOverflow(strip); }
    });
  }
  if (typeof document !== 'undefined' && document.addEventListener) {
    document.addEventListener('click', hideDropdown);
  }

  return { activateTab };
}

export { initTabStrips as browserUiTabs };
export { initTabStrips as BrowserUITabs };
