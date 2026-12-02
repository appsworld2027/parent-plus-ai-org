// Deterministic stage gates for the supervised synthetic pilot. These checks
// bind the controller's observed bytes; they do not qualify a model or approve release.
import { createHash } from 'node:crypto';
const digest = value => createHash('sha256').update(value).digest('hex');
const SHA256 = /^[a-f0-9]{64}$/;

export function captureStageLock(paths, read) {
 if (!Array.isArray(paths) || paths.length === 0 || new Set(paths).size !== paths.length ||
     paths.some(path => typeof path !== 'string' || !path)) throw Error('Invalid stage-lock paths');
 return Object.freeze(Object.fromEntries(paths.map(path => {
  const bytes = read(path);
  if (!(typeof bytes === 'string' || Buffer.isBuffer(bytes)) || Buffer.byteLength(bytes) === 0) {
   throw Error('Missing or empty locked artifact: ' + path);
  }
  return [path, digest(bytes)];
 })));
}

export function assertStageLock(lock, paths, read) {
 const observed = captureStageLock(paths, read);
 if (!lock || Object.keys(lock).sort().join('\u0000') !== Object.keys(observed).sort().join('\u0000')) {
  throw Error('Stage-lock artifact inventory mismatch');
 }
 for (const path of paths) {
  if (!SHA256.test(lock[path]) || lock[path] !== observed[path]) throw Error('Locked artifact changed: ' + path);
 }
 return true;
}

// Approval is a first-line protocol, never a substring search inside explanatory
// or quoted text. Conflicting or repeated decision markers fail closed.
export function exactPilotVerdict(report, marker, expected) {
 if (typeof report !== 'string' || !/^[A-Z_]+$/.test(marker) || !/^[A-Z_]+$/.test(expected)) return false;
 const lines = report.trim().split(/\r?\n/);
 if (lines[0] !== marker + ': ' + expected) return false;
 const otherMarker = new RegExp('(?:^|[^A-Z_])' + marker + '\\s*:', 'i');
 if (lines.slice(1).some(line => otherMarker.test(line))) return false;
 return lines.slice(1).some(line => /[a-zA-Z0-9]/.test(line));
}
