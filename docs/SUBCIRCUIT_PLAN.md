# Subcircuits: Gaps and Plan

Status: phases 0-5 implemented 2026-12-03; phase 6 partial (AI breadcrumb done; debugger step-over and collapse/expand not done). Written against commit `4ec1346`.

## 1. How subcircuits work today

- **Built-in subcircuits** (Bell, QFT2, Grover2) are hardcoded gate lists in `src/editor/gatePalette.js:35-50`.
- **User subcircuits** are whole saved circuits in browser `localStorage` (`simqc-subcircuits-v1`). `src/editor/subcircuitLibrary.js` turns each one into a palette entry. On save it drops empty columns and shifts the gates up so the top used row becomes row 0 (`circuitToDefinition`, line 23).
- **Placing** one copies its gates into the open circuit as ordinary loose gates (`placeSubcircuitAt`, `src/ui/controller/AppControllerPlacement.js:53`). Once placed, nothing records that those gates came from a subcircuit.
- **Flattening, the serializer, the URL codec and the CLI** know nothing about subcircuits. `src/circuit/Flatten.js:74` has an inlining branch, but it can never run (see B3).

## 2. What is lacking

### Bugs (confirmed)

| # | Problem | Evidence |
|---|---|---|
| B1 | Placing a subcircuit over an occupied row throws an uncaught error instead of reporting a conflict. | `placeSubcircuitAt` on Bell over a column holding `H(0)`: `GateColumn: qubit row 0 is used by more than one gate in the same column`. It has no occupancy check and appends to the existing column. |
| B2 | The built-in "QFT 2-q" is not a QFT: it is `H(0) H(1)` then `CNOT(0→1)`. "Grover 2-q" (`H H · CZ · H H`) is not a Grover iteration: it has no oracle, and it reflects about \|−−⟩ instead of \|++⟩. | `gatePalette.js:39-50`. `src/algorithms/qft.js` already builds a correct QFT. |
| B3 | The subcircuit branch in `Flatten.js:74` is dead code: `Gate` is frozen and has no `subcircuit` field. If it did run, it would not shift the inner rows to where the box sits. | `GateColumn.js:39-80`, `Flatten.js:74-95` |
| B4 | `flattenCircuit` gives each **gate** its own `virtualColumn` (`Flatten.js:106`), not each **column**. That contradicts its own header and SOURCE_OF_TRUTH ("top-level gates get virtualColumn === column"). A column holding H(0) and X(1) yields virtual columns 0 and 1. The debugger marker (`Renderer.js:138`) draws at `step` as if it were a column, so it drifts right of the real column as soon as one column holds two gates. | Probe: `[[0,0],[0,1]]` for one column with two gates |
| B5 | Two copies of the placement code exist. `BrowserUISubcircuits.placeSubcircuit` duplicates `AppControllerPlacement.placeSubcircuitAt`, and only the second is wired up. | `BrowserUISubcircuits.js:19` (file since deleted) |

### Design gaps

| # | Gap |
|---|---|
| G1 | **No identity.** Placed subcircuits are loose gates. You cannot select, move or delete one as a unit, and editing the saved definition never updates places that already use it. |
| G2 | **Not in the data model.** `Gate` has no `rowSpan` and no subcircuit reference. `GateColumn` only checks the rows a gate touches directly. SOURCE_OF_TRUTH §5.3 promises three views (Nested = authoritative, Collapsed = presentation, Flattened = derived); only the flattened one exists. |
| G3 | **Not in the canonical JSON.** The serializer rejects any unknown gate key (`Serializer.js:198`). A share URL, a JSON export or a CLI run can only ever carry the inlined gates. |
| G4 | **The library is trapped in one browser.** Saved subcircuits live only in `localStorage`. Opening a shared link elsewhere loses their names and definitions. |
| G5 | **Nesting is lost.** A user subcircuit that contains another subcircuit stores the inner one already expanded. |
| G6 | **No reference tracking.** Deleting or changing a subcircuit cannot tell which other subcircuits use it. |
| G7 | **Wrong interface size.** Saving drops idle rows and empty columns, so a 3-row circuit whose top row is idle becomes a 2-row subcircuit. Placement anchors on the first gate's target, not the top row. A box with n rows needs n to equal the saved circuit's row count. |
| G8 | **No cycle protection.** Once references exist, nothing stops A from containing B while B contains A. |
| G9 | **Debugger and AI ignore subcircuits.** There is no way to step into or over a subcircuit, and the AI explainer's `subcircuit` breadcrumb is always `undefined`. |
| G10 | **No controls, parameters or adjoint** on subcircuits (controlled-U, U†). This is a later feature, but it should not be designed out. |
| G11 | **No tests** for nested flattening, for serializer round-trips with subcircuits, or for placement conflicts. |

## 3. Target design

### 3.1 Behaviour the user sees

