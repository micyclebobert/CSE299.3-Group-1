// =============================================================================
// src/ui/panel/outputView.js
// -----------------------------------------------------------------------------
// Renders an OutputLog into the Output tab: one line per entry with its
// timestamp, auto-scrolled to the newest. Optional clear button.
// =============================================================================

export function outputView(logEl, log, { doc = document, clearBtn = null } = {}) {
  function line(entry) {
    const row = doc.createElement('div');
    row.className = 'output-line' + (entry.level === 'error' ? ' error' : '');
    row.textContent = `[${entry.time}] ${entry.message}`;
    return row;
  }
  function renderAll() {
    logEl.textContent = '';
    for (const entry of log.entries) logEl.appendChild(line(entry));
  }
  log.onChange((entry) => {
    if (entry) {
      logEl.appendChild(line(entry));
      while (logEl.children && logEl.children.length > log.entries.length) logEl.removeChild(logEl.children[0]);
    } else {
      renderAll();
    }
    logEl.scrollTop = logEl.scrollHeight;
  });
  if (clearBtn) clearBtn.addEventListener('click', () => { log.clear(); });
  renderAll();
  return { renderAll };
}
