import { test } from 'node:test';
import { strictEqual } from 'assert';
import { resultText } from '../../../src/ui/analysis/resultText.js';
import { Result } from '../../../src/ui/analysis/Result.js';

test('resultText lists title, summary and every section kind', () => {
  const r = Result.normalize({ id: 'a', title: 'Explain', scopeText: 'row q0', summary: 'Done.', sections: [
    { heading: 'Text', text: 'hello' }, { heading: 'List', items: ['x', 'y'] }, { heading: 'Table', table: { columns: ['a', 'b'], rows: [['1', '2']] } },
  ] });
  strictEqual(resultText(r), 'Explain (row q0)\nDone.\n\nText\nhello\n\nList\n- x\n- y\n\nTable\na\tb\n1\t2');
});
