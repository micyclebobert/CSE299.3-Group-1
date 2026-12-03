// =============================================================================
// src/ui/BrowserUIGateControls.js
// -----------------------------------------------------------------------------
// E-04/E-05: Gate properties editor for the browser shell.
// DOM-only. Wires control polarity/count, SWAP/Toffoli target2 row chooser,
// and validated radian/degree parameter editing with live preview + apply/cancel.
// All model mutations go through AppController methods (setControlCount,
// toggleControl, toggleAntiControl, setGateParameter, replaceGate).
// =============================================================================

const PI_2 = Math.PI / 2;
const TWO_PI = 2 * Math.PI;

const CONTROL_ROW_TEMPLATE = (controlRow, on) => ({
  row: controlRow,
  on,
});

export function initGateControls(app, propsEl) {
  const targetEl = document.getElementById('gate-props-target');
  const controlCountEl = document.getElementById('prop-control-count');
  const btnSetControls = document.getElementById('prop-set-controls');
  const controlRowsEl = document.getElementById('prop-control-rows');
  const antiControlRowsEl = document.getElementById('prop-anti-control-rows');
  const target2Field = document.getElementById('prop-target2');
  const target2RowEl = document.getElementById('prop-target2-row');
  const parameterField = document.getElementById('prop-parameter');
  const thetaEl = document.getElementById('prop-theta');
  const unitLabelEl = document.getElementById('prop-unit-label');
  const btnApply = document.getElementById('prop-apply');
  const btnCancel = document.getElementById('prop-cancel');

  if (!propsEl || !targetEl || !controlCountEl || !btnSetControls ||
      !controlRowsEl || !antiControlRowsEl || !target2Field || !target2RowEl ||
      !parameterField || !thetaEl || !unitLabelEl || !btnApply || !btnCancel) {
    return;
  }

  const boxField = document.getElementById('prop-subcircuit');
  const boxInfoEl = document.getElementById('prop-subcircuit-info');
  const btnEditBox = document.getElementById('prop-edit-subcircuit');
  const controlField = controlCountEl.parentElement;

  let selectedGate = null;
  let selectedCell = null;
  let pendingTheta = 0;
  let useDegrees = false;

  function hide() {
    propsEl.style.display = 'none';
    selectedGate = null;
    selectedCell = null;
  }

  function show() {
    propsEl.style.display = '';
  }

  function render() {
    if (!selectedGate || !selectedCell) { hide(); return; }
    const { column, row } = selectedCell;
    const entry = selectedGate;
    const n = app.numQubits;
    const gate = findGateAt(column, row);
    if (!gate) { hide(); return; }

    show();

    // A subcircuit box has no controls, target2 or parameter: show its name,
    // row count and an Edit button instead.
    const isBox = gate.subcircuit !== undefined;
    if (boxField) boxField.style.display = isBox ? '' : 'none';
    if (controlField && controlField.style) controlField.style.display = isBox ? 'none' : '';
    btnSetControls.style.display = isBox ? 'none' : '';
    if (isBox) {
      targetEl.textContent = `Subcircuit '${gate.subcircuit}' at column ${column}, rows ${gate.target}\u2013${gate.target + gate.rowSpan - 1}`;
      if (boxInfoEl) boxInfoEl.textContent = `${gate.rowSpan} rows`;
      controlRowsEl.textContent = '';
      antiControlRowsEl.textContent = '';
      target2Field.style.display = 'none';
      parameterField.style.display = 'none';
      return;
    }
    targetEl.textContent = `${entry.name} at column ${column}, row ${row}`;

    // Control count
    const controlCount = gate.controls.filter((c) => c.on === true).length;
    controlCountEl.value = String(controlCount);
    controlCountEl.min = '0';
    controlCountEl.max = String(n - 1);

    // Control rows
    renderControlRows(gate, column, row, n);
    renderAntiControlRows(gate, column, row, n);

    // Target2 (SWAP/Toffoli)
    if (gate.target2 !== undefined) {
      target2Field.style.display = '';
      fillTarget2Rows(target2RowEl, n, gate.target, gate.controls.map((c) => c.row));
      target2RowEl.value = String(gate.target2);
    } else {
      target2Field.style.display = 'none';
    }

    // Parameter editor
    if (entry.parameterized && gate.thetaRad !== undefined) {
      parameterField.style.display = '';
      pendingTheta = gate.thetaRad;
      unitLabelEl.textContent = useDegrees ? 'deg' : 'rad';
      thetaEl.value = String((useDegrees ? (pendingTheta * 180) / Math.PI : pendingTheta).toFixed(4));
    } else {
      parameterField.style.display = 'none';
    }
  }

  function findGateAt(column, row) {
    const circuit = app.currentCircuit;
    if (!circuit) return null;
    const columnObj = circuit.columns[column];
    if (!columnObj) return null;
    return columnObj.gates.find((g) => (g.subcircuit !== undefined ? g.rows.includes(row) : g.target === row)) ?? null;
  }

  function renderControlRows(gate, column, row, n) {
    controlRowsEl.textContent = '';
    const positive = gate.controls.filter((c) => c.on === true);
    const anti = gate.controls.filter((c) => c.on === false);
    for (const c of positive) {
      const btn = document.createElement('button');
      btn.textContent = `C${c.row}`;
      btn.title = `Remove positive control on row ${c.row}`;
      btn.className = 'gate-prop-btn';
      btn.addEventListener('click', () => {
        const r = app.toggleControl(column, row, c.row);
        if (!r.conflict) refresh();
      });
      controlRowsEl.appendChild(btn);
    }
    for (const c of anti) {
      const btn = document.createElement('button');
      btn.textContent = `!C${c.row}`;
      btn.title = `Remove anti-control on row ${c.row}`;
      btn.className = 'gate-prop-btn';
      btn.addEventListener('click', () => {
        const r = app.toggleAntiControl(column, row, c.row);
        if (!r.conflict) refresh();
      });
      controlRowsEl.appendChild(btn);
    }
    if (positive.length === 0 && anti.length === 0) {
      controlRowsEl.textContent = '(none)';
    }
  }

  function renderAntiControlRows(gate, column, row, n) {
    antiControlRowsEl.textContent = '';
    const anti = gate.controls.filter((c) => c.on === false);
    if (anti.length > 0) {
      const label = document.createElement('div');
      label.textContent = 'Anti-controls:';
      label.className = 'small';
      antiControlRowsEl.appendChild(label);
    }
  }

  function fillTarget2Rows(selectEl, n, targetRow, controlRows) {
    selectEl.innerHTML = '';
    const used = new Set([targetRow, ...controlRows]);
    const empty = document.createElement('option');
    empty.value = '';
    empty.textContent = '(none)';
    selectEl.appendChild(empty);
    for (let r = 0; r < n; r += 1) {
      if (used.has(r)) continue;
      const opt = document.createElement('option');
      opt.value = String(r);
      opt.textContent = `Row ${r}`;
      selectEl.appendChild(opt);
    }
  }

  function refresh() {
    selectedCell = app.getSelectedCell();
    selectedGate = typeof app.getSelectedGateEntry === 'function' ? app.getSelectedGateEntry() : app.getSelectedEntry();
    render();
  }

  if (btnEditBox) {
    btnEditBox.addEventListener('click', () => {
      const gate = selectedCell ? findGateAt(selectedCell.column, selectedCell.row) : null;
      if (gate && gate.subcircuit !== undefined) app.editSubcircuit(gate.subcircuit);
    });
  }

  // ------------------------------------------------------------------
  // Control count
  // ------------------------------------------------------------------
  btnSetControls.addEventListener('click', () => {
    if (!selectedCell || !selectedGate) return;
    const { column, row } = selectedCell;
    const count = Number.parseInt(controlCountEl.value, 10);
    if (!Number.isFinite(count) || count < 0) {
      app.setStatus('Invalid control count.');
      return;
    }
    const r = app.setControlCount(column, row, count);
    if (!r.conflict) refresh();
  });

  // ------------------------------------------------------------------
  // Target2 row chooser
  // ------------------------------------------------------------------
  target2RowEl.addEventListener('change', () => {
    if (!selectedCell || !selectedGate) return;
    const { column, row } = selectedCell;
    const gate = findGateAt(column, row);
    if (!gate || gate.target2 === undefined) return;
    const raw = target2RowEl.value;
    const target2 = raw === '' ? undefined : Number.parseInt(raw, 10);
    if (target2 !== undefined && (target2 === gate.target || gate.controls.some((c) => c.row === target2))) {
      app.setStatus('Target2 row conflicts with target or controls.');
      return;
    }
    if (target2 === undefined) return;
    const r = app.setGateTarget2(column, row, target2);
    if (r.conflict) return;
    refresh();
  });

  // ------------------------------------------------------------------
  // Parameter editor: live preview + apply/cancel
  // ------------------------------------------------------------------
  thetaEl.addEventListener('input', () => {
    const raw = Number.parseFloat(thetaEl.value);
    if (!Number.isFinite(raw)) return;
    pendingTheta = useDegrees ? (raw * Math.PI) / 180 : raw;
  });

  thetaEl.addEventListener('change', () => {
    const raw = Number.parseFloat(thetaEl.value);
    if (!Number.isFinite(raw)) return;
    pendingTheta = useDegrees ? (raw * Math.PI) / 180 : raw;
    const shown = useDegrees ? (pendingTheta * 180) / Math.PI : pendingTheta;
    thetaEl.value = String(shown.toFixed(4));
  });

  unitLabelEl.addEventListener('click', () => {
    useDegrees = !useDegrees;
    unitLabelEl.textContent = useDegrees ? 'deg' : 'rad';
    const display = useDegrees ? (pendingTheta * 180) / Math.PI : pendingTheta;
    thetaEl.value = String(display.toFixed(4));
  });

  btnApply.addEventListener('click', () => {
    if (!selectedCell || !selectedGate) return;
    const entry = selectedGate;
    if (!entry.parameterized) return;
    const { column, row } = selectedCell;
    // pendingTheta is already in radians; the unit toggle only affects display.
    const r = app.setGateParameter(column, row, pendingTheta);
    if (!r.conflict) {
      refresh();
    }
  });

  btnCancel.addEventListener('click', () => {
    const gate = findGateAt(selectedCell?.column ?? -1, selectedCell?.row ?? -1);
    const current = gate?.thetaRad ?? 0;
    thetaEl.value = String(current.toFixed(4));
    pendingTheta = current;
    useDegrees = false;
    unitLabelEl.textContent = 'rad';
  });

  refresh();
  return { refresh, hide };
}

export { initGateControls as gateControls };
export { initGateControls as BrowserUIGateControls };
