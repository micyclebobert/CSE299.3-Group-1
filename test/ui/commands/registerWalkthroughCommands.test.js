import { test } from 'node:test';
import { deepStrictEqual } from 'assert';
import { CommandRegistry } from '../../../src/ui/commands/CommandRegistry.js';
import { registerWalkthroughCommands } from '../../../src/ui/commands/registerWalkthroughCommands.js';

test('one umbrella command plus one per walkthrough, all under Help', () => {
  const r = new CommandRegistry();
  const calls = [];
  registerWalkthroughCommands(r, { list: () => [{ id: 'x', title: 'X' }, { id: 'y', title: 'Y' }], open: (id) => calls.push(id), showWelcome: () => calls.push('welcome') });
  r.run('help.walkthrough'); r.run('help.walkthrough.y');
  deepStrictEqual(calls, ['welcome', 'y']);
  deepStrictEqual(r.list().map((c) => c.category), ['Help', 'Help', 'Help']);
});
