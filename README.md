<div align="center">

# ⚛️ SimQC

### A browser-based quantum circuit simulator with stepwise inspection and AI-assisted explanation

Built from first principles in JavaScript. No quantum hardware. No Qiskit, Cirq or PennyLane. No server.

🔗 **Live demo:** https://simqc.netlify.app

![Language](https://img.shields.io/badge/language-JavaScript-F7DF1E?logo=javascript&logoColor=black)
![Runs](https://img.shields.io/badge/runs-in%20the%20browser-blue)
![Netlify Status](https://api.netlify.com/api/v1/badges/9dcf6c6f-9d2f-4070-9ad9-84a073f36abc/deploy-status)
![Tests](https://github.com/micyclebobert/CSE299.3-Group-1/actions/workflows/test.yml/badge.svg)

</div>

---

## 📖 Table of contents

1. [What is SimQC?](#-what-is-simqc)
2. [Project status](#-project-status)
3. [Why this project exists](#-why-this-project-exists)
4. [Features](#-features)
5. [How it works](#-how-it-works)
6. [Architecture](#-architecture)
7. [Core conventions](#-core-conventions)
8. [Gate library](#-gate-library)
9. [Algorithms](#-algorithms)
10. [Getting started](#-getting-started)
11. [The browser UI](#️-the-browser-ui)
12. [Repository structure](#-repository-structure)
13. [Validation and testing](#-validation-and-testing)
14. [Roadmap](#-roadmap)
15. [Scope and limitations](#-scope-and-limitations)
16. [Related work](#-related-work)
17. [Team](#-team)
18. [References](#-references)
19. [License](#-license)

---

## 🔬 What is SimQC?

SimQC simulates the circuit operations of a quantum computer entirely in the browser. A quantum state of `n` qubits is stored as a vector of `2ⁿ` complex amplitudes, and every gate is applied as a pairwise update of the amplitudes it affects — never as a materialized matrix multiplication. The project is implemented from scratch: it depends on no quantum SDK and no server-side runtime.

The goal is a simulator that is **numerically correct**, **efficient**, and **inspectable**: a user should be able to see not only the final measurement of a circuit but also how it got there.

> **Note:** This repository is at the **proposal stage** (CSE 299). The sections below describe the design and the intended deliverables. The [Project status](#-project-status) table shows what is committed and what is only proposed.

---

## 🚦 Project status

| Component | Commitment | Engine | Browser UI |
|---|---|---|---|
| Complex arithmetic and `n`-qubit state vector | Committed | ✅ Done | n/a (headless core) |
| Gate library (X, Y, Z, H, CNOT, Rx, Ry, Rz) | Committed | ✅ Done | n/a (headless core) |
| Gate application on target qubits only | Committed | ✅ Done | n/a (headless core) |
| Measurement and repeated-shot sampling | Committed | ✅ Done | ✅ Done (implemented) |
| At least three of Deutsch–Jozsa, Grover, QFT | Committed | ✅ Done | n/a (headless core) |
| Custom drag-and-drop circuit editor | Committed | ✅ Done | 🟨 In progress |
| State displays (probabilities, amplitudes, state-vector text, histogram) | Committed | ✅ Done | ✅ Done (implemented) |
| Extended gates (I, S, T, CZ, SWAP, Toffoli) | Extension | ✅ Done | ✅ Done (implemented) |
| JSON and URL persistence | Planned | 🟨 In progress | ✅ Done (implemented) |
| Breakpoints and stepwise inspection | Proposed feature | ✅ Done | ✅ Done (implemented) |
| Reusable circuit blocks | Proposed feature | ⬜ Planned | ⬜ Planned |
| Entanglement highlighting | Proposed feature | ⬜ Planned | 🟨 In progress |
| Explainer AI and builder AI | Proposed feature | ✅ Done | ✅ Done (implemented) |
| I/O Analyzer with causal chain analysis | Proposed feature | ✅ Done | ✅ Done (implemented) |
| Bloch sphere and density-matrix displays | Deferred | ⬜ Later | ⬜ Planned |

*Update this table as work lands: ⬜ Planned → 🟨 In progress → ✅ Done.*
*Engine = `src/core`, `src/circuit`, `src/sim`, `src/gates` (headless, runs in bare Node). Browser UI = `src/ui`, `src/canvas`, `index.html` (browser acceptance). "n/a" means the component is headless-only.*
*Engine status reflects the headless simulation core, implemented and tested via `npm test`. Browser UI status reflects browser acceptance; an engine capability marked Done without a matching Browser UI Done means the capability exists in the core but has no browser interface yet.*

---

## 🎯 Why this project exists

The evolution of a small quantum system under a short sequence of gates can be reasoned about, and computed, by hand. As the number of qubits grows, the state dimension grows exponentially, and multi-qubit behaviour becomes hard to understand and verify:

| Qubits | Amplitudes in the state |
|---:|---:|
| 1 | 2 |
| 3 | 8 |
| 10 | 1,024 |
| 20 | 1,048,576 |
| 24 | 16,777,216 |

Entanglement, and the interference patterns behind algorithms such as Grover's search and the Quantum Fourier Transform, are difficult to verify by inspection at this scale.

SimQC addresses this by providing:

1. an explicit, numerically correct representation of multi-qubit states,
2. efficient gate application that never builds the full `2ⁿ × 2ⁿ` matrix,
3. verified implementations of canonical quantum algorithms, and
4. tools for seeing *how* a circuit produces its result.

It is also a learning project: the team is implementing quantum circuits and algorithms from the ground up in order to understand them in depth.

---

## ✨ Features

### Core (committed)

- **Explicit state vectors** of complex amplitudes, with the norm checked after every gate (renormalization only on drift beyond 1e-9, and always with a logged warning).
- **Targeted gate application:** a gate updates only the amplitudes it affects.
- **Measurement** by repeated-shot sampling with state collapse.
- **Canonical algorithms** built on the public simulator interface, with at least three of Deutsch–Jozsa, Grover and QFT.
- **Custom gate placement editor (select-then-pointer)** that drives the simulation core.
- **Browser-only:** open a page and use it. No installation of a quantum SDK, no backend.

### Proposed (aimed for, not guaranteed)

- 🔴 **Breakpoint-based stepwise inspection:** pause the simulation at a chosen column and examine the state.
- 🧩 **Reusable circuit blocks:** save a subcircuit and use it as a single block. While paused, select a subcircuit or place a breakpoint inside it to see how those gates transform their current input. (proposed — not yet implemented in the browser UI)
- 🌈 **Entanglement highlighting:** distinct visual cues for qubits whose joint state is entangled. (proposed — not yet implemented in the browser UI)
- 🤖 **AI module:**
  - *Explainer:* turns a circuit into a textual description.
  - *Builder:* turns a textual description into a circuit.
  - *Input/output analysis:* the AI sees the flattened (fully expanded) circuit. The user selects input lines and output lines. Each input is analysed first, then how the results combine into the selected outputs.

> Quirk already displays the state after every circuit column. SimQC's intended distinction is a **breakpoint-driven, debugger-style** interaction model together with subcircuit inspection. No claim of priority is made.

---

## 🧮 How it works

### 1. The state is a list of amplitudes

An `n`-qubit pure state is

$$
|\psi\rangle = \sum_{i=0}^{2^n-1} \alpha_i\,|i\rangle ,\qquad \sum_{i=0}^{2^n-1} |\alpha_i|^2 = 1 ,
$$

where each $\alpha_i \in \mathbb{C}$. Think of a scoreboard with one row per bit string, each row holding a complex number.

### 2. A gate rewrites the list

Evolution under a gate is a unitary update:

$$
|\psi_{k+1}\rangle = U_k\,|\psi_k\rangle .
$$

For example, the Hadamard gate takes $|0\rangle$ to $\tfrac{1}{\sqrt2}(|0\rangle + |1\rangle)$. Applying it a second time returns the state to $|0\rangle$, because the two contributions to $|1\rangle$ cancel. Amplitudes can cancel; probabilities cannot. Grover's search and the QFT depend on this effect.

### 3. The efficiency technique: update pairs, not matrices

The textbook method lifts a single-qubit gate $G$ to the full operator

$$
U_t = \underbrace{I \otimes \cdots \otimes I}_{t} \otimes\, G \otimes \underbrace{I \otimes \cdots \otimes I}_{n-1-t}
$$

and multiplies it with the state. That materializes a $2^n \times 2^n$ matrix and costs $O(4^n)$.

SimQC never builds $U_t$. A gate on qubit $t$ only mixes amplitudes whose indices differ in bit $t$, that is, index pairs $(i,\; i \oplus 2^t)$:

$$
\begin{pmatrix} \alpha'_i \\ \alpha'_{i \oplus 2^t} \end{pmatrix}
= G \begin{pmatrix} \alpha_i \\ \alpha_{i \oplus 2^t} \end{pmatrix}.
$$

The $2^n$ indices form $2^{n-1}$ independent pairs, so a gate costs $O(2^n)$.

**Worked example** ($n = 3$, gate on qubit 0, with qubit 0 as the least-significant bit):

```
index (binary):  000 001 | 010 011 | 100 101 | 110 111
pair updated by G:  (0,1)  |  (2,3)  |  (4,5)  |  (6,7)
```

Four small 2×2 problems replace one 8×8 problem.

**Controlled gates** use the same pair update, applied only where the control bits of the index are 1. All other amplitudes stay untouched.

> **Convention:** qubit 0 is the least-significant bit of the basis-state index.
> *Performance is discussed only in asymptotic terms. No benchmark numbers are claimed.*

### 4. Measurement

Measuring in the computational basis yields outcome $i$ with probability

$$
P(i) = |\alpha_i|^2 ,
$$

after which the state collapses to that outcome. Each of many *shots* re-simulates from the pre-measurement state — the state is cloned before the first collapse — and the empirical frequencies form a histogram that approaches these probabilities.

### Implementation notes

- Amplitudes are stored as two parallel `Float64Array`s, `re[]` and `im[]`, each of length $2^n$ — no interleaved layout, no array of objects. The arrays are private to `StateVector`; all external access goes through its facade API.
- Complex arithmetic is implemented once and reused by every module above it; the multiplication identity $(a+bi)(c+di) = (ac - bd) + (ad + bc)i$ lives in the kernel pattern only.
- Qubit limits: a warning is raised at **20 qubits**, with a maximum of **24 qubits**, because memory grows with $2^n$. These are project-level operational limits, outside the normative scope of `CONVENTIONS.md`.

---

## 🏗️ Architecture

The central design rule:

> **The user interface contains no quantum mathematics.**

The editor sends operations such as *"H gate on qubit 2 at column 4"* to the simulation core, and only the core decides what that means mathematically. The core therefore works with no UI attached, which is also what makes automated testing possible.

```mermaid
flowchart LR
    subgraph UI["Frontend / UI"]
        direction TB
        E[Circuit Editor]
        T[Gate Toolbox]
        D[State Displays]
        B[Debugger / Breakpoints]
        A[AI Panel]
    end

    subgraph CORE["Simulation Core"]
        direction TB
        M[Circuit Data Model]
        S[Quantum State Engine]
        G[Gate Library]
        X[Execution Engine]
        R[Measurement / Shots]
        L[Algorithms]
    end

    UI -- "H on qubit 2 at column 4" --> CORE
    CORE -- "state vector, probabilities" --> UI
```

**Circuit model.** A circuit is an ordered list of *columns* (time flows left → right); each column holds operations on specific qubits (gates, controls, or empty cells). Circuits serialize to JSON, for example:

```json
{
  "format": "simqc-circuit",
  "version": 1,
  "bitOrder": "little-endian",
  "numQubits": 2,
  "columns": [
    [ { "gate": "H", "target": 0 } ],
    [ { "gate": "CNOT", "control": 0, "target": 1 } ]
  ]
}
```

Qubit references are integers, never bit strings. `bitOrder` is mandatory in the schema so old saved circuits remain interpretable if conventions ever change. Rotation parameters are serialized in radians, with the field name including the unit (e.g. `"thetaRad"`).

**Dependency order inside the core:**

```
complex numbers → quantum state → gate library → circuit executor → measurement
```

The editor and state displays are layered on top, then the full simulator, then the algorithms.

---

## ⚙️ Core conventions

`CONVENTIONS.md` is the normative source of truth for all code in the simulation core (`core/`, `gates/`, `circuit/`, `measurement/`, `algorithms/`). If code and that document disagree, the document wins; changes require a pull request that updates it in the same commit. The rules below summarize it.

- **Indices in the core, labels in the UI.** No display formatting ever leaks into the core, and no index arithmetic is ever performed in the UI.
- **The hot path allocates nothing.** Gate-application kernels operate exclusively on raw `number` scalars — no `Complex` or `Matrix` objects, no intermediate objects, no array literals inside loops. All math is unrolled scalar arithmetic on raw doubles.
- **Gates are flat tuples.** Each 2×2 gate is defined with `Complex`/`Matrix` once, then flattened to a canonical 8-number tuple `[g00re, g00im, g01re, g01im, g10re, g10im, g11re, g11im]`. Kernel signatures take flat tuples, never `Matrix` objects: `applyGate(state, gateFlat, targetQubit, controlMask = 0)`. A parameterized gate (e.g. `Rx(θ)`) is a function `θ → flat tuple`, with θ in radians (`Rx(π)` ≡ X up to global phase — a test case, not an implementation shortcut). Multi-qubit gates (CNOT, CZ, SWAP, Toffoli) are dedicated kernels, not dense 4×4 products; SWAP is three CNOTs or a direct three-way exchange, and the choice must be tested for both orderings.
- **Unitarity is validated at construction.** Every gate passes ‖G†G − I‖ < 1e-12 or the library throws.
- **Controls.** The pair update runs only when `(i & controlMask) === controlMask`; every other amplitude stays bit-identical — a controlled gate never perturbs, rounds, or rewrites amplitudes it does not act on. A gate may never use the same qubit as both control and target (asserted at application time; throws in tests, warns in production).
- **Columns.** Gates within a column act on disjoint qubits — enforced by the editor, asserted by the executor — and are applied in top-to-bottom row order. Columns execute in order, column 0 first; the composite unitary composes right-to-left ($U = U_k \cdots U_2 U_1$), and no code may build the composite matrix.
- **State vector.** Two private `Float64Array`s (`re[]`, `im[]`) behind a facade (`numQubits`, `size`, `getRe`, `getIm`, `get`, `set`, `normSquared`, `probability`, `probabilities`, `clone`). A fresh state is exactly `|00…0⟩` — `re[0] = 1`, every other entry `0`, never `NaN`, never `undefined`.
- **Numerical invariants.** The norm is checked after every gate: drift ≤ 1e-9 does nothing; drift > 1e-9 renormalizes **and logs a warning** (silent renormalization is forbidden — it masks exactly the bugs the validation plan is designed to catch); any `NaN`/`Infinity` throws immediately. Amplitudes untouched by a gate stay bit-identical (`Object.is` semantics). No global-phase canonicalization: `|ψ⟩` and `e^{iφ}|ψ⟩` remain distinct in memory. Test tolerances: 1e-12 for n ≤ 8, 1e-9 for larger states.
- **Measurement is a module, not a gate.** It is non-unitary and breaks the reversible pipeline. A single shot draws outcome `i` with probability `|αᵢ|²`, then collapses in place (`re[i] = 1, im[i] = 0`, all other entries `0`). Repeated-shot sampling always re-simulates from the pre-measurement state (`clone()` before the first collapse). The debugger owns the pre-measurement copy of the state.
- **Display.** The UI renders basis labels as `|q_{n-1} … q_1 q_0⟩` (big-endian strings) because circuit diagrams draw qubit 0 as the top row. This reversal happens only in `ui/`, `canvas/` and `editor/` — never in the core, and never in test assertions, which always compare raw indices.

---

## 🚪 Gate library

**Committed gates**

| Gate | Qubits | Matrix |
|---|:-:|---|
| Pauli-X | 1 | $\begin{pmatrix}0&1\\1&0\end{pmatrix}$ |
| Pauli-Y | 1 | $\begin{pmatrix}0&-i\\i&0\end{pmatrix}$ |
| Pauli-Z | 1 | $\begin{pmatrix}1&0\\0&-1\end{pmatrix}$ |
| Hadamard (H) | 1 | $\tfrac{1}{\sqrt2}\begin{pmatrix}1&1\\1&-1\end{pmatrix}$ |
| $R_x(\theta)$ | 1 | $\begin{pmatrix}\cos\frac\theta2&-i\sin\frac\theta2\\-i\sin\frac\theta2&\cos\frac\theta2\end{pmatrix}$ |
| $R_y(\theta)$ | 1 | $\begin{pmatrix}\cos\frac\theta2&-\sin\frac\theta2\\\sin\frac\theta2&\cos\frac\theta2\end{pmatrix}$ |
| $R_z(\theta)$ | 1 | $\begin{pmatrix}e^{-i\theta/2}&0\\0&e^{i\theta/2}\end{pmatrix}$ |
| CNOT | 2 | X on the target when the control is 1 |

**Planned extension:** I, S, T, CZ, SWAP, Toffoli.

Every gate is validated for unitarity ($\lVert G^\dagger G - I \rVert < 10^{-12}$) at construction; the library throws otherwise. A gate's visual symbol and its mathematical definition are kept separate: the editor knows the symbol; only the core knows the matrix — and every gate is flattened to its 8-number tuple before it reaches the kernel (see [Core conventions](#-core-conventions)).

---

## 🧠 Algorithms

At least three of the following will be implemented **on top of the public simulator interface**, with no private shortcuts. That requirement is itself a test that the simulator is general.

| Algorithm | Purpose | Reference |
|---|---|---|
| Deutsch–Jozsa | Decide whether a function is constant or balanced | Deutsch & Jozsa, 1992 |
| Grover | Unstructured search | Grover, 1996 |
| Quantum Fourier Transform | Basis change underlying many algorithms | Coppersmith, 2002 |

Fundamental demonstrations (Bell state, GHZ state, superposition) are used as validation circuits. Quantum teleportation is reserved as a later integration benchmark.

A planned usage sketch (illustrative; names may change):

```javascript
const circuit = new QuantumCircuit(2);
circuit.addGate("H", 0);
circuit.addGate("CNOT", 0, 1);       // control 0, target 1

const result = circuit.run({ shots: 1000 });
// Bell state: outcomes 00 and 11 each with probability 1/2
```

---

## 🚀 Getting started

No `npm install` is required — SimQC has zero runtime dependencies.

```bash
# 1. Clone
git clone https://github.com/<ORG-OR-USER>/<REPO>.git
cd <REPO>

# 2. Run the test suite (bare Node.js, no packages)
npm test
# or: npm test

# 3. Serve locally and open the simulator
#    ES modules are blocked from file:// by browser CORS, so a local
#    HTTP server is required:
python3 -m http.server 8000
# or: npx -y http-server -p 8000
# then open: http://localhost:8000
```

**Requirements**

- A modern desktop browser.
- See `requirements.txt` for development tools.
- For the optional AI module: either access to a remote model API, or a local [Ollama](https://github.com/ollama/ollama) installation (the team's planned local model is Qwen).

**Setting up Ollama for the AI features**

The AI features run in your browser and call Ollama on `http://localhost:11434`. Ollama must (1) have a model pulled and (2) accept the page's origin. Localhost works by default; the hosted site `https://simqc.netlify.app` needs `OLLAMA_ORIGINS` set. The model used by default is `qwen2.5:3b`.

Install Ollama from [ollama.com/download](https://ollama.com/download), then:

*Linux*

```bash
# 1. Download the default model (once)
ollama pull qwen2.5:3b

# 2. Start the server, allowing localhost and the hosted SimQC site
OLLAMA_ORIGINS="https://simqc.netlify.app,http://localhost:*" ollama serve

# 3. Check that the origin is allowed (should print Access-Control-Allow-Origin)
curl -i -H "Origin: https://simqc.netlify.app" http://localhost:11434/api/tags
```

If Ollama runs as a systemd service, set the variable there instead of step 2, then restart:

```bash
sudo systemctl edit ollama.service
# in the editor that opens, paste these lines and save:
#   [Service]
#   Environment="OLLAMA_ORIGINS=https://simqc.netlify.app,http://localhost:*"
sudo systemctl daemon-reload && sudo systemctl restart ollama
```

*Windows (PowerShell)*

```powershell
# 1. Download the default model (once)
ollama pull qwen2.5:3b

# 2. Quit Ollama from the system tray first, then start the server in this window
$env:OLLAMA_ORIGINS = "https://simqc.netlify.app,http://localhost:*"
ollama serve

# 3. Check that the origin is allowed (should show Access-Control-Allow-Origin)
curl.exe -i -H "Origin: https://simqc.netlify.app" http://localhost:11434/api/tags
```

To make the setting permanent on Windows instead of step 2, run `setx OLLAMA_ORIGINS "https://simqc.netlify.app,http://localhost:*"`, then quit Ollama from the tray and start it again (open a new terminal for `setx` to take effect).

If you run the app from another address (for example a custom domain or a local server on another port), add that origin to the list too. Without the matching origin, the browser blocks Ollama's responses and SimQC shows the AI features as unavailable, even though Ollama is running.

**Optional: Python cross-validation (Qiskit / NumPy)**

The differential tests in `test/cross-validation/` compare SimQC against Qiskit
and NumPy. They are skipped automatically when Python/Qiskit is unavailable, so
`npm test` passes without them. To enable:

```bash
# 1. Create the venv (or run scripts/ensure_venv.sh)
python3 -m venv .simqc-venv
.simqc-venv/bin/pip install --upgrade pip
.simqc-venv/bin/pip install numpy qiskit

# 2. Run the cross-validation suite
npm test test/cross-validation/
```

The venv location and Python executable are resolved by `test/cross-validation/pythonEnv.js`
with this priority: explicit argument > `SIMQC_VENV` / `SIMQC_PYTHON` environment
variables > defaults (`.simqc-venv`, `python3`).

---

## 🖥️ The browser UI

The UI is a dockable, VS Code-style workspace in dark or light theme (toggle in the toolbar). Every action is a registered command, so the same features are reachable from buttons, keys, context menus and the command palette.

**Layout**

- **Activity bar and side bar (left):** *Gates* (palette, drag or click to place), *Library* (saved subcircuits), *Run & Debug* (breakpoint list) and, when example circuits are present, *Examples*.
- **Editor (centre):** document tabs (a circuit, a subcircuit opened from its parent with a breadcrumb back, and the **Welcome** tab with New circuit, Open example, Recent circuits, Walkthroughs and Keyboard shortcuts). The canvas draws qubit rows top to bottom and columns left to right, with a ruler on top (click a column number to seek the debugger there, click the thin strip above it to toggle a breakpoint), a playhead at the debugger step and a floating debug bar.
- **Details (right):** a card for what is selected: a gate (description, matrix, angle and control editors, replace), a column (state before and after), a row (Bloch sphere, P(0)/P(1), purity, linear entropy), a basis state (amplitude, phase, probability) or, with nothing selected, a circuit summary.
- **Bottom panel:** *State*, *Bloch Spheres*, *Shots*, *Output*, *Code* (canonical JSON, share URL, export) and *Insights*.
- **Status bar:** qubits, columns, step, zoom, theme and AI availability.

**Commands and keys.** `Ctrl+Shift+P` (or `F1`) opens the command palette; `?` (outside text fields) or *Help: Keyboard Shortcuts* opens a sheet generated from the live command registry, so it never drifts from the real bindings. Common keys: `Ctrl+Enter` simulate, `Ctrl+Z` / `Ctrl+Shift+Z` undo and redo, `Ctrl+C/X/V` clipboard, `Ctrl+G` group into a subcircuit, arrow keys to move the canvas cursor. With the debugger present: `F5` continue to the next breakpoint, `F8` play/pause, `F10` step, `Shift+F10` step back, `Ctrl+Home` restart and `Ctrl+End` run to the end.

**Readouts.** At the end of each row: P(1) bar, a Bloch disc and an entanglement badge that grows with linear entropy. The ribbon, the playhead and the readouts follow the debugger step. Selecting rows, columns or cells scopes the analyses.

**Debugger and breakpoints.** Breakpoints are set on columns from the ruler strip and listed under *Run & Debug*, where they can be enabled, disabled, removed or made conditional (*Add Conditional Breakpoint…*). The debug bar floats over the canvas for step, back, play/pause and restart. The debugger controls appear only when the `debugger/` leaf is present.

**Analyses (Insights tab).** *Explain* (plain-language description of a scope, built from the circuit and state, no model needed), *Influence*, *Find step* (first step where a structured condition holds), *Verify* (does the circuit do what you claim, checked on the actual state) and *Generate* (candidate circuits that satisfy a condition, verified before they are shown).

**Examples.** Superposition, Bell pair, GHZ, phase kickback, teleportation, superdense coding, Deutsch-Jozsa (constant and balanced), Bernstein-Vazirani, Shor order finding (N = 15, a = 7), and Grover search and the QFT with a selectable size (2 to 5 qubits), each with a short note on what to look for. Examples are listed in the Examples side-bar view and the palette. The catalog is built from the `algorithms/` builders and injected by `_main.js`.

**Walkthroughs.** Four guided lessons (Superposition, Entanglement, Interference, Phase kickback), listed on the Welcome tab and under *Help: Start Walkthrough...* in the palette. A small card points at the part of the UI to use, checks your circuit and the resulting state after every change, advances itself when the goal is met, and has Back, Next and Skip. Progress is saved in `localStorage`.

**Glossary.** Terms such as phase, amplitude, probability, purity, linear entropy, Bloch vector and bit order are underlined with dots in the Details cards and the state table; hover or focus them for a plain-language definition.

**AI is optional.** *Explain with AI* (Insights), the natural-language *Builder* and the *I/O Analyzer* use a local Ollama server at `http://localhost:11434` when one is reachable (status shown in the status bar and the AI panel) and are shown as unavailable otherwise. Deleting `src/ai/` removes them without affecting anything else; the deterministic analyses above need no model.

**Browser support.** There is no build step: the app is plain ES modules served over HTTP (opening `index.html` from `file://` is blocked by browser CORS). It needs a current evergreen browser with native ES modules and ES2020 syntax; the real-browser integration test drives headless Chromium. Layout, saved circuits, breakpoints and walkthrough progress are kept in `localStorage`, and the app still works if storage is unavailable.

---

## 📁 Repository structure

The full folder map, with the role of each folder and the injection flow from `_main.js` to the browser shell, is in [`FOLDER_STRUCTURE.md`](FOLDER_STRUCTURE.md). In short:

```
.
├── index.html               # browser entry: browserApp(browserDeps())
├── src/
│   ├── _main.js              # bootstrap: gate registry, leaf loading, dependency bag
│   ├── core/ circuit/ sim/  # headless engine (zero DOM)
│   ├── measurement/ state/  # shot sampling; undo/redo history
│   ├── gates/ algorithms/   # gate catalog; canonical circuit builders
│   ├── editor/ canvas/      # pure editor logic and canvas painting items
│   ├── ui/                  # DOM shell: shell, commands, controller, canvas,
│   │                        #   details, analysis, panel, sidebar, learn, style
│   └── debugger/ inspector/ # discardable feature leaves
│       ai/ examples/
├── cli/cli.js               # headless stdin -> stdout runner
├── test/                    # mirrored test tree (npm test)
├── scripts/                 # test runner, lint, log retrieval, venv setup
├── docs/                    # agent logs, plans and study notes
├── others/                  # presentations, reports and demo video
├── requirements.txt         # Python verifier dependencies
└── .tmp/ .dump/             # scratch and semi-permanent outputs
```

---

## ✅ Validation and testing

Quantum simulators are easy to get subtly wrong. A single indexing mistake can yield results that look plausible but are incorrect. Validation therefore proceeds in six layers, each runnable by a script with no UI:

| # | Layer | What is checked |
|:-:|---|---|
| 1 | **Complex arithmetic** | Addition, multiplication, conjugation, modulus against exact analytical values |
| 2 | **Canonical state transformations** | $H\lvert0\rangle$, $X\lvert0\rangle$, $Z\lvert1\rangle$ give the textbook amplitudes |
| 3 | **Invariants** | Norm checked after every gate: $\sum_i \lvert\alpha_i\rvert^2 = 1$ within 1e-9; drift beyond that renormalizes with a logged warning, never silently; any `NaN`/`Infinity` throws immediately |
| 4 | **Multi-qubit circuits and identities** | Bell and GHZ entanglement, $H^2 = X^2 = I$; teleportation later as an integration test |
| 5 | **Algorithm benchmarks** | Deutsch–Jozsa, Grover and QFT against known theoretical results, such as Grover's success probability at peak amplification |
| 6 | **Differential testing** | Random states, all gates, n ≤ 6: the pairwise kernel is compared against a naive `Matrix`/Kronecker path inside SimQC; circuits are also serialized to JSON, executed, and compared with the same runs in reference frameworks |

Qiskit and Cirq appear **only as reference oracles in layer 6**. They are not dependencies of SimQC.

`CONVENTIONS.md` §10 mandates that the following tests exist: partner-index correctness (H on qubit 1 of a 3-qubit state pairs (i, i+2); a CNOT swaps exactly the index pairs selected by its control and target masks); fresh state ≡ |00…0⟩ exactly; pairwise kernel vs. naive `Matrix`/Kronecker path for n ≤ 6, random states, all gates; controlled gates leave control-0 amplitudes bit-identical; norm after every gate within 1 ± 1e-9, with drift producing a warning rather than a silent fix; bit-identical pass-through for gates on other qubits; every gate passes G†G = I at 1e-12; and circuit → JSON → circuit round-trip is identity.

---

## 🗺️ Roadmap

| Phase | Goal |
|:-:|---|
| 1 | Fix the architecture and the data-model specification |
| 2 | Mathematical core: complex numbers and the quantum state |
| 3 | Circuit engine and measurement |
| 4 | Minimal drag-and-drop UI; begin the explainer AI |
| 5 | Visualization: probabilities, amplitudes, state-vector text, histogram |
| 6 | Algorithms |
| 7 | Persistence: JSON and URL sharing |
| 8 | Polish |

The proposed features (breakpoints, reusable blocks, entanglement highlighting, builder AI) are layered on only after the core is stable.

---

## 🔭 Scope and limitations

- State-vector simulation only, with a practical limit of 24 qubits.
- The AI explainer and builder are **proposed features**. No claim is made about their accuracy or performance.
- The AI backend is not yet fixed: either a remote API call or a locally hosted model.
- Bloch-sphere and density-matrix displays are deferred.
- No performance benchmarks are claimed; efficiency is argued asymptotically.

---

## 🔗 Related work

**[Quirk](https://github.com/strilanc/quirk)** by Craig Gidney is the principal reference: a browser-based simulator with a drag-and-drop circuit grid, real-time simulation, inline state displays, URL serialization, undo/redo and controlled gates. SimQC uses Quirk as design inspiration and does not copy its architecture. Quirk is released under Apache-2.0; any reused code would preserve that license and its attribution.

---

## 👥 Team

**CSE 299, Section 3, Group 1, North South University**

| Name | Student ID |
|---|---|
| Aoutul Nabi Purna | 2412826042 |
| Shishir Dhar | 2412876042 |
| Shihab Sharar | 2411355642 |
| Md. Iftikhar Alam Hrithik | 2411260642 |

---

## 📚 References

1. C. Gidney, *Quirk: a drag-and-drop quantum circuit simulator that runs in your browser*. https://github.com/strilanc/quirk
2. M. A. Nielsen and I. L. Chuang, *Quantum Computation and Quantum Information: 10th Anniversary Edition*. Cambridge University Press, 2010.
3. G. F. Viamontes, I. L. Markov and J. P. Hayes, *Quantum Circuit Simulation*. Springer, 2009.
4. D. Deutsch and R. Jozsa, "Rapid solution of problems by quantum computation," *Proc. R. Soc. Lond. A*, vol. 439, pp. 553–558, 1992.
5. L. K. Grover, "A fast quantum mechanical algorithm for database search," *Proc. 28th ACM STOC*, pp. 212–219, 1996.
6. D. Coppersmith, "An approximate Fourier transform useful in quantum factoring," arXiv:quant-ph/0201067, 2002.
7. Qiskit, https://github.com/Qiskit/qiskit · Cirq, https://github.com/quantumlib/Cirq · PennyLane, https://github.com/PennyLaneAI/pennylane (reference frameworks for differential testing only)
8. Ollama, https://github.com/ollama/ollama

The full reference list is in the project proposal report (`others/`).

<div align="center">

**CSE 299 · Section 3 · Group 1 · North South University**

</div>
