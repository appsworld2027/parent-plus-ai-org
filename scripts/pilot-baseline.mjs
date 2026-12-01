export function assertPilotBaseline({mode,sourceSha,diagnosticBaselineSha}) {
  if (mode === 'discovery-diagnostic' && sourceSha !== diagnosticBaselineSha) {
    const error = new Error('Discovery diagnostic must reuse the exact previously baseline-qualified source SHA');
    error.code = 'DIAGNOSTIC_BASELINE_MISMATCH';
    throw error;
  }
  return true;
}
