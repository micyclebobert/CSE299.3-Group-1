import { test } from 'node:test';
import { strictEqual, ok } from 'assert';
import { helpSetup } from '../../../src/ui/learn/helpSetup.js';
import { CommandRegistry } from '../../../src/ui/commands/CommandRegistry.js';
import { walkthroughDefs } from '../../../src/ui/learn/walkthroughDefs.js';
import { makeEl } from '../../helpers/fakeDom.js';
import { bellApp } from '../../helpers/analysisFixtures.js';

test('registers the shortcut sheet and every walkthrough command, and exposes the list', () => {
  const body = makeEl('body');
  const doc = { createElement: makeEl, body, querySelector: () => null, addEventListener() {}, defaultView: null };
  const commands = new CommandRegistry();
  const api = helpSetup(bellApp({ onRender() {} }), { commands, doc, showWelcome() {}, showDocument() {} });
  ok(commands.get('help.shortcuts'));
  ok(commands.get('help.walkthrough'));
  for (const d of walkthroughDefs) ok(commands.get(`help.walkthrough.${d.id}`), d.id);
  strictEqual(api.list().length, walkthroughDefs.length);
});
