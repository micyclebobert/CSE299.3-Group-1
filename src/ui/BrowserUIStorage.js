// =============================================================================
// src/ui/BrowserUIStorage.js
// -----------------------------------------------------------------------------
// Local storage persistence, hash-circuit routing, share URL, code export,
// and JSON import for the canonical tab. The Import JSON button reads the
// canonical editor value directly (no missing #import-textarea).
// DOM-only; imported exclusively by browserApp.js.
// =============================================================================

const LS_KEY = 'simqc-circuit-v1';

export function initStorageAndHash(app, codeEl) {
  function setShareUrl(appInstance) {
    const shareUrlEl = document.getElementById('share-url');
    if (!shareUrlEl) return;
    const encoded = appInstance.encodeURL();
    if (encoded) {
      shareUrlEl.value = location.origin + location.pathname + '#circuit=' + encoded;
    } else {
      shareUrlEl.value = '';
    }
  }

  function setExportCode(appInstance) {
    const exportedCodeEl = document.getElementById('exported-code-view');
    if (!exportedCodeEl) return;
    import('../circuit/Flatten.js').then(({ flattenCircuit }) => {
      import('../circuit/Serializer.js').then(({ Serializer }) => {
        const instructions = flattenCircuit(appInstance.currentCircuit);
        const json = Serializer.toJson(appInstance.currentCircuit);
        const code = `// SimQC exported circuit\nconst circuit = ${json};\nconst instructions = ${JSON.stringify(instructions, null, 2)};\n`;
        exportedCodeEl.value = code;
      });
    });
  }

  function saveToLocalStorage() {
    try {
      const payload = { circuit: app.serialize(), numQubits: app.numQubits };
      localStorage.setItem(LS_KEY, JSON.stringify(payload));
      app.setStatus('Circuit saved to localStorage.');
    } catch (err) {
      app.setStatus('localStorage save failed: ' + err.message);
    }
  }

  function loadFromLocalStorage() {
    try {
      const raw = localStorage.getItem(LS_KEY);
      if (!raw) {
        app.setStatus('No saved circuit in localStorage.');
        return;
      }
      const payload = JSON.parse(raw);
      const result = app.deserialize(payload.circuit);
      if (result.ok) {
        if (codeEl) codeEl.value = app.serialize();
        app.draw();
        app.notify();
        setShareUrl(app);
        setExportCode(app);
        app.setStatus('Circuit loaded from localStorage.');
      } else {
        app.setStatus('localStorage load failed: ' + result.error);
      }
    } catch (err) {
      app.setStatus('localStorage load failed: ' + err.message);
    }
  }

  function resetLocalStorage() {
    try {
      localStorage.removeItem(LS_KEY);
      app.setStatus('Saved circuit cleared from browser storage. The current circuit is unchanged.');
      return true;
    } catch (err) {
      app.setStatus('localStorage clear failed: ' + err.message);
      return false;
    }
  }

  function initFromLocalStorage() {
    try {
      const raw = localStorage.getItem(LS_KEY);
      if (raw) {
        const payload = JSON.parse(raw);
        const result = app.deserialize(payload.circuit);
        if (result.ok) {
          app.resetHistory();
          if (codeEl) codeEl.value = app.serialize();
          app.setStatus('Circuit restored from localStorage.');
        }
      }
    } catch {}
  }

  function loadHashCircuit({ initial = false } = {}) {
    if (location.hash.startsWith('#circuit=')) {
      const encoded = location.hash.slice('#circuit='.length);
      const result = app.decodeURL(encoded);
      if (result.ok) {
        if (initial) app.resetHistory();
        if (codeEl) codeEl.value = app.serialize();
        app.draw();
        setShareUrl(app);
        setExportCode(app);
        // Drop the fragment so a reload does not replace later edits with the shared circuit.
        if (typeof history !== 'undefined' && typeof history.replaceState === 'function') {
          history.replaceState(null, '', location.pathname + location.search);
        }
      } else {
        app.setStatus('Failed to load circuit from URL: ' + result.error);
      }
    }
  }

  const copyFeedback = document.getElementById('copy-feedback');
  // Reports the real outcome in the status line (always visible) and next to the button.
  async function copyText(text, inputEl, okMessage) {
    let copied = false;
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(text);
        copied = true;
      }
    } catch { copied = false; }
    if (!copied) {
      try {
        inputEl.select();
        copied = document.execCommand('copy') === true;
      } catch { copied = false; }
    }
    const message = copied ? okMessage : 'Copy failed: clipboard unavailable. Select the text and copy it manually.';
    app.setStatus(message);
    if (copyFeedback) {
      copyFeedback.textContent = message;
      setTimeout(() => { copyFeedback.textContent = ''; }, 2000);
    }
  }

  const btnCopy = document.getElementById('btn-copy');
  if (btnCopy && codeEl) {
    btnCopy.addEventListener('click', () => copyText(codeEl.value, codeEl, 'Copied to clipboard.'));
  }

  const btnImport = document.getElementById('btn-import');
  if (btnImport && codeEl) {
    btnImport.addEventListener('click', () => {
      const input = codeEl.value.trim();
      if (!input) {
        app.setStatus('Import field is empty.');
        return;
      }
      const result = app.deserialize(input);
      if (result.ok) {
        app.draw();
        app.notify();
        setShareUrl(app);
        setExportCode(app);
        app.setStatus('Circuit imported from text.');
      } else {
        app.setStatus('Import failed: ' + result.error);
      }
    });
  }

  const btnExport = document.getElementById('btn-export');
  if (btnExport && codeEl) {
    btnExport.addEventListener('click', () => {
      const blob = new Blob([app.serialize()], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'circuit.simqc.json';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      app.setStatus('Circuit downloaded as circuit.simqc.json.');
    });
  }

  const btnShare = document.getElementById('btn-share');
  const shareUrlEl = document.getElementById('share-url');
  const btnCopyShare = document.getElementById('btn-copy-share-url');
  if (btnShare && codeEl) {
    btnShare.addEventListener('click', () => {
      const encoded = app.encodeURL();
      if (encoded) {
        shareUrlEl.value = location.origin + location.pathname + '#circuit=' + encoded;
        app.setStatus('Share URL ready in the Compressed URL tab.');
      } else {
        app.setStatus('Unable to generate share URL.');
      }
    });
  }
  if (btnCopyShare && shareUrlEl) {
    btnCopyShare.addEventListener('click', () => copyText(shareUrlEl.value, shareUrlEl, 'Share URL copied to clipboard.'));
  }

  const filePicker = document.getElementById('file-picker');
  const btnImportFile = document.getElementById('btn-import-file');
  const importFeedback = document.getElementById('import-feedback');
  if (btnImportFile && filePicker) {
    btnImportFile.addEventListener('click', () => {
      const file = filePicker.files[0];
      if (!file) {
        app.setStatus('No file selected.');
        return;
      }
      const reader = new FileReader();
      reader.onload = (ev) => {
        const text = ev.target.result;
        const result = app.deserialize(text);
        if (result.ok) {
          if (codeEl) codeEl.value = app.serialize();
          app.draw();
          app.notify();
          setShareUrl(app);
          setExportCode(app);
          app.setStatus(`Imported ${file.name}.`);
          if (importFeedback) importFeedback.textContent = `Imported ${file.name}.`;
          setTimeout(() => { if (importFeedback) importFeedback.textContent = ''; }, 3000);
        } else {
          app.setStatus('Import failed: ' + result.error);
          if (importFeedback) importFeedback.textContent = 'Import failed: ' + result.error;
          setTimeout(() => { if (importFeedback) importFeedback.textContent = ''; }, 3000);
        }
      };
      reader.onerror = () => {
        app.setStatus('File read error.');
      };
      reader.readAsText(file);
    });
  }

  const btnLsSave = document.getElementById('btn-localstorage-save');
  const btnLsLoad = document.getElementById('btn-localstorage-load');
  const btnLsReset = document.getElementById('btn-localstorage-reset');
  if (btnLsSave) btnLsSave.addEventListener('click', saveToLocalStorage);
  if (btnLsLoad) btnLsLoad.addEventListener('click', loadFromLocalStorage);
  if (btnLsReset) btnLsReset.addEventListener('click', () => {
    // Clears persisted data only; the circuit being edited is left untouched.
    resetLocalStorage();
  });

  initFromLocalStorage();
  loadHashCircuit({ initial: true });

  window.addEventListener('hashchange', () => {
    loadHashCircuit();
  });

  return { saveToLocalStorage, loadFromLocalStorage, resetLocalStorage, loadHashCircuit, setShareUrl, setExportCode };
}

export { initStorageAndHash as browserUiStorage };
export { initStorageAndHash as BrowserUIStorage };
