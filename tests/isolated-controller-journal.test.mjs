import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,writeFileSync,rmSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {selectPriorAttempt} from '../scripts/select-prior-attempt.mjs';
import {stageSyntheticCommit,initSyntheticStage,reconcileSyntheticCommit} from '../scripts/isolated-worker-staging.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const setup=()=>{
const root=mkdtempSync(join(tmpdir(),'w3-test-'));
const baseline='unverified\n',candidate='hold\n',baseSha=initSyntheticStage(root,baseline),sourceSha='a'.repeat(40);
const authorization={schema:'isolated-controller-authorization/v1',mode:'deterministic-no-provider',issueNumber:'1',assignmentRevision:sha('revision'),claimId:'1',runId:'1',attempt:'1',sourceSha,baseSha,path:'answer.json',baselineSha256:sha(baseline)};
const authorizationRaw=JSON.stringify(authorization),authorizationSha256=sha(authorizationRaw);
const submissionRaw=JSON.stringify({schema:'isolated-worker-replay/v1',mode:'deterministic-no-provider',commit:sourceSha,authorizationSha256,workerArtifact:candidate,workerArtifactSha256:sha(candidate)});
const grade={ok:true,schema:'isolated-worker-replay-grade/v1',mode:'deterministic-no-provider',commit:sourceSha,authorizationSha256,submissionSha256:sha(submissionRaw),workerArtifactSha256:sha(candidate),positiveControls:33,negativeControls:165,trustedQualifications:0,liveModelCalls:0};
return {root,baseline,candidate,baseSha,sourceSha,relativePath:'answer.json',authorizationRaw,submissionRaw,grade}
};
const git=(root,...a)=>execFileSync('/usr/bin/git',['-C',root,...a],{encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
test('stage and reconcile same immutable commit, exact no replay',()=>{const x=setup();try {const receipt=stageSyntheticCommit(x);assert.deepEqual(reconcileSyntheticCommit(x),receipt);assert.equal(git(x.root,'rev-parse','HEAD'),receipt.headSha);git(x.root,'switch','main');assert.throws(()=>stageSyntheticCommit(x),/claim already consumed/);git(x.root,'switch',receipt.branch);assert.deepEqual(reconcileSyntheticCommit(x),receipt);}finally{rmSync(x.root,{recursive:true,force:true})}});
test('journal tamper and stale workspace rejected',()=>{const x=setup();try {stageSyntheticCommit(x);const p=join(x.root,'.git','ai-org-synthetic-claims','1.json');const bytes=readFileSync(p,'utf8');writeFileSync(p,bytes+'\n');assert.throws(()=>reconcileSyntheticCommit(x),/Claim journal binding invalid/);writeFileSync(p,bytes);writeFileSync(join(x.root,'answer.json'),'wrong');assert.throws(()=>reconcileSyntheticCommit(x),/Incomplete or ambiguous/)}finally{rmSync(x.root,{recursive:true,force:true})}});
test('no claim means no reconciliation',()=>{const x=setup();try {assert.throws(()=>reconcileSyntheticCommit(x),/No durable synthetic controller claim/)}finally{rmSync(x.root,{recursive:true,force:true})}});
test('interruption after claim reservation holds instead of replaying',()=>{const x=setup();try {git(x.root,'branch','candidate/isolated-worker-proof');assert.throws(()=>stageSyntheticCommit(x));assert.throws(()=>stageSyntheticCommit(x),/claim already consumed/);assert.throws(()=>reconcileSyntheticCommit(x),/Incomplete or ambiguous/);assert.equal(git(x.root,'rev-parse','HEAD'),x.baseSha)}finally{rmSync(x.root,{recursive:true,force:true})}});
test('no remote accepted',()=>{const x=setup();try {git(x.root,'remote','add','origin','https://invalid.example');assert.throws(()=>stageSyntheticCommit(x),/without a remote/);assert.throws(()=>reconcileSyntheticCommit(x),/without a remote/)}finally{rmSync(x.root,{recursive:true,force:true})}});

test('worker failure reporting is provider-independent and preserves execution-boundary holds',()=>{
 const workflow=readFileSync(new URL('../.github/workflows/agent-worker.yml',import.meta.url),'utf8');
 assert.ok(workflow.includes('touch /tmp/agent-logs/provider-probe-retryable'));
 assert.ok(workflow.includes('elif [ -f /tmp/agent-logs/provider-probe-retryable ]'));
 assert.doesNotMatch(workflow,/\$(?:PROVIDER)-probe-retryable|groq-probe-retryable|nvidia-probe-retryable|hourly resume workflow will retry/);
 assert.ok(workflow.includes('touch /tmp/agent-logs/worker-capacity-interrupted'));
 assert.ok(workflow.includes('No completion is inferred. Reconcile the exact attempt'));
 assert.ok(workflow.includes('Scheduled recovery remains held pending verified isolation'));
});

test('infrastructure timeout after execution cannot be replayed without reconciliation',()=>{
 const record=(id,state)=>({id,created_at:new Date(1700000000000+1000*id).toISOString(),user:{login:'github-actions[bot]',type:'Bot'},body:'<!-- ai-org:runtime:v1 state='+state+' stage=ai:build run=42 attempt=1 mode=standard -->'});
 const opts={stage:'ai:build',mode:'standard',run:'43',attempt:1};
 const terminal=()=>({id:42,run_attempt:1,status:'completed',conclusion:'timed_out'});
 assert.equal(selectPriorAttempt([record(1,'started'),record(2,'executing'),record(3,'blocked')],opts,terminal).disposition,'HOLD');
 assert.equal(selectPriorAttempt([record(1,'started'),record(2,'executing')],opts,terminal).disposition,'HOLD');
 assert.equal(selectPriorAttempt([record(1,'started')],opts,terminal).disposition,'RESUME');
});

test('untrusted local Git executable config rejected before any command can run',()=>{
 const x=setup();try{
  const marker=join(x.root,'unexpected-fsmonitor-execution');
  const command=join(x.root,'fsmonitor.sh');
  writeFileSync(command,'#!/bin/sh\ntouch '+marker+'\n',{mode:0o700});
  git(x.root,'config','core.fsmonitor',command);
  assert.throws(()=>stageSyntheticCommit(x),/non-default local config/);
  assert.throws(()=>reconcileSyntheticCommit(x),/non-default local config/);
  assert.equal(existsSync(marker),false);
 }finally{rmSync(x.root,{recursive:true,force:true})}
});
test('worker selects exact latest numeric handoff beyond 99 without accepting nested or malformed matches',()=>{
 const workflow=readFileSync(new URL('../.github/workflows/agent-worker.yml',import.meta.url),'utf8');
 const start=workflow.indexOf('NEW=$(awk -F / -v root=');
 assert.ok(start>0);
 const end=workflow.indexOf('\n          [ -n "$NEW"',start);
 assert.ok(end>start);
 const selector=workflow.slice(start,end)+'\nprintf "%s\\n" "$NEW"';
 const root='docs/product/demo/handoffs/';
 const suffix='-ai:tests-review-quinn-qa.md';
 const candidates=[root+'99'+suffix,root+'100'+suffix,root+'101-ai:tests-quinn-qa.md',
  root+'nested/999'+suffix,root+'99x'+suffix,root+'9'+suffix,'elsewhere/999'+suffix];
 const run=paths=>execFileSync('/bin/bash',['-c',selector],{encoding:'utf8',env:{PATH:'/usr/bin:/bin',docs_folder:'docs/product',slug:'demo',STAGE:'ai:tests-review',ROLE:'quinn-qa',PATHS:paths.join('\n')}}).trim();
 assert.equal(run(candidates),root+'100'+suffix);
 assert.equal(run(candidates.slice(2)),'');
 const huge='9007199254740993';
 assert.equal(run([root+huge+suffix,root+'9007199254740992'+suffix]),root+huge+suffix);
});
