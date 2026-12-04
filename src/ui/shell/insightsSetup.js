// =============================================================================
// src/ui/shell/insightsSetup.js
// -----------------------------------------------------------------------------
// Wires the Insights tab: builds the analysis context from injected objects
// (controller, ai bundle, analytic table), registers the analyses (each also
// becomes an "Analyze: ..." command) and the AI commands, and creates
// the panel. `ai` is null when the ai/ leaf is absent: AI analyses then do not
// apply and the status reads "AI: not installed".
// =============================================================================

import { AnalysisRegistry } from '../analysis/AnalysisRegistry.js';
import { explainAnalysis } from '../analysis/analyses/explainAnalysis.js';
import { explainAIAnalysis } from '../analysis/analyses/explainAIAnalysis.js';
import { influenceAnalysis } from '../analysis/analyses/influenceAnalysis.js';
import { findStepAnalysis } from '../analysis/analyses/findStepAnalysis.js';
import { verifyAnalysis } from '../analysis/analyses/verifyAnalysis.js';
import { generateAnalysis } from '../analysis/analyses/generateAnalysis.js';
import { Scope } from '../analysis/Scope.js';
import { AIStatus } from '../panel/AIStatus.js';
import { InsightsPanel } from '../panel/InsightsPanel.js';

const ANALYSES = [explainAnalysis, explainAIAnalysis, influenceAnalysis, findStepAnalysis, verifyAnalysis, generateAnalysis];

export function insightsSetup(app, { commands, rootEl, doc = document, ai = null, providerStatus = null, analytic = null, storage = null, showTab = () => {}, refresh = () => {}, onStatusChange = () => {} }) {
  const aiStatus = new AIStatus(ai ? providerStatus : null, { storage, onChange: () => { panel?.refresh(); onStatusChange(); } });
  const registry = new AnalysisRegistry(commands);
  const ctx = {
    app,
    ai: ai && aiStatus.installed ? ai : null,
    analytic,
    getModel: () => aiStatus.getModel(),
    getProvider: () => { const { kind, baseUrl, apiKey } = aiStatus.provider; return { kind, baseUrl, apiKey }; },
    getScope: () => Scope.fromSelection(app.getSelection(), app.currentCircuit, app.getCurrentStep(), app.getTotalSteps?.(), app.describeStep?.() ?? null),
    askCondition: (scope) => panel.askCondition(scope),
    askPrompt: () => panel.askPrompt(),
    goToStep: (step) => { app.seekDebugger(step); },
    applyCircuit: (circuit) => { app.applyCircuit(circuit); app.draw(); refresh(); },
    runAnalysis: (id) => { showTab(); return panel.run(id); },
  };
  for (const analysis of ANALYSES) registry.register(analysis, ctx);
  commands.register({
    id: 'ai.refreshStatus', title: 'Check Connection', category: 'AI',
    when: () => aiStatus.installed,
    run: () => { aiStatus.refresh(); },
  });
  commands.register({
    id: 'ai.pickModel', title: 'Choose Model…', category: 'AI',
    when: () => aiStatus.installed,
    run: () => {
      showTab();
      const select = rootEl?.querySelector?.('.insights-model');
      if (select && typeof select.focus === 'function') select.focus();
    },
  });
  commands.register({
    id: 'ai.manageProviders', title: 'Manage Providers…', category: 'AI',
    when: () => aiStatus.installed,
    run: () => { showTab(); panel?.manager.open(); },
  });
  const panel = rootEl ? InsightsPanel(rootEl, { registry, ctx, app, aiStatus, doc }) : null;
  if (panel) app.onRender(() => { panel.refresh(); });
  // The first probe is lazy: it runs after load, never blocking startup.
  aiStatus.refresh();
  return { panel, registry, aiStatus, ctx };
}
