// =============================================================================
// src/ui/sidebar/subcircuitFiles.js
// -----------------------------------------------------------------------------
// Browser file helpers for the subcircuit library: download the library JSON
// and open the hidden file input used by Import. DOM-only.
// =============================================================================

import { serializeLibrary } from '../../editor/subcircuitLibrary.js';

export function downloadSubcircuits(items, doc = document) {
  const blob = new Blob([serializeLibrary(items)], { type: 'application/json' });
  const a = doc.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'simqc-subcircuits.json';
  a.click();
  const url = a.href;
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Opens the file chooser; `onFile(file)` runs for the chosen file.
export function pickSubcircuitFile(onFile, doc = document) {
  const el = doc.getElementById('subcircuits-file');
  if (!el) return;
  if (!el.dataset.bound) {
    el.dataset.bound = '1';
    el.addEventListener('change', () => {
      if (el.files && el.files[0]) onFile(el.files[0]);
      el.value = '';
    });
  }
  el.click();
}

export const subcircuitFiles = Object.freeze({
  downloadSubcircuits,
  pickSubcircuitFile,
});
