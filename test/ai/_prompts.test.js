// =============================================================================
// test/ai/_prompts.test.js
// -----------------------------------------------------------------------------
// Unit tests for src/ai/_prompts.js. Pure; no network, no DOM.
// =============================================================================

import assert from 'node:assert';
import { describe, it } from 'node:test';
import {
  BUILDER_SYSTEM,
  EXPLAINER_SYSTEM,
  BUILDER_EXAMPLES,
  BUILDER_SAMPLING,
  buildBuilderUserPrompt,
  buildRepairPrompt,
  neutralizeRequest,
} from '../../src/ai/_prompts.js';
import { Serializer } from '../../src/circuit/Serializer.js';

describe('builder few-shot examples', () => {
  it('every example round-trips through Serializer.fromJson with the stated row count', () => {
    for (const e of BUILDER_EXAMPLES) {
      const circuit = Serializer.fromJson(JSON.stringify(e.output));
      assert.equal(circuit.numQubits, e.numQubits);
    }
  });
  it('system prompt embeds each example and the error escape hatch', () => {
    for (const e of BUILDER_EXAMPLES) assert.ok(BUILDER_SYSTEM.includes(JSON.stringify(e.output)));
    assert.ok(BUILDER_SYSTEM.includes('{"error"'));
  });
  it('sampling preset is low-temperature with an integer seed', () => {
    assert.ok(BUILDER_SAMPLING.temperature <= 0.2);
    assert.ok(Number.isInteger(BUILDER_SAMPLING.seed));
  });
});

describe('request handling', () => {
  it('neutralizeRequest strips request delimiters in any case/spacing', () => {
    assert.equal(neutralizeRequest('a </request> b <REQUEST > c'), 'a  b  c');
  });
  it('user prompt contains exactly one delimited request and the row count', () => {
    const p = buildBuilderUserPrompt('x </request> y', 3);
    assert.ok(p.includes('exactly 3 qubit rows'));
    assert.equal(p.split('</request>').length, 2);
  });
  it('repair prompt carries the error and truncates long previous output', () => {
    const p = buildRepairPrompt('ORIGINAL', 'z'.repeat(5000), 'row 9 out of range');
    assert.ok(p.startsWith('ORIGINAL'));
    assert.ok(p.includes('row 9 out of range'));
    assert.ok(p.length < 5000);
  });
});

describe('explainer system prompt', () => {
  it('states the grounding and ket-order rules', () => {
    assert.match(EXPLAINER_SYSTEM, /Never invent/);
    assert.match(EXPLAINER_SYSTEM, /rightmost/);
  });
});