- A placed subcircuit is drawn as **one box**. It spans `n` rows, where `n` is the saved circuit's `numQubits` (all rows, idle ones included). Each row gets a short pin on the left and right edge, and the qubit row lines join those pins. The subcircuit's name is centred in the box.
- The box's **top row snaps to the row you drop it on**. If the box would run past the last qubit row, or any row it covers is already in use in that column, the drop is rejected with a status message. It must never throw.
- The box is **selected, moved and deleted as one unit**. Clicking any row it covers selects it. The Gate Properties panel shows its name and row count, plus an "Edit subcircuit" button that does the same as double-clicking it in the palette.
- **Editing a saved subcircuit updates every box that refers to it**, because boxes refer to it by name.
- **Changing a subcircuit's row count** (requested behaviour): when you save a subcircuit whose `numQubits` differs from its saved version, a warning appears before anything is written:

  > "Oracle" changes from 3 to 4 rows. It will be removed from these subcircuits: **Grover3, Demo**. You will need to place it again in each of them.
  > [Save and remove] [Cancel]

  On confirm, the old boxes are removed from each listed subcircuit, those subcircuits are re-saved, and the status line names them. Cancel writes nothing. Only direct users are listed: a subcircuit that contains Grover3 keeps working, because Grover3's own row count did not change.
- **Deleting a subcircuit that others use** shows the same list and removes its boxes from them.
- **Cycles are blocked.** While you edit subcircuit S, the palette greys out S and any subcircuit that contains S at any depth.

### 3.2 Data model (`src/circuit/`)

