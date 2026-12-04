Title: Merge origin/main into main

Summary:
Merged 13 incoming AI commits. Resolved conflicts in src/ai/AIExplainer.js (kept the new health-check, fallback-model and streaming flow plus the local strict and gateDescriptions options) and test/ai/AIExplainer.test.js (took upstream tests, re-added the strict and gateDescriptions tests, deduplicated fetch-mock helpers to stay under 400 lines). npm test: 2017 pass, 0 fail.
