import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {route} from '../scripts/agent-router.mjs';
import {KILO_DIRECT_MODELS,GROQ_DIRECT_MODELS} from '../scripts/course-pilot/native-adapter.mjs';
import {assertPilotBaseline} from '../scripts/pilot-baseline.mjs';
import {captureStageLock,assertStageLock,exactPilotVerdict,exactPassedScenarios,pilotRoleCoverage} from '../scripts/pilot-stage-contract.mjs';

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

test('pilot agents receive role-scoped context instead of the full product read set',()=>{
 assert.match(runner,/const ROLE_READS=Object\.freeze/);
 assert.ok(runner.includes("read:ROLE_READS.design"));
 assert.ok(runner.includes("read:ROLE_READS.database"));
 assert.ok(runner.includes("read:ROLE_READS.integration"));
 assert.ok(runner.includes("read:ROLE_READS.plan"));
 assert.ok(runner.includes("read:ROLE_READS.tests"));
 assert.ok(runner.includes("read:ROLE_READS.testReview"));
 assert.ok(runner.includes("read:ROLE_READS.build"));
 assert.ok(runner.includes("read:ROLE_READS.independentReview"));
 assert.doesNotMatch(runner,/read:CONFIG\.(?:readPaths|reviewPaths)/);
 assert.match(runner,/read=\[\]/);
 assert.ok(runner.includes("design:['src/ui/prototypeTheme.ts','src/ui/Typography.tsx',DOC_WRITE[0]]"));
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

test('specialist artifacts are passed downstream and hash-bound, not merely stored',()=>{
 assert.ok(runner.includes("predecessors:{discovery,design,database,integration}"));
 assert.ok(runner.includes("predecessors:{discovery,design,database,integration,plan}"));
 assert.ok(runner.includes("predecessors:{discovery,design,database,integration,plan,tests,expectedRed,challenge,signoff}"));
 assert.ok(runner.includes("predecessorHashes"));
 assert.ok(!runner.includes(".slice(0,6500)"));
});

test('pilot stages pass discovery and exact red evidence to the challenge and signoff roles',()=>{
 assert.ok(runner.includes("stage:'ai:design',predecessors:{discovery}"));
 assert.ok(runner.includes("stage:'ai:database',predecessors:{discovery}"));
 assert.ok(runner.includes("stage:'ai:integration',predecessors:{discovery}"));
 assert.ok(runner.includes("stage:'ai:tests-review',predecessors:{discovery,plan,tests,expectedRed}"));
 assert.ok(runner.includes("predecessors:{discovery,plan,tests,expectedRed,challenge}"));
 assert.ok(!runner.includes('summary.slice(-7000)'));
});

test('locked acceptance and test bytes cannot be replaced, deleted or omitted during repair',()=>{
 const files={'docs/acceptance.md':'AC-01 exact contract','tests/acceptance.test.ts':Buffer.from('test exact red')};
 const paths=Object.keys(files), read=path=>files[path], lock=captureStageLock(paths,read);
 assert.equal(assertStageLock(lock,paths,read),true);
 files[paths[1]]=Buffer.from('weakened test');
 assert.throws(()=>assertStageLock(lock,paths,read),/Locked artifact changed/);
 files[paths[1]]=Buffer.from('test exact red');
 files[paths[0]]='changed condition';
 assert.throws(()=>assertStageLock(lock,paths,read),/Locked artifact changed/);
 delete files[paths[0]];
 assert.throws(()=>assertStageLock(lock,paths,read),/Missing or empty/);
 assert.throws(()=>captureStageLock([paths[1],paths[1]],read),/Invalid stage-lock paths/);
 assert.throws(()=>assertStageLock({},[paths[1]],read),/inventory mismatch/);
 assert.ok(runner.indexOf('const stageLock=captureStageLock')<runner.indexOf("const red=command('red-acceptance'"));
 assert.match(runner,/post=postTestSuite\('post-repair'\);verifyLocked\(stageLock\)/);
 assert.match(runner,/const reviewResult=await reviews\(reviewEvidence\);\s*verifyLocked\(stageLock\)/);
 assert.ok(runner.includes('lockedContractAndTests:stageLock'));
});

test('pilot verdict protocol rejects quoted, contradictory, repeated or evidence-free approvals',()=>{
 for(const [marker,pass,fail] of [['TESTS_VERDICT','APPROVE','CHANGES'],['TESTS_SIGNOFF','APPROVE','BLOCKED'],['QA_RESULT','PASS','FAIL'],['VERDICT','APPROVE','CHANGES'],['CPTO_DECISION','READY_FOR_CONTROLLER_APPLY','BLOCKED']]){
  const ok=marker+': '+pass;
  assert.equal(exactPilotVerdict(ok+'\nSource lines and test evidence verified.',marker,pass),true);
  assert.equal(exactPilotVerdict(ok,marker,pass),false);
  assert.equal(exactPilotVerdict('> '+ok+'\nNo valid approval.',marker,pass),false);
  assert.equal(exactPilotVerdict(marker+': '+fail+'\nPrevious '+ok,marker,pass),false);
  assert.equal(exactPilotVerdict(ok+'\nLater '+marker+': '+fail,marker,pass),false);
  assert.equal(exactPilotVerdict(ok+'\n'+marker.toLowerCase()+': '+fail,marker,pass),false);
  assert.equal(exactPilotVerdict(ok+'\n'+ok,marker,pass),false);
  assert.equal(exactPilotVerdict(ok+'ED\nSource evidence.',marker,pass),false);
 }
});

test('full pipeline preserves the successful exact-source baseline beyond the mode branch',()=>{
 const main=runner.slice(runner.indexOf('async function main()'));
 assert.match(main,/let baseline=null;\s*if\(mode==='full'\)\{\s*baseline=runCommands\('baseline'/);
 assert.doesNotMatch(main,/const baseline=runCommands\('baseline'/);
 assert.match(main,/if\(!baseline\?\.ok\)fail\('Full pilot requires a successful exact-source baseline'\)/);
 assert.ok(main.indexOf("console.log('PARENT_PLUS_DISCOVERY_DIAGNOSTIC_COMPLETE');return;")<main.indexOf("if(!baseline?.ok)"));
 assert.ok(main.includes('baseline:baseline.results.map(commandReceipt)'));
});
test('independent reviewer gets a full structured command receipt inventory without repeated log excerpts',()=>{
 assert.ok(runner.includes('baseline:baseline.results.map(commandReceipt),expectedRed:{...commandReceipt(red),expectedMissingComponent:true},postBuild:firstPost.results.map(commandReceipt),postRepair:repairUsed?post.results.map(commandReceipt):null,workbook:commandReceipt(workbook),docs:docs.results.map(commandReceipt)'));
 assert.ok(runner.includes("artifact('PILOT_REVIEW_EVIDENCE.json'"));
 assert.ok(runner.includes('logArtifact:label.replace'));
 assert.ok(runner.includes('const reviewResult=await reviews(reviewEvidence)'));
 assert.ok(runner.includes('the receipt is not a claim that you read their bytes'));
});

test('scenario reporting requires exact passing component file and unique scenario title',()=>{
 const expectedFile='/tmp/product/tests/component/ParentMessageInbox.test.tsx', ids=['SC-026','SC-027'];
 const build=()=>({success:true,testResults:[{name:expectedFile,status:'passed',assertionResults:[
 {title:'SC-026 parent sees unread count',status:'passed'},{title:'SC-027 explicit open',status:'passed'}]}]});
 assert.deepEqual(exactPassedScenarios(build(),{expectedFile,ids}),{'SC-026':'SC-026 parent sees unread count','SC-027':'SC-027 explicit open'});
 const mutate=(fn)=>{const report=build();fn(report);return report;};
 for(const bad of [
  mutate(r=>r.success=false),
  mutate(r=>r.testResults[0].name='/tmp/product/tests/component/Unrelated.test.tsx'),
  mutate(r=>r.testResults[0].status='failed'),
  mutate(r=>r.testResults[0].assertionResults[0].title='SC-0260 wrong check'),
  mutate(r=>r.testResults[0].assertionResults[0].title='prefix-SC-026 wrong check'),
  mutate(r=>r.testResults[0].assertionResults[0].status='pending'),
  mutate(r=>r.testResults[0].assertionResults=[{title:'SC-026 SC-027 reused check',status:'passed'}]),
  mutate(r=>r.testResults[0].assertionResults.push({title:'SC-026 duplicate check',status:'passed'})),
  mutate(r=>r.testResults.push({name:'other',status:'passed',assertionResults:[{title:'SC-026 duplicate check',status:'passed'}]})),
  mutate(r=>r.testResults.push(r.testResults[0]))
 ])assert.throws(()=>exactPassedScenarios(bad,{expectedFile,ids}));
 assert.throws(()=>exactPassedScenarios(build(),{expectedFile,ids:['SC-026','SC-026']}));
});

test('scenario receipts retain actual report bytes, run identity and current date, not invented committed SHA',()=>{
 assert.ok(runner.includes("rmSync(join(WORKSPACE,'reports/component.json'),{force:true})"));
 assert.ok(runner.includes('exactPassedScenarios(JSON.parse(reportBytes)'));
 assert.ok(runner.includes('indices.length!==1'));
 assert.ok(runner.includes("f[statusCol]!=='NOT RUN'"));
 assert.ok(runner.includes("artifact('PILOT_COMPONENT_TEST_REPORT.json',reportBytes)"));
 assert.ok(runner.includes("date=new Date().toISOString().slice(0,10)"));
 assert.ok(runner.includes("process.env.GITHUB_RUN_ATTEMPT+' PILOT_COMPONENT_TEST_REPORT.json SHA256 '+outputSha256"));
 assert.ok(runner.includes("f[shaCol]=''"));
});

test('review binds all changed bytes and final patch is raw staged bytes at the exact dispatched handbook revision',()=>{
 assert.ok(runner.includes('const reviewedFileLock=captureStageLock(reviewedFiles,readLocked)'));
 assert.ok(runner.includes('Reviewed feature changed-path inventory mismatch'));
 assert.ok(runner.includes('assertStageLock(reviewedFileLock,reviewedFiles,readLocked)'));
 assert.ok(runner.includes("assertStageLock(reviewedFileLock,staged,path=>gitBytes(['show',':'+path]))"));
 assert.ok(runner.includes("const patch=gitBytes(['diff','--cached','--binary'])"));
 assert.ok(runner.includes("artifact('parent-plus-pilot.patch',patch)"));
 assert.ok(runner.includes("bytes=gitBytes(['show',':'+path]);if(sha(bytes)!==reviewedFileLock[path])"));
 assert.ok(workflow.includes('ref: ${{ github.sha }}'));
 assert.doesNotMatch(workflow,/ref: main(?:\s|$)/);
 assert.ok(runner.includes('Handbook checkout does not match dispatched SHA'));
 assert.ok(runner.includes('Exact workflow run and attempt required'));
});

test('partial supervised pilot cannot claim all-role or founder launch readiness',()=>{
 const report=pilotRoleCoverage([{role:'maya-ai-pm'},{role:'rex-reviewer'},{role:'maya-ai-pm'},{role:'unregistered'}]);
 assert.equal(report.requiredRoles.length,11);
 assert.deepEqual(report.observedRoles,['maya-ai-pm','rex-reviewer']);
 assert.equal(report.unobservedRoles.length,9);
 assert.ok(report.unobservedRoles.includes('sam-release'));
 assert.equal(report.fullAutonomousPilotProven,false);
 assert.equal(report.founderPreviewVerified,false);
 assert.equal(report.launchReady,false);
 assert.ok(runner.includes('launchAssessment:pilotRoleCoverage(agentRuns)'));
 assert.ok(runner.includes("billingStatus:'provider-catalog-zero-price; actual provider billing unverified'"));
});
