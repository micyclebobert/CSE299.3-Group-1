// =============================================================================
// src/ui/analysis/AnalysisRegistry.js
// -----------------------------------------------------------------------------
// Table of analyses: { id, title, needsAI, applicable(scope, ctx), run(scope, ctx)
// -> Promise<Result> }. Each registered analysis also becomes the command
// "Analyze: <title>" on a CommandRegistry (acts on the current selection).
// ctx.getScope() supplies the scope for commands; ctx.runAnalysis(id) (if given) runs and
// shows the analysis, otherwise ctx.onResult(result) receives the output.
// =============================================================================

import { Result } from './Result.js';
import { Scope } from './Scope.js';

export class AnalysisRegistry {
  constructor(commands = null) {
    this._analyses = new Map();
    this._commands = commands;
  }

  register(analysis, ctx = {}) {
    if (!analysis || typeof analysis.id !== 'string' || !analysis.id) throw new Error('Analysis needs an id');
    if (typeof analysis.run !== 'function') throw new Error(`Analysis ${analysis.id} needs run()`);
    if (this._analyses.has(analysis.id)) throw new Error(`Duplicate analysis ${analysis.id}`);
    const entry = { title: analysis.id, needsAI: false, applicable: () => true, ...analysis };
    this._analyses.set(entry.id, entry);
    if (this._commands) this._registerCommand(entry, ctx);
    return this;
  }

  _registerCommand(entry, ctx) {
    this._commands.register({
      id: `analyze.${entry.id}`,
      title: `Analyze: ${entry.title}`,
      category: 'Analyze',
      when: () => this._runnable(entry, ctx),
      run: () => {
        if (typeof ctx.runAnalysis === 'function') { ctx.runAnalysis(entry.id); return; }
        this.run(entry.id, ctx.getScope(), ctx).then((r) => { if (r) ctx.onResult?.(r); });
      },
    });
  }

  _runnable(entry, ctx) {
    if (typeof ctx.getScope !== 'function') return false;
    return entry.applicable(ctx.getScope(), ctx) === true;
  }

  has(id) { return this._analyses.has(id); }
  get(id) { return this._analyses.get(id) ?? null; }
  list() { return [...this._analyses.values()]; }

  applicableFor(scope, ctx = {}) { return this.list().filter((a) => a.applicable(scope, ctx) === true); }

  // Resolves with a normalized Result (thrown errors become status 'error'), or null when the
  // analysis was cancelled (run() returned null, e.g. the condition dialog was dismissed).
  async run(id, scope, ctx = {}) {
    const a = this._analyses.get(id);
    if (!a) return Result.error(id, id, `Unknown analysis ${id}`);
    const scopeText = Scope.describe(scope);
    try {
      const raw = await a.run(scope, ctx);
      if (raw === null) return null;
      return Result.normalize({ id: a.id, title: a.title, scopeText, ...raw });
    } catch (e) {
      return Result.error(a.id, a.title, e?.message ?? String(e), scopeText);
    }
  }
}
