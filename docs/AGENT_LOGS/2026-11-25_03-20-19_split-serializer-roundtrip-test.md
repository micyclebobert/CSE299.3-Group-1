Title: Split serializer-roundtrip.test.js into round-trip and validation test files

Summary:
Split test/cross-validation/serializer-roundtrip.test.js (410 lines) into two focused test files under the 400-line cap:

1. test/cross-validation/serializer-roundtrip.test.js (389 lines) — round-trip integrity tests: fixture-based round-trip across all M1 fixtures, canonical key order, anti-controls round-trip, SWAP target2 round-trip, parameterized gates round-trip, multi-qubit round-trip. Contains the collectFixtures() and assertKeyOrder() helpers.

2. test/cross-validation/serializer-validation.test.js (264 lines) — validation tests: fromJson rejects missing/invalid format, version, bitOrder, numQubits, non-array columns, unexpected fields in gate/control descriptors, malformed gate/control fields, non-string/empty input, non-object top-level values; plus sanity round-trip of a valid circuit.

Verification: npm test passes with 1114 pass, 0 fail, 23 skipped (Shor's tests).
