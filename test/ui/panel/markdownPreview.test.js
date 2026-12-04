import { test } from 'node:test';
import { strictEqual, ok, deepStrictEqual } from 'assert';
import { renderMarkdown } from '../../../src/ui/panel/markdownPreview.js';

test('renderMarkdown returns empty string for empty input', () => {
  strictEqual(renderMarkdown(''), '');
});

test('renderMarkdown returns empty string for non-string input', () => {
  strictEqual(renderMarkdown(null), '');
  strictEqual(renderMarkdown(undefined), '');
});

test('renderMarkdown renders plain paragraph', () => {
  const html = renderMarkdown('Hello world');
  strictEqual(html, '<p>Hello world</p>');
});

test('renderMarkdown renders headings', () => {
  const h1 = renderMarkdown('# Heading 1');
  strictEqual(h1, '<h1>Heading 1</h1>');
  const h2 = renderMarkdown('## Heading 2');
  strictEqual(h2, '<h2>Heading 2</h2>');
  const h3 = renderMarkdown('### Heading 3');
  strictEqual(h3, '<h3>Heading 3</h3>');
  const h6 = renderMarkdown('###### Heading 6');
  strictEqual(h6, '<h6>Heading 6</h6>');
});

test('renderMarkdown renders bold text', () => {
  const html = renderMarkdown('This is **bold** text');
  strictEqual(html, '<p>This is <strong>bold</strong> text</p>');
});

test('renderMarkdown renders italic text', () => {
  const html = renderMarkdown('This is *italic* text');
  strictEqual(html, '<p>This is <em>italic</em> text</p>');
});

test('renderMarkdown renders inline code', () => {
  const html = renderMarkdown('Use `code` here');
  strictEqual(html, '<p>Use <code>code</code> here</p>');
});

test('renderMarkdown renders unordered lists', () => {
  const html = renderMarkdown('- Item 1\n- Item 2\n- Item 3');
  strictEqual(html, '<ul><li>Item 1</li><li>Item 2</li><li>Item 3</li></ul>');
});

test('renderMarkdown renders ordered lists', () => {
  const html = renderMarkdown('1. First\n2. Second\n3. Third');
  strictEqual(html, '<ol><li>First</li><li>Second</li><li>Third</li></ol>');
});

test('renderMarkdown renders code blocks', () => {
  const html = renderMarkdown('```\ncode block\n```');
  strictEqual(html, '<pre><code class="code-block">code block</code></pre>');
});

test('renderMarkdown renders code blocks with language', () => {
  const html = renderMarkdown('```js\nconst x = 1;\n```');
  strictEqual(html, '<pre><code class="code-block language-js">const x = 1;</code></pre>');
});

test('renderMarkdown renders horizontal rules', () => {
  const html = renderMarkdown('---');
  strictEqual(html, '<hr>');
});

test('renderMarkdown renders blockquotes', () => {
  const html = renderMarkdown('> quoted text');
  ok(html.includes('<blockquote>'), 'contains blockquote');
  ok(html.includes('quoted text'), 'contains quoted text');
});

test('renderMarkdown renders links', () => {
  const html = renderMarkdown('Click [here](https://example.com)');
  strictEqual(html, '<p>Click <a href="https://example.com" rel="noopener noreferrer">here</a></p>');
});

test('renderMarkdown escapes HTML in plain text', () => {
  const html = renderMarkdown('<script>alert(1)</script>');
  strictEqual(html, '<p>&lt;script&gt;alert(1)&lt;/script&gt;</p>');
});

test('renderMarkdown renders multi-paragraph text', () => {
  const html = renderMarkdown('First paragraph.\n\nSecond paragraph.');
  ok(html.includes('<p>First paragraph.</p>'), 'first paragraph');
  ok(html.includes('<p>Second paragraph.</p>'), 'second paragraph');
});

test('renderMarkdown handles AI explainer style output', () => {
  const md = 'Context sent:\n  boundary=final\n  summaries=2\n\n- Step at virtual column 0: apply **Hadamard** on qubit row 0.\n- Step at virtual column 1: apply **CNOT** on qubit row 1.';
  const html = renderMarkdown(md);
  ok(html.includes('boundary=final'), 'context preserved');
  ok(html.includes('<strong>Hadamard</strong>'), 'bold gate name');
  ok(html.includes('<strong>CNOT</strong>'), 'bold CNOT');
  ok(html.includes('<ul>'), 'list rendered');
  ok(html.includes('<li>'), 'list items rendered');
});

export { renderMarkdown as markdownPreview };

test('renderMarkdown does not link unsafe schemes', () => {
  const urls = ['javascript:alert(1)', 'JavaScript:alert(1)', 'java\tscript:alert(1)', 'data:text/html,x', 'vbscript:x', ' javascript:x'];
  for (const u of urls) {
    const html = renderMarkdown('[x](' + u + ')');
    ok(!html.includes('<a'), u);
    ok(!html.includes('href'), u);
    ok(html.includes('x'), u);
  }
});

test('renderMarkdown links safe urls with rel', () => {
  const urls = ['http://a.com/p', 'https://a.com', 'mailto:a@b.c', '#frag', '/abs', './rel', '../rel', 'page.html', 'p?x=a:b'];
  for (const u of urls) {
    const html = renderMarkdown('[t](' + u + ')');
    ok(html.includes('<a href="' + u + '" rel="noopener noreferrer">t</a>'), u);
  }
});

test('renderMarkdown handles nested parentheses in urls', () => {
  strictEqual(renderMarkdown('[a](https://x.com/a_(b)) end'),
    '<p><a href="https://x.com/a_(b)" rel="noopener noreferrer">a</a> end</p>');
});

test('renderMarkdown does not link when parenthesis unbalanced', () => {
  const html = renderMarkdown('[a](https://x.com/a_(b)');
  ok(!html.includes('<a'));
});
