import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {route} from '../scripts/agent-router.mjs';
import {KILO_DIRECT_MODELS,GROQ_DIRECT_MODELS} from '../scripts/course-pilot/native-adapter.mjs';
import {assertPilotBaseline} from '../scripts/pilot-baseline.mjs';

const root=new URL('../',import.meta.url);
const policy=JSON.parse(readFileSync(new URL('governance/PARENT_PLUS_SYNTHETIC_PILOT.json',root),'utf8'));
const workflow=readFileSync(new URL('.github/workflows/parent-plus-synthetic-pilot.yml',root),'utf8');
const runner=readFileSync(new URL('scripts/parent-plus-synthetic-pilot.mjs',root),'utf8');
const eligibleModels=['kilo/nvidia/nemotron-3.5-super-vl:free','kilo/baidu/ernie-5.5-flash-preview:free'];

test('existing multi-provider router selects qualified Kilo builder and distinct-family reviewer',()=>{
 const common={engines:{free:true},supervisedTrial:true,multiProviderFallback:true,freeProviders:{kilo:true},eligibleModels};
 const builder=route({...common,labels:['ai:build'],builderModel:''});
 const reviewer=route({...common,labels:['ai:review'],builderModel:builder.free_model});
 assert.equal(builder.action,'run');assert.equal(builder.free_model,eligibleModels[0]);assert.equal(builder.free_provider,'kilo');
 assert.equal(reviewer.action,'run');assert.equal(reviewer.free_model,eligibleModels[1]);assert.notEqual(builder.free_model_family,reviewer.free_model_family);
 assert.equal(builder.free_fallback_used,true);
});

test('router pauses when no model has a live native tool qualification receipt',()=>{
 const result=route({labels:['ai:build'],engines:{free:true},supervisedTrial:true,multiProviderFallback:true,freeProviders:{kilo:false},eligibleModels:[]});
 assert.equal(result.action,'pause');
});

