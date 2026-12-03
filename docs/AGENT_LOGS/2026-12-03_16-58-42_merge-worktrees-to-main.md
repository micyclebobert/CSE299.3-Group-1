Title: Merge feature worktrees to main branch

Summary:
Merged three feature worktrees into main:

1. fix-io-analyzer-ui-overflow (ash-apple) — fixed I/O Analyzer UI overflow (index.html + agent log)
2. move-local-storage-to-subtab (bouncy-nautilus) — moved local storage to subtab (index.html + agent log)
3. add-markdown-preview-to-ai-explainer (lyrical-voyage) — added markdown preview to AI explainer (index.html, src/ui/aiExplainerView.js, new src/ui/markdownPreview.js, new test/ui/markdownPreview.test.js + agent log)

The lyrical-voyage worktree had uncommitted changes which were committed before merging. A merge conflict in index.html (CSS .io-row/.io-output and new .ai-preview block) was resolved by keeping the branch's .ai-preview styles and merging the .io-row/.io-output differences.

All three branches merged via --no-ff; working tree clean; main is 6 commits ahead of origin/main.

npm test: all non-Qiskit tests pass. Qiskit cross-validation tests fail due to a pre-existing environment path bug (doubled C:\\C:\\ path to qiskit-differential.py). The aiExplainerView.test.js "gate description keys match registered IDs in template fallback" failure is also pre-existing on main (verified identical failure on pre-merge commit 11c45de).
