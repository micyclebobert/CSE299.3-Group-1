// Big-endian ket label for a basis-state index: index 5 on 3 rows -> "|101⟩" (|q2 q1 q0⟩).
// UI-only formatting; the core works in indices.
export function ketLabel(index, numQubits) {
  return `|${index.toString(2).padStart(Math.max(1, numQubits), '0')}⟩`;
}
