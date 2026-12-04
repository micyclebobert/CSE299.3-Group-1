// =============================================================================
// src/ui/panel/AIConnectionBar.js
// -----------------------------------------------------------------------------
// The top bar of the Insights tab: Provider select, Model select, status chip
// (click = re-check) and the "Providers…" toggle. With no models (offline,
// empty, still checking) the model select shows one disabled "Nothing found"
// option. update() repaints from the AIStatus model.
// =============================================================================

import { elementFactory, labelled, titled } from './_domHelpers.js';

export function AIConnectionBar({ doc, aiStatus, onManage = () => {} }) {
  const make = elementFactory(doc);
  const el = make('div', 'insights-ai');
  const providerSelect = make('select', 'insights-provider');
  providerSelect.id = 'insights-provider';
  providerSelect.setAttribute('aria-label', 'AI provider');
  titled(providerSelect, 'Which AI provider Generate and the AI analyses use: built-in local Ollama or a custom OpenAI-compatible endpoint');
  providerSelect.addEventListener('change', () => { aiStatus.setProvider(providerSelect.value); });
  const modelSelect = make('select', 'insights-model');
  modelSelect.id = 'insights-model';
  modelSelect.setAttribute('aria-label', 'AI model');
  titled(modelSelect, 'Model used for AI requests. Disabled until the provider lists a model; your choice is remembered per provider');
  modelSelect.addEventListener('change', () => { aiStatus.setModel(modelSelect.value); });
  const chip = make('button', 'chip insights-ai-chip');
  chip.type = 'button';
  chip.id = 'insights-ai-chip';
  chip.addEventListener('click', () => { aiStatus.refresh(); });
  const manageButton = make('button', 'insights-manage', 'Providers…');
  manageButton.type = 'button';
  titled(manageButton, 'Add or remove custom OpenAI-compatible providers');
  manageButton.id = 'insights-manage';
  manageButton.addEventListener('click', () => { onManage(); });
  el.appendChild(labelled(make, 'Provider', providerSelect));
  el.appendChild(labelled(make, 'Model', modelSelect));
  el.appendChild(chip);
  el.appendChild(manageButton);

  const option = (value, text) => { const o = make('option', '', text); o.value = value; return o; };

  function update() {
    el.style.display = aiStatus.installed ? '' : 'none';
    providerSelect.textContent = '';
    for (const p of aiStatus.providers) providerSelect.appendChild(option(p.id, p.name));
    providerSelect.value = aiStatus.provider.id;
    chip.textContent = aiStatus.label();
    chip.title = aiStatus.title();
    chip.dataset.state = aiStatus.state;
    const models = aiStatus.models;
    modelSelect.textContent = '';
    if (models.length === 0) {
      modelSelect.appendChild(option('', aiStatus.state === 'checking' ? 'Checking…' : 'Nothing found'));
      modelSelect.value = '';
      modelSelect.disabled = true;
      return;
    }
    for (const m of models) modelSelect.appendChild(option(m, m));
    modelSelect.value = aiStatus.getModel();
    modelSelect.disabled = false;
  }

  update();
  return { el, providerSelect, modelSelect, chip, manageButton, update };
}
