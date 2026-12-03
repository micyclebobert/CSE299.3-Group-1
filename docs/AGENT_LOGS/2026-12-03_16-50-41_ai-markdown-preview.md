Title: Add markdown preview for AI explainer output in right panel

Summary:
- Created src/ui/markdownPreview.js: zero-dependency markdown-to-HTML converter supporting headings, bold, italic, inline code, fenced code blocks, unordered/ordered lists, blockquotes, links, horizontal rules, and HTML escaping. Pure function `renderMarkdown(md)` with named export.
- Modified src/ui/aiExplainerView.js: added an `aiPreview` div container alongside the existing `aiOutput` text container. Added `showText()` for loading/error/empty states and `showMarkdown()` to render explainer output as HTML via renderMarkdown(). Backward compatible: aiOutput.textContent is still populated for all states.
- Modified index.html: added CSS styles for .ai-preview and all markdown elements (headings, strong, em, code, pre, ul/ol, blockquote, hr, links) matching the dark-mode theme.
- Created test/ui/markdownPreview.test.js: 17 tests covering all markdown conversion features including AI explainer-style output.
- All 17 markdown preview tests pass; existing aiExplainerView tests pass (context summary test confirms backward compatibility). Pre-existing failures in cross-validation tests are environment issues (missing Python/CLI files), unrelated to this change.
