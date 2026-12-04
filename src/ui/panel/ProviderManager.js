// =============================================================================
// src/ui/panel/ProviderManager.js
// -----------------------------------------------------------------------------
// Collapsible provider manager under the connection bar: lists custom
// providers (Remove), and a form to add an OpenAI-compatible endpoint (name,
// base URL, optional API key) with a cost/usage disclaimer. Adding a provider
// makes it the active one (AIStatus.addProvider).
// =============================================================================

import { elementFactory, labelled, titled } from './_domHelpers.js';

export const PROVIDER_DISCLAIMER = "Requests go straight from your browser to this provider using your API key. The provider may charge you or count these requests toward your key's usage limits, as set by its own policy. The key is stored in this browser's local storage.";

export function ProviderManager({ doc, aiStatus }) {
  const make = elementFactory(doc);
  const el = make('div', 'insights-providers');
  el.style.display = 'none';
  const list = make('ul', 'insights-provider-list');
  const field = (className, type, placeholder, label, tip) => {
    const input = make('input', className);
    input.type = type;
    input.placeholder = placeholder;
    input.setAttribute('aria-label', label);
    titled(input, tip);
    return input;
  };
  const nameInput = field('insights-provider-name', 'text', 'My provider', 'Provider name', 'Optional display name; if left blank the endpoint host is used');
  const urlInput = field('insights-provider-url', 'text', 'https://api.openai.com/v1', 'Base URL', 'OpenAI-compatible endpoint, must start with http:// or https://. Requests go straight from this browser to it');
  const keyInput = field('insights-provider-key', 'password', 'optional', 'API key', 'Optional. Stored in this browser\'s localStorage in plain text and removed together with the provider');
  keyInput.autocomplete = 'off';
  const addButton = make('button', 'insights-provider-add', 'Add');
  addButton.type = 'button';
  titled(addButton, 'Save this provider and make it the active one');
  const error = make('p', 'insights-provider-error');
  error.setAttribute('role', 'alert');
  const form = make('div', 'insights-provider-form');
  form.appendChild(labelled(make, 'Name', nameInput));
  form.appendChild(labelled(make, 'Base URL', urlInput));
  form.appendChild(labelled(make, 'API key', keyInput));
  form.appendChild(addButton);
  const disclaimer = make('p', 'insights-disclaimer muted', PROVIDER_DISCLAIMER);
  for (const e of [make('h4', 'insights-provider-heading', 'Custom providers (OpenAI-compatible)'), list, form, error, disclaimer]) el.appendChild(e);

  let listSignature = null;

  function add() {
    const result = aiStatus.addProvider({ name: nameInput.value, baseUrl: urlInput.value, apiKey: keyInput.value });
    error.textContent = result.ok ? '' : result.error;
    if (!result.ok) return result;
    nameInput.value = '';
    urlInput.value = '';
    keyInput.value = '';
    update();
    return result;
  }
  addButton.addEventListener('click', add);
  for (const input of [nameInput, urlInput, keyInput]) input.addEventListener('keydown', (e) => { if (e.key === 'Enter') add(); });

  function update() {
    const custom = aiStatus.providers.filter((p) => p.kind !== 'ollama');
    const next = JSON.stringify(custom.map((p) => [p.id, p.name, p.baseUrl]));
    if (next === listSignature) return;
    listSignature = next;
    list.textContent = '';
    if (!custom.length) { list.appendChild(make('li', 'insights-empty muted', 'No custom providers yet. Ollama (local) is always available.')); return; }
    for (const p of custom) {
      const item = make('li', 'insights-provider-item');
      item.appendChild(make('span', 'insights-provider-label', `${p.name} (${p.baseUrl})`));
      const remove = make('button', 'insights-provider-remove', 'Remove');
      remove.type = 'button';
      titled(remove, 'Delete this provider, its saved API key and model choice; if it is active, Ollama becomes active');
      remove.dataset.provider = p.id;
      remove.setAttribute('aria-label', `Remove ${p.name}`);
      remove.addEventListener('click', () => { aiStatus.removeProvider(p.id); update(); });
      item.appendChild(remove);
      list.appendChild(item);
    }
  }

  const isOpen = () => el.style.display !== 'none';
  const open = () => { el.style.display = ''; update(); };
  const close = () => { el.style.display = 'none'; };
  const toggle = () => { if (isOpen()) close(); else open(); };

  update();
  return { el, list, nameInput, urlInput, keyInput, addButton, error, disclaimer, add, update, isOpen, open, close, toggle };
}
