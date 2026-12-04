Title: Clarify ket order in the AI explainer prompt

Summary:
The explainer prompt said "little-endian indexing: row 0 is the least-significant bit" while the state summaries it carries write kets big-endian, |q_{n-1} ... q_0>, which a model could misread. The prompt now says row 0 is the top row and the rightmost ket digit, with a 2-row example. `PROMPT_VERSION` in `src/ai/AIExplainer.js` is bumped to '2' so cached explanations from the old wording are not reused. Tests: updated the hardcoded cache keys, changed the prompt-version-bump test to use '3', and added a check for the new wording. `AIBuilder` keeps its "little-endian" wording, which describes the JSON schema's `bitOrder`, not ket labels.
