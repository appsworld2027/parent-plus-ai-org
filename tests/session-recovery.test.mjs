import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { parseDocument } from 'yaml'
import { assertNoCurrentAuthorityConflicts, currentAuthorityConflicts, latestExecutionCheckpoint, validateCheckpointFreshness, latestProgrammeCheckpoint, qualificationLedgerState, validateProgrammeRecovery, currentAdmissionState } from '../scripts/recovery-validation.mjs'

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')
const instructions = read('AGENTS.md')
const recovery = read('governance/SESSION_RECOVERY.md')

test('fresh-session recovery reads authority, durable checkpoint, live PR evidence, then history', () => {
  const authority = recovery.indexOf('## 1. Authoritative instructions and founder decisions')
  const checkpoint = recovery.indexOf('## 2. Latest active execution checkpoint and ledger')
  const live = recovery.indexOf('## 3. Current PR and CI evidence')
  const history = recovery.indexOf('## 4. Historical context last')
  assert.ok(authority >= 0 && authority < checkpoint && checkpoint < live && live < history)
  assert.match(instructions, /retrieve the exact current version from GitHub before acting/)
  assert.match(instructions, /governance\/SESSION_RECOVERY\.md/)
})

test('recovery points to the active programme, treats old branch as historical and retains owner authority', () => {
  assert.match(recovery, /appsworld2027\/parent-plus-ai-org/)
  assert.match(recovery, /issue #82/)
  assert.match(recovery, /ai-org:programme-recovery-v1/)
  assert.match(recovery, /codex\/phase3a-execution/)
  assert.match(recovery, /not an active recovery dependency/)
  assert.match(recovery, /governance\/phase3a-execution\.json/)
  assert.match(recovery, /governance\/PHASE_3A_CHECKPOINT\.md/)
  assert.match(recovery, /appsworld2027\/Parent-plus-/)
  assert.match(recovery, /ai-workspace\/development\/SHARED_DEVELOPMENT_WORKFLOW\.md/)
  assert.match(recovery, /MM\/development/)
  assert.match(recovery, /pilot NO-GO\/hold/)
  assert.match(recovery, /3a2d962cb3848fe6cb2fbdedda6a38cb812facae/)
  assert.match(recovery, /current `continuation` pointer/)
  assert.match(recovery, /710082b2d8cf3c1007086df31f87b34ae8e02573/)
})

test('stale or missing evidence and unresolved decision conflicts cannot be guessed through', () => {
  assert.match(recovery, /Check the reporting branch's current tip first/)
  assert.match(recovery, /Always query GitHub for live state/)
  assert.match(recovery, /If the ledger, Command Centre, PR, or CI evidence is missing or stale/)
  assert.match(recovery, /If current founder decisions or owner instructions conflict/)
  assert.match(recovery, /pause only the affected action for resolution/)
  assert.match(recovery, /at `main` for the currently adopted baseline/)
  assert.match(recovery, /treat its policy changes as proposals/)
  assert.match(recovery, /Do not infer that an old roadmap item, pilot plan, merged PR, or passing check lifts a newer hold/)
  assert.match(recovery, /automatically loaded.*explicitly retrieved/)
  assert.match(recovery, /npm run ai:recovery:smoke/)
})

test('freshness validator rejects missing or stale checkpoints and surfaces conflicting current authorities', () => {
  const ledger = { sprintId: 'test-sprint', batches: [{ taskId: 'latest-task', nextAction: 'continue test', status: 'successful' }] }
  const dashboard = 'test-sprint latest-task continue test'
  assert.throws(() => latestExecutionCheckpoint(null), /Missing durable execution ledger/)
  assert.throws(() => latestExecutionCheckpoint({ batches: [] }), /no actionable checkpoint/)
  assert.throws(() => validateCheckpointFreshness({ liveRefSha: 'new', fetchedRefSha: 'old', ledger, dashboard }), /does not match the live reporting branch tip/)
  assert.throws(() => validateCheckpointFreshness({ liveRefSha: 'same', fetchedRefSha: 'same', ledger, dashboard: 'stale dashboard' }), /missing, stale, or conflicts/)
  assert.deepEqual(currentAuthorityConflicts([
    { authority: 'founder', scope: 'shared-scope', value: 'approved' },
    { authority: 'owner', scope: 'shared-scope', value: 'hold' },
  ]), ['shared-scope'])
  assert.throws(() => assertNoCurrentAuthorityConflicts([
    { authority: 'founder', scope: 'shared-scope', value: 'approved' },
    { authority: 'owner', scope: 'shared-scope', value: 'hold' },
  ]), /Conflicting current founder\/owner decisions/)
  assert.deepEqual(currentAuthorityConflicts([
    { authority: 'owner', scope: 'shared-scope', value: 'hold' },
    { authority: 'historical', scope: 'shared-scope', value: 'approved' },
  ]), [], 'historical notes cannot override or conflict with current authority')
})

test('current ledger continuation supersedes a historical completed batch action', () => {
  const historical = { taskId: 'identity-assignment', nextAction: 'assign reviewer and role IDs', status: 'successful' }
  const continuation = { taskId: 'worker-auth-audit', nextAction: 'audit the existing worker authentication and sandbox path', status: 'ready' }
  const ledger = { sprintId: 'test-sprint', batches: [historical], continuation }
  assert.equal(latestExecutionCheckpoint(ledger), continuation)
  assert.equal(validateCheckpointFreshness({
    liveRefSha: 'same', fetchedRefSha: 'same', ledger,
    dashboard: `test-sprint ${continuation.taskId} ${continuation.nextAction}`,
  }), continuation)
  assert.throws(() => latestExecutionCheckpoint({ ...ledger, continuation: { taskId: 'worker-auth-audit' } }), /no actionable continuation checkpoint/)
})

const A='a'.repeat(40),B='b'.repeat(40),C='c'.repeat(40)
const pointer={schema:1,programme:82,mainSha:A,pr:178,headSha:B,ledgerPath:'trial/qualification-matrix.md',
  passed:12,total:33,nextCase:'Q-013',run:{id:42,headSha:C,status:'completed',conclusion:'failure'},nextAction:'Repair Q-013 from exact browser evidence'}
const comment=(p,id=3)=>({id,body:'<!-- ai-org:programme-recovery-v1\n'+JSON.stringify(p)+'\n-->'})
const fixtureLedger=Array.from({length:11},(_,i)=>'| Role '+(i+1)+' | '+Array.from({length:3},(_,j)=>{const n=i*3+j+1;return 'Q-'+String(n).padStart(3,'0')+(n<=12?' PASS 10/10':' PENDING')}).join(' | ')+' |').join('\n')
const input={checkpoint:latestProgrammeCheckpoint([comment(pointer)]),issue:{number:82,state:'open'},mainSha:A,
  pr:{number:178,state:'open',draft:true,head:{sha:B,ref:'trial-branch'}},run:{id:42,head_sha:C,head_branch:'trial-branch',status:'completed',conclusion:'failure'},ledger:fixtureLedger}
test('programme recovery uses newest marked checkpoint and exact current remote evidence',()=>{
  assert.equal(latestProgrammeCheckpoint([comment(pointer,8),comment({...pointer,passed:11},7)]).commentId,8)
  const x=validateProgrammeRecovery(input);assert.equal(x.passed,12);assert.equal(x.nextCase,'Q-013');assert.equal(x.qualification,false)
})
test('programme recovery does not trust stale main, PR, workflow or conflicting case counts',()=>{
  assert.throws(()=>validateProgrammeRecovery({...input,mainSha:C}),/main advanced/)
  assert.throws(()=>validateProgrammeRecovery({...input,pr:{...input.pr,head:{...input.pr.head,sha:C}}}),/PR changed/)
  assert.throws(()=>validateProgrammeRecovery({...input,run:{...input.run,conclusion:'success'}}),/Workflow evidence changed/)
  assert.throws(()=>validateProgrammeRecovery({...input,ledger:fixtureLedger.replace('Q-013 PENDING','Q-013 PASS 10/10')}),/conflicts/)
  assert.throws(()=>qualificationLedgerState(fixtureLedger.replace('Q-033','Q-032')),/duplicate/)
})
test('latest malformed checkpoint is rejected, not silently replaced by an older one',()=>{
  assert.throws(()=>latestProgrammeCheckpoint([{id:9,body:'<!-- ai-org:programme-recovery-v1\n{}\n-->'},comment(pointer,8)]),/invalid/)
  assert.throws(()=>latestProgrammeCheckpoint([]),/missing/)
})

test('newer unassessed programme comments require refreshed recovery evidence; pointer text grants no authority',()=>{
  assert.throws(()=>latestProgrammeCheckpoint([comment(pointer,8),{id:9,body:"new release hold"}]),/Newer unassessed programme comments/)
  const x=validateProgrammeRecovery(input);
  assert.equal(x.reportedNextAction,pointer.nextAction);
  assert.match(x.nextActionAuthority,/unverified comment/);
  assert.equal(x.nextAction,undefined);
})


test('historical qualification ledgers remain exact archived bytes and cannot confer current authority', () => {
  const dir = 'trial/branch-archive/programme-recovery/'
  const manifest = JSON.parse(read(dir+'manifest.json'))
  assert.equal(manifest.status, 'HOLD')
  assert.equal(manifest.currentQualificationVerified, false)
  assert.equal(manifest.productionReady, false)
  assert.equal(manifest.closedEvidencePR.state, 'closed')
  assert.notEqual(manifest.pointer.headSha, manifest.closedEvidencePR.head)
  for (const snapshot of manifest.snapshots) {
    const bytes = readFileSync(new URL('../'+dir+snapshot.path,import.meta.url))
    assert.equal(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex'), snapshot.blob)
    const result = qualificationLedgerState(bytes.toString('utf8'))
    assert.equal(result.total, snapshot.total)
    assert.equal(result.passed, snapshot.reportedPassed)
  }
})

test('live recovery proof is consolidated into an opt-in manual quality job', () => {
  const workflow = parseDocument(read('.github/workflows/quality.yml')).toJS()
  assert.equal(workflow.on.workflow_dispatch.inputs.live_recovery.default, false)
  assert.ok(Object.hasOwn(workflow.on,'pull_request'))
  assert.deepEqual(workflow.permissions,{contents:'read'})
  assert.match(workflow.jobs['recovery-live'].if,/github.event_name == 'workflow_dispatch' && inputs.live_recovery == true/)
  assert.equal(workflow.jobs['recovery-live'].steps.at(-1).run,'node scripts/fresh-recovery-smoke.mjs')
  assert.ok(workflow.jobs['recovery-live'].steps.every(step=>!step.env))
})

test('v2 recovers merged exact-main quality evidence without an obsolete draft branch',()=>{
  const repo='appsworld2027/parent-plus-ai-org';
  const ledger=read('governance/ROLE_QUALIFICATION_ADMISSION.json'), fixtures=read('governance/ROLE_QUALIFICATION_FIXTURES.json');
  const pointer={schema:2,programme:82,mainSha:A,pr:217,headSha:B,ledgerPath:'governance/ROLE_QUALIFICATION_ADMISSION.json',passed:0,total:33,nextCase:'Q-001',run:{id:42,headSha:A,status:'completed',conclusion:'success'},nextAction:'Resume bounded synthetic screens after provider admission'};
  const mark=p=>({id:10,body:'<!-- ai-org:programme-recovery-v2\n'+JSON.stringify(p)+'\n-->'});
  const checkpoint=latestProgrammeCheckpoint([comment({...pointer,schema:1},9),mark(pointer)]);
  const pr={number:217,state:'closed',merged:true,merge_commit_sha:A,base:{ref:'main',repo:{full_name:repo}},head:{sha:B,repo:{full_name:repo}}};
  const run={id:42,head_sha:A,head_branch:'main',status:'completed',conclusion:'success',path:'.github/workflows/quality.yml',repository:{full_name:repo},event:'push'};
  const jobs=[{name:'quality',run_id:42,status:'completed',conclusion:'success'}];
  const input={checkpoint,issue:{number:82,state:'open'},mainSha:A,pr,run,jobs,ledger,fixtures};
  const recovered=validateProgrammeRecovery(input);
  assert.equal(recovered.mergedPr,217);assert.equal(recovered.passed,0);assert.equal(recovered.total,33);
  assert.equal(recovered.qualification,false);assert.equal(recovered.productionReady,false);
  assert.throws(()=>validateProgrammeRecovery({...input,mainSha:C}),/main advanced/);
  assert.throws(()=>validateProgrammeRecovery({...input,pr:{...pr,merge_commit_sha:C}}),/Merged PR evidence changed/);
  assert.throws(()=>validateProgrammeRecovery({...input,run:{...run,head_sha:B}}),/Exact main workflow evidence changed/);
  assert.throws(()=>validateProgrammeRecovery({...input,jobs:[{...jobs[0],conclusion:'skipped'}]}),/quality job did not pass/);
  assert.throws(()=>validateProgrammeRecovery({...input,ledger:ledger.replace('not-admitted','PASS')}),/admission or mapping invalid/);
  assert.throws(()=>latestProgrammeCheckpoint([mark({...pointer,passed:1})]),/invalid/);
  assert.throws(()=>latestProgrammeCheckpoint([mark(pointer),{id:11,body:'new evidence'}]),/Newer unassessed/);
  assert.deepEqual(currentAdmissionState(ledger,fixtures),{passed:0,total:33,nextCase:'Q-001',trustedAdmissionImplemented:false});
});