- **`Gate`** gains `rowSpan` (integer ≥ 1, default 1) and an optional `subcircuit` (the definition's name). A subcircuit gate covers rows `target … target + rowSpan − 1` and, in this version, carries no controls, `target2` or `thetaRad`. `isEqualTo` and `toDescriptor` include both new fields. `rowSpan` is already the term SOURCE_OF_TRUTH uses for `Gate`.
- **`GateColumn`**'s check that gates in a column don't share rows counts every row a gate covers.
- **`Circuit`** gains `subcircuits`: a frozen `name → Circuit` table holding every definition this circuit uses, at any depth. `withRows` and `withColumnAt` carry it over. A new `withColumns(columns)` does the same, and `isEqualTo` compares the table.
  - About 10 places in `src/ui/` and `src/editor/` call `new Circuit({ numQubits, columns })` directly. They switch to `circuit.withColumns(...)`; otherwise every edit would silently drop the table.
  - **Why a table on the Circuit** rather than storing the Circuit inside the Gate: references by name let a definition change reach every box that uses it. It also keeps one `Circuit` value self-contained for undo/redo, the serializer, the URL and the CLI.
- **Validation at construction:** every subcircuit gate's name exists in the table, its `rowSpan` equals that definition's `numQubits`, its rows fit inside the circuit, and the definitions contain no cycles.

### 3.3 Execution (`Flatten.js`)

- **Rewrite the subcircuit branch:**
  - Look up the definition, flatten it recursively, and shift every inner `target`, `target2` and control row by the box's `target`.
  - Set the `subcircuit` breadcrumb to the nesting path (`"Grover3/Oracle"`).
  - Keep a depth limit as a backstop to the cycle check.
- **Fix B4:** give each top-level column one `virtualColumn` shared by all its gates.
  - A column that holds a box widens to the length of the box's inner schedule. Ordinary gates in the same column run in its first virtual column; their rows are disjoint from the box's, so the result is the same.
  - Every instruction keeps its top-level `column`.
- **Debugger marker:** it maps the current virtual column back to the top-level column through `instruction.column`. Stepping therefore walks through a box's inner columns while the marker stays on the box.
- **Engine unchanged:** the Evaluator, StepTrace, kernels and CLI keep working without changes, because they only see the flattened output.

### 3.4 Canonical JSON (`Serializer.js`)

The change only adds fields, and `"version"` stays `1`, so every existing file is still valid:

```json
{
  "format": "simqc-circuit", "version": 1, "bitOrder": "little-endian", "numQubits": 4,
  "subcircuits": {
    "Oracle": { "numQubits": 3, "columns": [[{ "gate": "CZ", "target": 2, "controls": [{ "row": 0, "on": true }] }]] }
  },
  "columns": [[{ "subcircuit": "Oracle", "target": 1, "rowSpan": 3 }]]
}
```

- A box descriptor is `{ subcircuit, target, rowSpan }`. Its `rowSpan` must equal the definition's `numQubits`.
- Definitions can refer to each other. All references must resolve, and there must be no cycles.
- **Export** writes only the definitions the circuit actually uses, at any depth.
- **The URL codec and the CLI** need no changes: they pass the JSON string through, and the CLI already runs Serializer → Flatten.
- **Docs:** SOURCE_OF_TRUTH §6.1 and CONVENTIONS §11 must be updated in the same change.

### 3.5 Rendering and interaction

- **`Renderer.js`** emits `subcircuitBox` (rectangle across the covered rows, plus the label) and `subcircuitPin` (left and right stubs at each row centre). It stays pure, so it can be tested in Node. `canvasRenderer.js` paints both.
  - Selection and conflict highlighting cover the whole box.
  - A box placed while editing must look the same as one loaded from JSON.
- **`Interaction.js` and `AppControllerPlacement.js`:**
  - Hit-testing, `getSelectedGate`, `deleteGate`, `moveGate` and occupancy checks treat every covered row as occupied.
  - Placing returns a conflict result instead of throwing (fixes B1).
  - The drag ghost shows the box at full height.
- **Gate controls** (`src/ui/details/`) hide the controls and θ fields for boxes and shows "Edit subcircuit".

### 3.6 Library (`subcircuitLibrary.js`, `src/ui/sidebar/BrowserUICircuitLibrary.js`)

- **Saving** keeps the circuit as it is. Boxes stay references, and no rows or columns are dropped (fixes G5 and G7). A palette entry becomes `{ subcircuit: name, rowSpan: numQubits }`.
- **Placing or opening** a circuit copies the definitions it needs from the library into the circuit's `subcircuits` table.
- **New pure helpers**, all with tests:
  - `referencesTo(items, name)`: the subcircuits that use `name` directly.
  - `rowCountChange(items, name, newNumQubits)`: what changes on save, for the warning.
  - `removeReferences(items, name)`: strips those boxes.
  - `dependencyClosure(items, name)`: every definition `name` needs, for cycle checks and export.
- **Loading a circuit** (URL, file, CLI output) whose embedded definition `X` differs from the library's `X` keeps the embedded version for that circuit. It offers to import it as `X (2)` and never overwrites silently.
- **Built-ins** become read-only definitions built from `src/algorithms/` (fixes B2). Double-clicking one opens an editable copy.
- **Delete** `BrowserUISubcircuits.placeSubcircuit` and its test (fixes B5). Done: the file was removed in the UI overhaul.

## 4. Phases

Each phase ends with `npm test` passing and an agent log. Phases 1–3 touch the engine and change no UI behaviour, so they can be reviewed on their own.

| Phase | Scope | Main files | Tests to add |
|---|---|---|---|
| 0 | Quick fixes: B1 (conflict result instead of throw), B2 (correct or remove QFT2/Grover2), B5 (delete duplicate). | `AppControllerPlacement.js`, `gatePalette.js`, `BrowserUISubcircuits.js` (deleted) | Overlap placement returns a conflict. QFT2 state matches `qft(2)`. |
| 1 | Model: `Gate.rowSpan` and `subcircuit`, spanned rows in `GateColumn`, `Circuit.subcircuits` and `withColumns`, reference and cycle validation. Switch the ~10 `new Circuit` call sites. | `src/circuit/*`, call sites in `src/ui`, `src/editor` | Equality, disjointness across a span, missing reference, rowSpan mismatch, cycle rejected. Table survives `withRows`/`withColumnAt`/`withColumns`. |
| 2 | Flatten rewrite plus B4 (one virtual column per top-level column), and the debugger marker mapping. | `Flatten.js`, `Renderer.js`, `AppControllerDebugger.js` | Row offset. Two-level nesting. Breadcrumb path. A Bell box gives the same state vector as inlined Bell (within 1e-12). Two gates in one column share a virtual column. |
| 3 | Serializer schema, docs update, CLI check. | `Serializer.js`, `SOURCE_OF_TRUTH.md`, `CONVENTIONS.md` | `fromJson(toJson(c)).isEqualTo(c)` with nested boxes. Bad references rejected. CLI stdin → stdout with a box. |
| 4 | Box rendering, placement, selection, move, delete, Gate Properties. | `Renderer.js`, `canvasRenderer.js`, `Interaction.js`, `AppControllerPlacement.js`, gate controls in `src/ui/details/` | Renderer emits one box and 2n pins. Drops past the last row or onto occupied rows are rejected. Move and delete act on the whole box. |
| 5 | Library: references instead of inlined gates, row-count warning, delete warning, cycle blocking, conflict on import, built-ins from `algorithms/`. | `subcircuitLibrary.js`, `src/ui/sidebar/BrowserUICircuitLibrary.js`, `index.html` | `referencesTo` / `rowCountChange` / `removeReferences` / `dependencyClosure`. Save with a changed row count lists the right names, and Cancel writes nothing. |
| 6 | Polish: debugger "step over box", AI explainer breadcrumb, collapse/expand view. | `src/debugger/`, `src/ai/` (leaf-only, via `_main.js`) | As scoped. |

Later, not in this plan: controlled subcircuits (control dots on a box), parameters, adjoint, renaming that updates references, a library section in exported JSON.

## 5. Open questions (with the default this plan assumes)

1. **Box size:** a box covers *all* of the saved circuit's rows, idle ones included. *Default: yes.*
2. **Debugger:** stepping walks through a box's inner columns, so the state shown is exact. *Default: yes; "step over box" is phase 6.*
3. **Built-ins QFT2 and Grover2:** rebuild them correctly, or remove them? *Default: rebuild from `src/algorithms/`.*
4. **Circuits from outside the library:** circuits loaded from a URL or file carry their own copy of each definition, so the row-count warning cannot reach them, and they keep running their copy. *Default: accept this.*
5. **Phase 2 changes step counts:** making the virtual column per column changes debugger step counts and breakpoint indices for existing circuits that have two or more gates in a column. *Default: accept, because it fixes B4; any saved breakpoints are re-checked.*
