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

// The Vitest JSON is controller-observed evidence, not a model verdict. A
// substring match, duplicate case, skipped case or same ID in another file
// must never satisfy an acceptance scenario.
export function exactPassedScenarios(report, { expectedFile, ids }) {
 if (!report || report.success !== true || !Array.isArray(report.testResults) ||
     typeof expectedFile !== 'string' || !expectedFile.startsWith('/') ||
     !Array.isArray(ids) || !ids.length || new Set(ids).size !== ids.length ||
     ids.some(id=>typeof id !== 'string' || !/^[A-Za-z0-9_-]+$/.test(id))) {
  throw Error('Invalid passing component report or scenario inventory');
 }
 const files=report.testResults;
 const target=files.filter(file=>file?.name===expectedFile);
 if(target.length!==1 || target[0].status!=='passed' || !Array.isArray(target[0].assertionResults)){
  throw Error('Exact passing component report file missing or duplicated');
 }
 const result={},used=new Set();
 for(const id of ids){
  const pattern=new RegExp('(?<![A-Za-z0-9_-])'+id+'(?![A-Za-z0-9_-])');
  const matches=files.flatMap(file=>Array.isArray(file?.assertionResults)?
   file.assertionResults.filter(test=>typeof test?.title==='string'&&pattern.test(test.title)).map(test=>({file,test})):[]);
  if(matches.length!==1 || matches[0].file!==target[0] || matches[0].test.status!=='passed'){
   throw Error('Scenario lacks one exact passing test in the locked component file: '+id);
  }
  if(used.has(matches[0].test))throw Error('One assertion cannot satisfy multiple acceptance scenarios: '+id);
  used.add(matches[0].test);
  result[id]=matches[0].test.title;
 }
 return Object.freeze(result);
}

// This operation is explicit about the difference between the supervised
// controller-apply artifact and a launch-ready, all-role, founder-tested pilot.
export function pilotRoleCoverage(agentRuns) {
 const requiredRoles=['maya-ai-pm','arjun-cpto','iris-design','kiran-pjm-a','leela-pjm-b','dev-coder','tara-database','ravi-integration','quinn-qa','rex-reviewer','sam-release'];
 const observed=new Set(agentRuns.map(run=>run.role));
 return {
  requiredRoles,
  observedRoles:requiredRoles.filter(role=>observed.has(role)),
  unobservedRoles:requiredRoles.filter(role=>!observed.has(role)),
  fullAutonomousPilotProven:false,
  founderPreviewVerified:false,
  launchReady:false
 };
}
