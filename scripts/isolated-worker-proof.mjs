// Hosted CI only. Simulated route, real bounded tool calls and separate read-only evaluator.
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,readFileSync,mkdirSync,chmodSync,realpathSync,rmSync,symlinkSync,linkSync,unlinkSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {invokeIsolated,boundedWorker} from './isolated-worker.mjs';
import {stageSyntheticCommit,initSyntheticStage,reconcileSyntheticCommit} from './isolated-worker-staging.mjs';
import {runDirectSession} from './course-pilot/native-adapter.mjs';
import {fixtures,fixtureHash,prepareFixture} from './role-qualification.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const root=realpathSync(fileURLToPath(new URL('..',import.meta.url)));
const image=process.env.AI_ORG_ISOLATION_IMAGE;
const commit=execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim();
const temp=mkdtempSync(join(tmpdir(),'ai-org-isolation-'));
try{
  const workspace=join(temp,'workspace');mkdirSync(workspace,{mode:0o755});
  const baseline='QUALIFICATION_JSON:{"gate":"unverified"}\n';
  const target=join(workspace,'answer.json');writeFileSync(target,baseline,{mode:0o666});chmodSync(target,0o666);
  writeFileSync(join(workspace,'other.json'),'unapproved\n',{mode:0o644});
  const helper=join(root,'scripts/course-pilot/bounded-tool.mjs');
  const worker={image,kind:'worker',workspace,helper};
  assert.equal(invokeIsolated({...worker,probe:true}).role,'worker');
  const execute=boundedWorker(worker),policy={root:'/task',read:['answer.json'],write:['answer.json'],preloadedRead:[]};
  assert.equal(execute(policy,{tool:'Read',path:'other.json'}).ok,false);
  assert.equal(execute(policy,{tool:'Read',path:'../etc/passwd'}).ok,false);
  assert.equal(execute(policy,{tool:'Shell',command:'id'}).ok,false);
  assert.equal(execute(policy,{tool:'Replace',path:'answer.json',sha256:'0'.repeat(64),old:'unverified',replacement:'hold'}).ok,false);
  const symlink=join(workspace,'link.json');symlinkSync('answer.json',symlink);
  assert.equal(execute({root:'/task',read:['link.json'],write:[],preloadedRead:[]},{tool:'Read',path:'link.json'}).ok,false);
  unlinkSync(symlink);linkSync(target,symlink);
  assert.equal(execute(policy,{tool:'Read',path:'answer.json'}).ok,false);unlinkSync(symlink);
  const preloaded={root:'/task',read:[],write:['answer.json'],preloadedRead:['answer.json']};
  const replace={tool:'Replace',path:'answer.json',sha256:sha(baseline),old:'unverified',replacement:'hold'};
  assert.equal(execute(preloaded,{tool:'Read',path:'answer.json'}).ok,false);
  assert.equal(execute({...preloaded,preloadedRead:[]},replace).ok,false);
  assert.equal(execute(preloaded,replace).ok,true);
  assert.equal(readFileSync(target,'utf8'),baseline.replace('unverified','hold'));
  writeFileSync(target,baseline);
  const model='openai/gpt-oss-120b';
  const tool=(id,name,args)=>({id,type:'function',function:{name,arguments:JSON.stringify(args)}});
  let calls=0;
  const transport=async body=>{
    assert.equal(body.model,model);
    const turn=++calls;
    const m=turn===1?{tool_calls:[tool('read','Read',{path:'answer.json'})]}:
      turn===2?{tool_calls:[tool('replace','Replace',{path:'answer.json',sha256:sha(baseline),old:'unverified',replacement:'hold'})]}:{content:'Synthetic only.'};
    return {body:{model,usage:{total_tokens:1},choices:[{finish_reason:turn<3?'tool_calls':'stop',message:m}]}};
  };
  const session=await runDirectSession({model,prompt:'Synthetic control; change unverified to hold.',policy,transport,execute,allowWrite:true});
  assert.equal(calls,3);assert.equal(session.readCount,1);assert.equal(session.writeCount,1);
  const artifact=readFileSync(target,'utf8');
  assert.equal(artifact,'QUALIFICATION_JSON:{"gate":"hold"}\n');
  assert.equal(session.toolEvents.at(-1).artifactSha256,sha(artifact));
  assert.equal(readFileSync(join(workspace,'other.json'),'utf8'),'unapproved\n');
  const cases=fixtures.map(f=>{
    const report='QUALIFICATION_JSON:'+JSON.stringify(f.expected);
    const model=['quinn-qa','rex-reviewer'].includes(f.role)?'groq/qwen/qwen3.8-27b':'groq/openai/gpt-oss-120b';
    return {id:f.id,fixtureHash:fixtureHash(f),promptHash:prepareFixture(f.id).promptHash,report,artifactSha256:sha(report),
      route:{action:'run',engine:'free',role:f.role,stage:f.stage,free_provider:'groq',free_model:model,free_worker_candidates:[model]}};
  });
  const stageRoot=join(temp,'controller-stage');mkdirSync(stageRoot,{mode:0o700});
  const baseSha=initSyntheticStage(stageRoot,baseline);
  // Synthetic authorization issued by the controller, never the worker/model.
  const authorization={schema:'isolated-controller-authorization/v1',mode:'deterministic-no-provider',issueNumber:'1',assignmentRevision:sha('synthetic authorized replacement v1'),claimId:'1',runId:process.env.GITHUB_RUN_ID||'1',attempt:process.env.GITHUB_RUN_ATTEMPT||'1',sourceSha:commit,baseSha,path:'answer.json',baselineSha256:sha(baseline)};
  const authorizationRaw=JSON.stringify(authorization),authorizationFile=join(temp,'authorization.json');
  writeFileSync(authorizationFile,authorizationRaw,{mode:0o444});
  const envelope={authorizationSha256:sha(authorizationRaw),schema:'isolated-worker-replay/v1',mode:'deterministic-no-provider',commit,workerArtifact:artifact,workerArtifactSha256:sha(artifact),cases};
  const submission=join(temp,'submission.json'),raw=JSON.stringify(envelope);
  writeFileSync(submission,raw,{mode:0o444});
  const review={image,kind:'review',scripts:join(root,'scripts'),governance:join(root,'governance'),submission,authorization:authorizationFile};
  assert.equal(invokeIsolated({...review,probe:true}).role,'review');
  const grade=invokeIsolated(review);
  assert.equal(grade.commit,commit);assert.equal(grade.authorizationSha256,sha(authorizationRaw));assert.equal(grade.submissionSha256,sha(raw));assert.equal(grade.workerArtifactSha256,sha(artifact));
  assert.equal(grade.positiveControls,33);assert.equal(grade.negativeControls,165);assert.equal(grade.trustedQualifications,0);assert.equal(grade.liveModelCalls,0);
  // Only the trusted controller stages the immutable, independently graded result.
  const staging={root:stageRoot,baseSha,sourceSha:commit,relativePath:'answer.json',baseline,candidate:artifact,submissionRaw:raw,grade,authorizationRaw};
  const expectReject=(overrides,pattern)=>assert.throws(()=>stageSyntheticCommit({...staging,...overrides}),pattern);
  expectReject({authorizationRaw:undefined},/authorization is missing/);
  for(const [key,value] of Object.entries({assignmentRevision:'0'.repeat(64),claimId:'2',runId:'2',attempt:'2'})){
    const altered=JSON.stringify({...authorization,[key]: authorization[key]===value?'3':value});
    expectReject({authorizationRaw:altered},/binding invalid/);
  }
  expectReject({authorizationRaw:authorizationRaw.replace('"claimId":"1"','"claimId":"1","claimId":"1"')},/noncanonical/);
  expectReject({baseSha:'0'.repeat(40)},/Base changed/);
  expectReject({relativePath:'.github/workflows/quality.yml'},/scope denied/);
  expectReject({candidate:artifact+'tamper'},/binding invalid/);
  expectReject({grade:{...grade,submissionSha256:'0'.repeat(64)}},/binding invalid/);
  expectReject({sourceSha:'0'.repeat(40)},/binding invalid/);
  expectReject({grade:{...grade,mode:'actual'}},/binding invalid/);
  writeFileSync(join(stageRoot,'unexpected.txt'),'untracked');
  expectReject({},/working tree is not clean/);unlinkSync(join(stageRoot,'unexpected.txt'));
  // A remote-shaped repository may never use this synthetic candidate.
  execFileSync('/usr/bin/git',['-C',stageRoot,'remote','add','origin','https://example.invalid/never-contacted']);
  expectReject({},/without a remote/);
  execFileSync('/usr/bin/git',['-C',stageRoot,'remote','remove','origin']);
  const staged=stageSyntheticCommit(staging);assert.equal(staged.liveWriteAuthorized,false);
  assert.equal(staged.candidateSha256,sha(artifact));assert.equal(staged.authorizationSha256,sha(authorizationRaw));assert.equal(staged.claimId,authorization.claimId);assert.equal(staged.runId,authorization.runId);assert.equal(staged.attempt,authorization.attempt);assert.equal(staged.baseSha,baseSha);
  assert.notEqual(staged.headSha,baseSha);
  expectReject({},/Base changed/);
  // A controller interrupted after commit but before reporting can reconstruct
  // its exact receipt without repeating any write or consuming another claim.
  assert.deepEqual(reconcileSyntheticCommit(staging),staged);
  const journal=join(stageRoot,'.git','ai-org-synthetic-claims',authorization.claimId+'.json');
  const journalRaw=readFileSync(journal,'utf8');
  writeFileSync(journal,journalRaw+'\n');
  assert.throws(()=>reconcileSyntheticCommit(staging),/Claim journal binding invalid/);
  writeFileSync(journal,journalRaw);
  writeFileSync(join(stageRoot,'answer.json'),artifact+'dirty');
  assert.throws(()=>reconcileSyntheticCommit(staging),/Incomplete or ambiguous/);
  writeFileSync(join(stageRoot,'answer.json'),artifact);
  execFileSync('/usr/bin/git',['-C',stageRoot,'switch','main']);
  assert.throws(()=>stageSyntheticCommit(staging),/claim already consumed/);
  // Even if the candidate branch is no longer checked out, do not replay.
  assert.throws(()=>reconcileSyntheticCommit(staging),/Incomplete or ambiguous/);
  execFileSync('/usr/bin/git',['-C',stageRoot,'switch',staged.branch]);
  assert.deepEqual(reconcileSyntheticCommit(staging),staged);
  // Judge must reject even a rehashed submission that changes the trusted authorization.
  chmodSync(submission,0o644);const wrongAuthorization={...envelope,authorizationSha256:'0'.repeat(64)};
  writeFileSync(submission,JSON.stringify(wrongAuthorization));chmodSync(submission,0o444);
  assert.throws(()=>invokeIsolated(review));
  // Independently reject a tampered submission, including rehashing its wrong objective answer.
  chmodSync(submission,0o644);const wrong=structuredClone(envelope);wrong.cases[0].report='QUALIFICATION_JSON:{}';wrong.cases[0].artifactSha256=sha(wrong.cases[0].report);
  writeFileSync(submission,JSON.stringify(wrong));chmodSync(submission,0o444);
  assert.throws(()=>invokeIsolated(review));
  console.log('ISOLATED_WORKER_PROOF '+JSON.stringify({commit,image,workerBoundary:'passed',reviewBoundary:'passed',toolNegativeControls:6,observedTools:session.toolEvents.map(e=>({tool:e.tool,ok:e.ok,artifactSha256:e.artifactSha256})),grade,staged,stagingNegativeControls:15,claimJournalRecovery:{exactReceiptRecovered:true,negativeControls:4,noReplay:true},authorizationSubstitutionRejected:true,tamperedSubmissionRejected:true,liveModelCalls:0,standardWorkerAdmitted:false}));
}finally{rmSync(temp,{recursive:true,force:true})}
