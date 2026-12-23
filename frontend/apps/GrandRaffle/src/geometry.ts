// Segment zero begins at twelve o'clock. Center the target under the fixed pointer.
export function landing(index: number, count: number) {
  return 360 * (8 - (index + 0.5) / count);
}
