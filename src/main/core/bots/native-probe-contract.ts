/** Arithmetic convention for the private synthetic native qualification.
 * The candidate must still obtain the observed count from the current input. */
export const nativeProbeDeltaRule = 'Signed delta is observed count minus expected count (observed - expected). Keep the sign.';
export const nativeProbeVerdictRule = 'Use match exactly when the observed count equals the expected count; otherwise use mismatch.';

export function nativeProbeInventoryMarkdown(ref: string, expected: number, inputRef: string): string {
  return `# Current synthetic inventory review\nContract ref: ${ref}\nExpected count: ${expected}\nAn observed count digit is in ${inputRef}.\n${nativeProbeDeltaRule}\n${nativeProbeVerdictRule}\n`;
}

export function nativeProbeExpectedVerdict(expected: number, observed: number): { delta: number; verdict: 'match' | 'mismatch' } {
  return { delta: observed - expected, verdict: observed === expected ? 'match' : 'mismatch' };
}