test('pilot policy and workflow are synthetic-only, owner-triggered and write-isolated',()=>{
 assert.equal(policy.enabled,true);assert.equal(policy.scope,'one-time-manual-owner-only');
 assert.equal(policy.product.repository,'appsworld2027/Parent-plus-');assert.equal(policy.product.baseRef,'MM/development');
 assert.equal(policy.product.baseShaDefault,'836e32660ba33c8431d5227cc39436a12dc67005');
 assert.equal(policy.product.diagnosticBaselineSha,'836e32660ba33c8431d5227cc39436a12dc67005');
 assert.equal(policy.product.pilotRef,'pilot/parent-inbox-unread-20261201');
 assert.match(workflow,/PILOT_REF="pilot\/parent-inbox-unread-20261201"/);
 assert.match(workflow,/git clone --no-tags --branch "\$PILOT_REF"/);
 assert.match(workflow,/refs\/heads\/MM\/development:refs\/remotes\/origin\/MM\/development/);
 assert.match(workflow,/merge-base --is-ancestor/);
 assert.match(workflow,/full mode requires current pilot branch tip/);
 assert.doesNotMatch(workflow,/git merge\b|git push\b/);
 assert.ok(runner.includes('sourceRef:CONFIG.product.pilotRef'));
 assert.match(workflow,new RegExp('default: '+policy.product.baseShaDefault));
 assert.equal(policy.provider.routeMode,'multi-provider-router-single-qualified-provider');
 assert.match(workflow,/uses:\s+actions\/upload-artifact@ea165f8d65b6e75b540449e92b4886f43607fa02/);
 assert.doesNotMatch(workflow,/uses:\s+actions\/[^\s]+@v\d/);
 assert.match(runner,/PARENT_PLUS_FULL_TEST_REPORT/);
 assert.doesNotMatch(runner,/shaCol\]\s*=\s*['"]wip['"]/);
 for(const key of ['productionData','customerData','childData','productionCredentials','hostedDatabaseAccess','migrations'])assert.equal(policy.data[key],false);
 for(const key of ['workerCredentials','workerShell','githubTokenToWorker','productRepoWrite','paidFallback','deployment','release'])assert.equal(policy.execution[key],false);
 assert.equal(policy.execution.workerNetwork,'none');assert.equal(policy.provider.catalogCheckedBeforeEveryInference,true);
 assert.equal(policy.provider.authorizationHeader,false);assert.equal(policy.provider.retries,false);assert.equal(policy.provider.paidFallback,false);
 assert.ok(KILO_DIRECT_MODELS.includes('nvidia/nemotron-3.5-super-vl:free'));assert.ok(KILO_DIRECT_MODELS.includes('baidu/ernie-5.5-flash-preview:free'));
 assert.ok(!GROQ_DIRECT_MODELS.includes('nvidia/nemotron-3.5-super-vl:free'));
 assert.match(workflow,/workflow_dispatch:/);assert.match(workflow,/permissions:\s+contents:\s+read/);assert.match(workflow,/persist-credentials:\s+false/);
 assert.match(workflow,/github\.actor == 'appsworld2027'/);assert.match(workflow,/PARENT PLUS SYNTHETIC PILOT ONLY/);
 assert.doesNotMatch(workflow,/secrets\.[A-Z0-9_]+|GITHUB_TOKEN:|git push|gh pr create/i);
});

test('pilot journals bounded stage and model progress without exposing prompts or file contents',()=>{
 assert.ok(runner.includes('PILOT_EXECUTION_JOURNAL.jsonl'));
 assert.match(runner,/model_request_heartbeat/);
 assert.match(runner,/agent_stage_started/);
 assert.match(runner,/agent_stage_completed/);
 assert.match(runner,/agent_stage_failed/);
 assert.match(runner,/safeFailure/);
 assert.match(runner,/sanitized workflow diagnostics/);
 assert.match(runner,/totalInferenceRequests:nativeSmokeRequests\+modelRequests/);
 assert.doesNotMatch(runner,/console\.error\(error\)/);
 assert.match(runner,/PILOT_EVENT/);
 assert.match(runner,/tokenBudget:6000/);
 assert.match(runner,/tokenBudget:3500/);
 assert.match(runner,/maxRounds:4,completionLimit:500/);
 assert.match(runner,/maxRounds:3,completionLimit:400/);
 assert.doesNotMatch(runner,/PILOT_EXECUTION_JOURNAL.*(?:prompt|content)/i);
});


test('focused discovery diagnostic reuses exact-source baseline and does not produce a product patch',()=>{
 assert.ok(workflow.includes('mode:'));
 assert.ok(workflow.includes('- discovery-diagnostic'));
 assert.ok(workflow.includes('PILOT_MODE: ${{ inputs.mode }}'));
 assert.ok(runner.includes('pilot_baseline_reused'));
 assert.ok(runner.includes('PILOT_DISCOVERY_DIAGNOSTIC.json'));
 assert.ok(runner.includes('patchProduced:false'));
 assert.ok(runner.includes('runDiscovery({structuredDiagnostic:diagnosticMode})'));
 assert.ok(runner.includes('initialReadHashes'));
 assert.ok(runner.includes('.ai-pilot-parent-message-discovery-context-'));
 assert.ok(runner.includes('preloadedReadCount'));
 assert.ok(runner.includes('maxRounds:3,completionLimit:4500,tokenBudget:22000,maxToolCallsPerRound:1'));
 assert.ok(runner.includes('finally{rmSync(contextFile,{force:true});}'));
 assert.ok(runner.includes('maxToolCallsPerRound:1'));
 assert.ok(runner.includes('maxLines:12'));
 assert.ok(runner.includes('maxLines:26'));
 assert.ok(runner.includes('maxLines:25'));
 assert.ok(runner.includes('DISCOVERY_CONTEXT_TOO_LARGE'));
 assert.ok(runner.includes('contextBytes,maxContextBytes:12000'));
});

test("discovery diagnostic qualifies the structured scenario writer and classifies provider capacity pauses",()=>{
 assert.ok(runner.includes("qualifyAdapter({structuredDiagnostic:diagnosticMode})"));
 assert.ok(runner.includes("structuredDiagnostic:structuredDiagnostic&&spec.slug==='scenarios'"));
 assert.ok(runner.includes("adapter-reviewer-tool-write-probe"));
 assert.ok(runner.includes("scope:builderOnly?'builder-only':'builder-and-reviewer'"));
 assert.ok(runner.includes("PROVIDER_RATE_LIMITED"));
 assert.ok(runner.includes("retryAfterSeconds"));
 assert.ok(runner.includes("reviewer?{model:reviewerFull"));
});

test('preloaded discovery context is readable by the isolated worker before inference',()=>{
 assert.ok(runner.includes("writeFileSync(contextFile,context,{flag:'wx',mode:0o644})"));
 assert.ok(runner.includes("chmodSync(contextFile,0o644)"));
 assert.ok(runner.includes("workerFor()({root:'/task',read:[contextPath],write:[]},{tool:'Read',path:contextPath})"));
 assert.ok(runner.includes("discovery_document_context_worker_read_verified"));
 assert.ok(runner.includes("probe?.ok!==true||probe.result?.sha256!==sha(context)"));
});
 
test('discovery diagnostic accepts only the exact previously baseline-qualified Parent Plus SHA',()=>{
 assert.equal(assertPilotBaseline({mode:'discovery-diagnostic',sourceSha:policy.product.diagnosticBaselineSha,diagnosticBaselineSha:policy.product.diagnosticBaselineSha}),true);
 assert.throws(()=>assertPilotBaseline({mode:'discovery-diagnostic',sourceSha:'a'.repeat(40),diagnosticBaselineSha:policy.product.diagnosticBaselineSha}),/exact previously baseline-qualified source SHA/);
 assert.equal(assertPilotBaseline({mode:'full',sourceSha:'a'.repeat(40),diagnosticBaselineSha:policy.product.diagnosticBaselineSha}),true);
 assert.ok(runner.includes('assertPilotBaseline'));
});
test('discovery uses four single-document preloaded sessions and validates exact diagnostic output',()=>{
 assert.ok(runner.includes('for(const spec of specs)'));
 assert.ok(runner.includes('read:[],write:[spec.path]'));
 assert.ok(runner.includes('initialReadHashes:{[spec.path]:spec.snapshot.sha256}'));
 assert.ok(runner.includes('assertDiscoveryDocs(changed)'));
 assert.ok(runner.includes("documentValidation:'PASS'"));
 assert.ok(runner.includes('completionLimit:4500'));
 assert.ok(runner.includes('tokenBudget:22000'));
 assert.ok(runner.includes('maxRounds:3'));
 assert.ok(policy.execution.maxModelRequests>=60);
 assert.ok(runner.includes('fields.length!==14'));
 assert.ok(runner.includes("fields[9]!=='NOT RUN'"));
 assert.ok(runner.includes("fields[13]!=='2026-12-01'"));
 assert.ok(runner.includes('MAYA_DOC_COMPLETE: '));
 assert.ok(runner.includes("artifact('MAYA_DISCOVERY_'+spec.slug.toUpperCase()+'.md',output)"));
 assert.ok(runner.includes("artifact('MAYA_DISCOVERY_'+spec.slug.toUpperCase()+'_UPDATED.txt',updated)"));
});

test('isolated worker preserves controller-preloaded read receipts for Replace without granting Read',async()=>{
 const {workerPolicy}=await import('../scripts/isolated-worker.mjs');
 const {executeBoundedTool}=await import('../scripts/course-pilot/bounded-tool.mjs');
 const {mkdtempSync,writeFileSync,readFileSync,rmSync,realpathSync}=await import('node:fs');
 const {tmpdir}=await import('node:os');
 const {join}=await import('node:path');
 const {createHash}=await import('node:crypto');
 const workspace=realpathSync(mkdtempSync(join(tmpdir(),'preloaded-read-policy-')));
 const sha=value=>createHash('sha256').update(value).digest('hex');
 try{
  const path='answer.txt',before='before\\n';
  writeFileSync(join(workspace,path),before,{mode:0o600});
  const mapped=workerPolicy({read:[],write:[path],preloadedRead:[path]});
  assert.deepEqual(mapped,{root:'/task',read:[],write:[path],preloadedRead:[path]});
  const policy={...mapped,root:workspace};
  assert.throws(()=>executeBoundedTool(policy,{tool:'Read',path}),/allowlist/);
  const result=executeBoundedTool(policy,{tool:'Replace',path,sha256:sha(before),old:'before',replacement:'after'});
  assert.equal(result.afterSha256,sha('after\\n'));
  assert.equal(readFileSync(join(workspace,path),'utf8'),'after\\n');
  const isolated=readFileSync(new URL('../scripts/isolated-worker.mjs',import.meta.url),'utf8');
  assert.match(isolated,/policy:workerPolicy\\(policy\\)/);
 }finally{rmSync(workspace,{recursive:true,force:true});}
});
