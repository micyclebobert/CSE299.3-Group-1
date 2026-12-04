// =============================================================================
// src/ui/panel/markdownPreview.js
// -----------------------------------------------------------------------------
// Zero-dependency markdown-to-HTML converter for rendering AI explainer
// output in the right panel. DOM-free; runs in bare Node.js. Pure functions,
// named export `renderMarkdown`.
// =============================================================================

const ESCAPE_MAP = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, (ch) => ESCAPE_MAP[ch]);
}

function escapeInline(text) {
  return escapeHtml(text);
}

// Returns the index of the ')' balancing the '(' at `open`, or -1.
function findClosingParen(text, open) {
  let depth = 0;
  for (let k = open; k < text.length; k += 1) {
    if (text[k] === '(') depth += 1;
    else if (text[k] === ')') {
      depth -= 1;
      if (depth === 0) return k;
    }
  }
  return -1;
}

// Allow http(s)/mailto, or scheme-less relative and fragment URLs.
function isSafeUrl(rawUrl) {
  // eslint-disable-next-line no-control-regex
  const url = rawUrl.replace(/[\u0000-\u001f\u007f\s]+/g, '');
  if (url === '') return false;
  if (/^(https?|mailto):/i.test(url)) return true;
  if (/^(#|\/|\.\/|\.\.\/)/.test(url)) return true;
  const colon = url.indexOf(':');
  const stop = url.search(/[/?#]/);
  return colon === -1 || (stop !== -1 && stop < colon);
}

function inline(text) {
  let out = '';
  let i = 0;
  const n = text.length;
  while (i < n) {
    const ch = text[i];
    // Bold: **text**
    if (text.startsWith('**', i)) {
      const close = text.indexOf('**', i + 2);
      if (close !== -1) {
        out += '<strong>' + inline(text.slice(i + 2, close)) + '</strong>';
        i = close + 2;
        continue;
      }
      out += escapeInline('**');
      i += 2;
      continue;
    }
    // Italic: *text*
    if (ch === '*') {
      const close = text.indexOf('*', i + 1);
      if (close !== -1 && close > i + 1) {
        out += '<em>' + inline(text.slice(i + 1, close)) + '</em>';
        i = close + 1;
        continue;
      }
      out += escapeInline(ch);
      i += 1;
      continue;
    }
    // Inline code: `code`
    if (ch === '`') {
      const close = text.indexOf('`', i + 1);
      if (close !== -1 && close > i + 1) {
        out += '<code>' + escapeInline(text.slice(i + 1, close)) + '</code>';
        i = close + 1;
        continue;
      }
      out += escapeInline(ch);
      i += 1;
      continue;
    }
    // Link: [text](url)
    if (ch === '[') {
      const linkEnd = text.indexOf(']', i + 1);
      if (linkEnd !== -1 && text[linkEnd + 1] === '(') {
        const parenEnd = findClosingParen(text, linkEnd + 1);
        if (parenEnd !== -1) {
          const rawUrl = text.slice(linkEnd + 2, parenEnd);
          const linkText = inline(text.slice(i + 1, linkEnd));
          out += isSafeUrl(rawUrl)
            ? '<a href="' + escapeInline(rawUrl) + '" rel="noopener noreferrer">' + linkText + '</a>'
            : linkText;
          i = parenEnd + 1;
          continue;
        }
      }
    }
    out += escapeInline(ch);
    i += 1;
  }
  return out;
}

function isFenceBlock(lines, start) {
  const first = lines[start];
  return /^```\s*(\w*)\s*$/.test(first);
}

function parseBlock(lines) {
  const blocks = [];
  let i = 0;
  const n = lines.length;
  while (i < n) {
    const line = lines[i];
    if (line.trim() === '') {
      i += 1;
      continue;
    }
    // Fenced code block
    if (isFenceBlock(lines, i)) {
      const langMatch = lines[i].match(/^```\s*(\w*)\s*$/);
      const lang = langMatch ? langMatch[1] : '';
      const end = lines.indexOf('```', i + 1);
      const codeLines = end !== -1 ? lines.slice(i + 1, end) : lines.slice(i + 1);
      const code = codeLines.join('\n');
      blocks.push({ type: 'code', lang, code });
      i = end !== -1 ? end + 1 : n;
      continue;
    }
    // Horizontal rule
    if (/^---+\s*$/.test(line) || /^\*\*\*+\s*$/.test(line)) {
      blocks.push({ type: 'hr' });
      i += 1;
      continue;
    }
    // Blockquote
    if (/^>\s/.test(line)) {
      const quoteLines = [];
      while (i < n && /^>\s/.test(lines[i])) {
        quoteLines.push(lines[i].replace(/^>\s*/, ''));
        i += 1;
      }
      blocks.push({ type: 'blockquote', inner: parseBlock(quoteLines) });
      continue;
    }
    // Heading
    const hMatch = line.match(/^(#{1,6})\s+(.*)$/);
    if (hMatch) {
      blocks.push({ type: 'heading', level: hMatch[1].length, text: hMatch[2] });
      i += 1;
      continue;
    }
    // List (unordered - or ordered N.)
    const ulMatch = line.match(/^(\s*)[-*+]\s+(.*)$/);
    const olMatch = line.match(/^(\s*)\d+\.\s+(.*)$/);
    if (ulMatch || olMatch) {
      const isUl = !!ulMatch;
      const indent = (isUl ? ulMatch : olMatch)[1];
      const items = [];
      const baseIndent = indent.length;
      while (i < n) {
        const m = isUl
          ? lines[i].match(/^(\s*)[-*+]\s+(.*)$/)
          : lines[i].match(/^(\s*)\d+\.\s+(.*)$/);
        if (!m) break;
        if (m[1].length < baseIndent) break;
        items.push(m[2]);
        i += 1;
      }
      blocks.push({ type: isUl ? 'ul' : 'ol', items });
      continue;
    }
    // Paragraph (gather consecutive non-blank non-list lines)
    const paraLines = [];
    while (i < n && lines[i].trim() !== ''
      && !isFenceBlock(lines, i)
      && !/^---+\s*$/.test(lines[i])
      && !/^>\s/.test(lines[i])
      && !/^(#{1,6})\s+(.*)$/.test(lines[i])
      && !/^(\s*)[-*+]\s+(.*)$/.test(lines[i])
      && !/^(\s*)\d+\.\s+(.*)$/.test(lines[i])) {
      paraLines.push(lines[i]);
      i += 1;
    }
    if (paraLines.length > 0) {
      blocks.push({ type: 'paragraph', text: paraLines.join(' ') });
    }
  }
  return blocks;
}

function renderBlock(block) {
  switch (block.type) {
    case 'heading': {
      const h = 'h' + block.level;
      return '<' + h + '>' + inline(block.text) + '</' + h + '>';
    }
    case 'paragraph':
      return '<p>' + inline(block.text) + '</p>';
    case 'code': {
      const langClass = block.lang ? ' language-' + block.lang : '';
      return '<pre><code class="code-block' + langClass + '">' + escapeHtml(block.code) + '</code></pre>';
    }
    case 'hr':
      return '<hr>';
    case 'blockquote': {
      const inner = block.inner.map(renderBlock).join('');
      return '<blockquote>' + inner + '</blockquote>';
    }
    case 'ul': {
      const items = block.items.map((t) => '<li>' + inline(t) + '</li>').join('');
      return '<ul>' + items + '</ul>';
    }
    case 'ol': {
      const items = block.items.map((t) => '<li>' + inline(t) + '</li>').join('');
      return '<ol>' + items + '</ol>';
    }
    default:
      return '';
  }
}

/**
 * Convert markdown text to HTML.
 *
 * @param {string} md - markdown source
 * @returns {string} HTML
 */
export function renderMarkdown(md) {
  if (typeof md !== 'string') return '';
  const lines = md.split('\n');
  const blocks = parseBlock(lines);
  return blocks.map(renderBlock).join('');
}

export { renderMarkdown as markdownPreview };
