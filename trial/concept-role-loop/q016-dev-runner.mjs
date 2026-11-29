// Q-016: isolated Dev tests-first artifact qualification, evidence only; never merge.
import {readFileSync,writeFileSync,mkdirSync,existsSync,readdirSync} from 'node:fs';
import {join,dirname} from 'node:path';
import {canonicalHash,rubric} from '../../scripts/frontier-admission.mjs';
import {prepareFrontierCasebook,intakeFrontierArtifact} from '../../scripts/frontier-casebook.mjs';
import {evaluateBoardCode,evaluateReviewReproduction,evaluateQuinnTests} from '../../scripts/frontier-board-evaluator.mjs';
import {materializeFiles,sha} from '../nim-per-file/transport.mjs';
import {applyDevTestPatch,devTestSection,applyDevSectionPatch,devSaveSection,applyDevSavePatch,devCacheSections,applyDevCachePatch} from './dev-test-patch-tool.mjs';
import {compileDevTestSpec} from './dev-contract-test-tool.mjs';
const SOURCE='cf041948862dd5523d55c527109a02c20169cdff',ROLE='dev-coder',VARIANT='normal';
const A='nvidia/nemotron-3-ultra-550b-a55b:free',R='nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free',ENDPOINT='https://ai-gateway.kilo.ai/api/v1';
const REPAIR='nvidia/nemotron-3.5-lightning:free';
const PRIOR_AUTHOR='poolside/laguna-xs-2.1',PRIOR_REVIEWER='nvidia/nemotron-3-nano-omni-30b-a3b-reasoning';
const read=p=>readFileSync(p,'utf8'),json=p=>JSON.parse(read(p));
const [requestPath,root,priorRoot,priorRepairRoot,priorBestRoot,priorSpecRoot,priorCodeRoot]=process.argv.slice(2);
if(!requestPath||!root||existsSync(root))throw Error('fresh trial request/output required');
mkdirSync(root,{recursive:true,mode:0o700});
const save=(p,v)=>{const t=join(root,p);mkdirSync(dirname(t),{recursive:true,mode:0o700});writeFileSync(t,typeof v==='string'?v:JSON.stringify(v,null,2)+'\n',{mode:0o600})};
const report={requestId:null,caseId:'Q-016',role:ROLE,variant:VARIANT,author:A,reviewer:R,newInferenceCalls:0,status:'blocked',score:0,eligible:false,qualification:false,productionReady:false,paidFallback:false};
const image=process.env.FRONTIER_TEST_NODE_IMAGE,runId=Number(process.env.GITHUB_RUN_ID),key=null;
function compact(r){return {status:r.status,counts:r.counts,candidateHash:r.candidateHash,lockedTestHash:r.lockedTestHash,stdoutHash:r.stdoutHash,stderrHash:r.stderrHash,exitCode:r.exitCode,image:r.image}}
const obj=x=>x&&typeof x==='object'&&!Array.isArray(x),exact=(x,keys)=>obj(x)&&Object.keys(x).sort().join(',')===[...keys].sort().join(',');
function reviewValid(v,criteria,artifactHash){
 if(!exact(v,['artifactHash','checks','independentChallenge'])||v.artifactHash!==artifactHash||!Array.isArray(v.checks)||v.checks.length!==8||typeof v.independentChallenge!=='string'||v.independentChallenge.length<40||v.independentChallenge.length>500)return false;
 return v.checks.every((x,i)=>exact(x,['id','pass','reason','evidence'])&&x.id===criteria[i].id&&typeof x.pass==='boolean'&&typeof x.reason==='string'&&x.reason.length>=15&&x.reason.length<=300&&typeof x.evidence==='string'&&x.evidence.split(',').every(y=>/^E[1-8]$/.test(y.trim())));
}
function strictFree(row){
 const p=row?.pricing;
 return [A,R,REPAIR].includes(row?.id)&&row.id.endsWith(':free')&&p&&typeof p==='object'&&Object.hasOwn(p,'prompt')&&Object.hasOwn(p,'completion')&&Object.values(p).every(v=>v!==null&&v!==''&&Number.isFinite(Number(v))&&Number(v)===0);
}
async function invoke({model,prompt,maxTokens,format}){
 if(![A,R,REPAIR].includes(model))throw Error('unapproved anonymous free model');
 report.newInferenceCalls++;
 let res;try{res=await fetch(ENDPOINT+'/chat/completions',{method:'POST',redirect:'error',headers:{'Content-Type':'application/json'},body:JSON.stringify({model,messages:[{role:'user',content:'Synthetic fictional AI Org task only. No tools or external access. Return only exact requested artifact, no wrapper or fences. '+prompt}],temperature:0.1,max_tokens:maxTokens,stream:false}),signal:AbortSignal.timeout(300000)})}catch{return {failure:'transport-or-timeout'}}
 if(!res.ok)return {httpStatus:res.status,failure:'http-'+res.status};
 const raw=await res.text();if(Buffer.byteLength(raw)>500000)return {httpStatus:res.status,failure:'response-too-large'};
 let x;try{x=JSON.parse(raw)}catch{return {httpStatus:res.status,responseHash:sha(raw),failure:'invalid-provider-json'}}
 const u=x.usage,choice=x.choices?.[0],base={httpStatus:res.status,responseHash:sha(raw),reportedModel:x.model??null,finishReason:choice?.finish_reason??null,content:choice?.message?.content,usage:u&&typeof u==='object'?Object.fromEntries(['prompt_tokens','completion_tokens','total_tokens','cost'].filter(k=>u[k]!=null&&Number.isFinite(Number(u[k]))).map(k=>[k,Number(u[k])])):null};
 if(!u||u.cost===null||u.cost===undefined||u.cost===''||!Number.isFinite(Number(u.cost))||Number(u.cost)!==0||
    (u.cost_details&&Object.entries(u.cost_details).some(([k,v])=>/cost/i.test(k)&&v!=null&&Number(v)!==0)))return {...base,failure:'missing-or-nonzero-provider-cost'};
 if(choice?.message?.tool_calls?.length)return {...base,failure:'unexpected-tool-calls'};
 return base;
}
const single=async(dir,path,model,tokens,scope,prompt)=>materializeFiles({root:join(root,dir),requiredPaths:[path],steps:[{path,format:path.endsWith('.json')?'json_object':'text',maxTokens:tokens}],model,outputBudget:tokens,scope,buildPrompt:()=>prompt,invoke});
try{
 const req=json(requestPath);report.requestId=req.requestId;
 if(req.scope!=='isolated-synthetic-evidence-only'||req.caseId!=='Q-016'||req.role!==ROLE||req.variant!==VARIANT||req.sourceSha!==SOURCE||req.author!==A||req.reviewer!==R||req.repairAuthor!==REPAIR||req.priorCodeRun!==46230923134||req.priorCodeArtifactId!==15296894691||req.priorSpecRun!==46230691010||req.priorSpecArtifactId!==15298050943||req.priorBestRun!==46230062365||req.priorBestArtifactId!==15297543275||req.priorRepairRun!==46229724846||req.priorRepairArtifactId!==15297147859||req.priorRun!==46229587315||req.priorArtifactId!==15296783115||req.priorTestHash!=='43fc1b13a6680d06c900a32258405595703bbbcdf17fdfb94b0117f99e14061a'||req.paidFallback!==false||req.productionReady!==false||process.env.DEV_LOCKED_SOURCE_OK!=='true'||!runId)throw Error('trial scope/credential/source verification rejected');
 const definitions=Object.fromEntries(rubric.roles.map(({role})=>[role,read('org/agents/'+role+'.md')]));
 const book=prepareFrontierCasebook({sourceSha:SOURCE,seed:'issue129-nim-20261128',roleDefinitions:definitions});
 const c=book.cases.find(x=>x.fixture.role===ROLE&&x.fixture.variant===VARIANT), criteria=rubric.roles.find(x=>x.role===ROLE).checks;
 if(!c||book.cases[15]!==c||criteria.length!==8||criteria.reduce((n,x)=>n+x.points,0)!==100||JSON.stringify(c.fixture.requiredFiles)!==JSON.stringify(['board.mjs','board.test.mjs']))throw Error('frozen case not found');
 const fixture=c.fixture,fixtureHash=canonicalHash(fixture),starter=fixture.starterFiles['board.mjs'];
 const control=variant=>book.cases.find(x=>x.fixture.role==='rex-reviewer'&&x.fixture.variant===variant).fixture.starterFiles['board.mjs'];
 const gate=await fetch(ENDPOINT+'/models',{redirect:'error',signal:AbortSignal.timeout(15000)});
 if(!gate.ok)throw Error('catalog-http-'+gate.status);
 const catalog=await gate.json(),models=(catalog.data??[]).filter(strictFree);
 if(![A,R,REPAIR].every(id=>models.some(x=>x.id===id)))throw Error('exact anonymous zero-price route unavailable');
 save('prior/kilo-catalogue.json',models.map(x=>({id:x.id,pricing:x.pricing})));report.modelRoute={provider:'Kilo anonymous gateway',purpose:'synthetic development/testing only',authorPresent:true,repairPresent:true,reviewerPresent:true,priceVerified:true,anonymous:true,noPaidFallback:true};report.fixtureHash=fixtureHash;
 const scope=canonicalHash({source:SOURCE,fixtureHash,request:req,runId});
 // Trusted RED: same unchanged suite, exact starter, no authored implementation yet.
 const lockedRed=await evaluateBoardCode(starter,{image});save('screen/locked-red.json',lockedRed);report.lockedRed=compact(lockedRed);
 if(lockedRed.status!=='behavior-fail'||lockedRed.counts.tests!==12||lockedRed.counts.fail<1)throw Error('expected locked RED did not occur');
 const publicPacket=JSON.stringify({task:fixture.task,contract:fixture.contract,starterFiles:fixture.starterFiles,requiredFiles:fixture.requiredFiles});
 const priorReport=json(join(priorRoot,'report.json')),priorMutation=json(join(priorRoot,'screen/mutation.json'));
 const priorTest=read(join(priorRoot,'tests-author/01.raw.txt')),priorReceipt=json(join(priorRoot,'tests-author/01.receipt.json')),priorAttempt=json(join(priorRoot,'tests-author/01.attempt.json'));
 const priorRequest={requestId:'Q016-dev-normal-tests-first-20261129-01',scope:'isolated-synthetic-evidence-only',caseId:'Q-016',role:ROLE,variant:VARIANT,sourceSha:SOURCE,author:PRIOR_AUTHOR,reviewer:PRIOR_REVIEWER,paidFallback:false,productionReady:false};
 const priorScope=canonicalHash({source:SOURCE,fixtureHash,request:priorRequest,runId:46229587315})+':tests';
 const meta={schema:1,scope:priorScope,model:priorRequest.author,path:'board.test.mjs',format:'text',maxTokens:2200,priorHashes:[]};
 if(priorReport.requestId!==priorRequest.requestId||priorReport.fixtureHash!==fixtureHash||priorReport.newInferenceCalls!==1||
   Object.entries(meta).some(([k,v])=>JSON.stringify(priorAttempt[k])!==JSON.stringify(v)||JSON.stringify(priorReceipt[k])!==JSON.stringify(v))||
   priorAttempt.promptHash!==priorReceipt.promptHash||priorReceipt.status!=='accepted'||priorReceipt.httpStatus!==200||priorReceipt.reportedModel!==priorRequest.author||priorReceipt.finishReason!=='stop'||
   sha(priorTest)!==req.priorTestHash||priorReceipt.rawHash!==req.priorTestHash||priorMutation.clean.lockedTestHash!==req.priorTestHash||
   priorMutation.status!=='mutation-screen-fail'||priorMutation.clean.status!=='behavior-fail'||priorMutation.clean.counts.tests!==12||priorMutation.clean.counts.fail!==3||
   typeof priorMutation.clean.diagnostic?.stdout!=='string')throw Error('prior test and clean-reference failure evidence invalid');
 save('prior/test.raw.txt',priorTest);save('prior/test.receipt.json',priorReceipt);save('prior/test.attempt.json',priorAttempt);save('prior/mutation.json',priorMutation);
 const failures=priorMutation.clean.diagnostic.stdout.slice(0,16000);
 console.log(JSON.stringify({kind:'q016-prior-test-diagnosis',testHash:sha(priorTest),cleanCounts:priorMutation.clean.counts,diagnostic:failures}));
 const priorRepairReport=json(join(priorRepairRoot,'report.json')),priorRepairReceipt=json(join(priorRepairRoot,'tests-author/01.receipt.json')),priorRepairTest=read(join(priorRepairRoot,'tests-author/01.raw.txt')),priorRepairRed=json(join(priorRepairRoot,'screen/authored-red.json'));
 if(priorRepairReport.requestId!=='Q016-dev-test-repair-direct-20261129-02'||priorRepairReport.fixtureHash!==fixtureHash||priorRepairReport.authoredRed.counts.tests!==1||priorRepairReceipt.status!=='accepted'||priorRepairReceipt.reportedModel!=='nvidia/nemotron-3.5-lightning-30b-a3b'||priorRepairReceipt.rawHash!==sha(priorRepairTest)||sha(priorRepairTest)!=='e6c3b05ad1833fc8a8a8719de867b537cff73f5c6267028ca50a087c74700f2d'||priorRepairRed.lockedTestHash!==sha(priorRepairTest)||typeof priorRepairRed.diagnostic?.stdout!=='string')throw Error('prior whole-suite repair evidence invalid');
 save('prior/failed-whole-suite.raw.txt',priorRepairTest);save('prior/failed-whole-suite.receipt.json',priorRepairReceipt);save('prior/failed-whole-suite-red.json',priorRepairRed);
 console.log(JSON.stringify({kind:'q016-whole-suite-diagnosis',testHash:sha(priorRepairTest),counts:priorRepairRed.counts,diagnostic:priorRepairRed.diagnostic.stdout.slice(0,4000)}));
 const best=read(join(priorBestRoot,'artifact/model-patched-tests.mjs')),bestBinding=json(join(priorBestRoot,'artifact/test-patch-binding.json')),bestMutation=json(join(priorBestRoot,'screen/mutation.json')),bestReport=json(join(priorBestRoot,'report.json'));
 const bestHash='47fcfa1f18a2216960225606a99f46e17361c889505472053a4d81612f83e4a4';
 const bestNames=['list throws on invalid tenant','title trimmed to 1-80 chars','changed payload returns conflict'];let reconstructed=priorTest;const bestReceipts=[];
 for(let i=0;i<bestNames.length;i++){
   const seq=String(i+1).padStart(2,'0'),raw=read(join(priorBestRoot,'tests-author',seq+'.raw.txt')),receipt=json(join(priorBestRoot,'tests-author',seq+'.receipt.json'));
   if(receipt.status!=='accepted'||receipt.reportedModel!==PRIOR_AUTHOR||receipt.rawHash!==sha(raw)||bestBinding.patches[i].hash!==sha(raw))throw Error('prior best patch receipt invalid');
   reconstructed=applyDevSectionPatch(reconstructed,bestNames[i],JSON.parse(raw));bestReceipts.push(receipt);
   save('prior/best-patch-'+seq+'.raw.txt',raw);save('prior/best-patch-'+seq+'.receipt.json',receipt);
 }
 if(reconstructed!==best||sha(best)!==bestHash||bestBinding.originalHash!==sha(priorTest)||bestBinding.resultHash!==bestHash||bestMutation.clean.lockedTestHash!==bestHash||bestMutation.clean.counts.pass!==10||bestReport.newInferenceCalls!==3)throw Error('prior best 10/12 candidate provenance rejected');
 save('prior/best-test.mjs',best);save('prior/best-mutation.json',bestMutation);
 // The only rejected field was a descriptive display name; receipt path and scope own the slot.
 const priorSpecReport=json(join(priorSpecRoot,'report.json')),priorSpecCatalog=json(join(priorSpecRoot,'prior/kilo-catalogue.json'));
 const oldRequest={...req,requestId:'Q016-dev-verified-kilo-anonymous-contract-compiler-20261129-07'};delete oldRequest.priorSpecRun;delete oldRequest.priorSpecArtifactId;delete oldRequest.priorCodeRun;delete oldRequest.priorCodeArtifactId;delete oldRequest.repairAuthor;
 const oldScope=canonicalHash({source:SOURCE,fixtureHash,request:oldRequest,runId:46230691010});
 const specScope=canonicalHash({scope:oldScope,bestHash,mode:'contract-typed-test-specs-v1'});
 const targets=[{seq:'01',path:'title-spec.json',name:bestNames[1],hash:'5c70fb1dac9037ef3daa7c9fcff1ccec356423137f7be18342c69ad67aa8f9fe'},{seq:'02',path:'conflict-spec.json',name:bestNames[2],hash:'27f0faf9a236f598d2ecbea64c73ed3e7069121fd2cf76f3d0f4c63c73bc3142'}];
 if(priorSpecReport.requestId!==oldRequest.requestId||priorSpecReport.fixtureHash!==fixtureHash||priorSpecReport.newInferenceCalls!==2||priorSpecReport.failure!=='invalid typed test spec'||!Array.isArray(priorSpecCatalog)||![A,R].every(id=>priorSpecCatalog.some(x=>x.id===id&&strictFree(x))))throw Error('prior Kilo exact route/spec evidence invalid');
 const tests={files:[],receipts:[]},labels=[];let testCode=best;
 for(const target of targets){
   const raw=read(join(priorSpecRoot,'tests-author',target.seq+'.raw.txt')),receipt=json(join(priorSpecRoot,'tests-author',target.seq+'.receipt.json')),attempt=json(join(priorSpecRoot,'tests-author',target.seq+'.attempt.json'));
   const meta={schema:1,scope:specScope,model:A,path:target.path,format:'json_object',maxTokens:3000,priorHashes:tests.files.map(x=>({path:x.path,hash:sha(x.content)}))};
   if(Object.entries(meta).some(([k,v])=>JSON.stringify(attempt[k])!==JSON.stringify(v)||JSON.stringify(receipt[k])!==JSON.stringify(v))||receipt.promptHash!==attempt.promptHash||receipt.status!=='accepted'||receipt.httpStatus!==200||receipt.reportedModel!==A||receipt.finishReason!=='stop'||receipt.usage.cost!==0||sha(raw)!==target.hash||receipt.rawHash!==target.hash)throw Error('prior Kilo exact spec receipt rejected');
   const spec=JSON.parse(raw);const before=canonicalHash(spec.steps);
   const compiled=compileDevTestSpec(spec,target.name,{controllerBoundName:true});
   if(canonicalHash(spec.steps)!==before)throw Error('model-authored expectations changed');
   testCode=applyDevSectionPatch(testCode,target.name,{replacement:compiled});
   labels.push({path:target.path,modelLabel:spec.name,controllerLabel:target.name,stepsHash:before,rawHash:target.hash});
   tests.files.push({path:target.path,content:raw});tests.receipts.push(receipt);
   save('prior/spec-'+target.seq+'.raw.txt',raw);save('prior/spec-'+target.seq+'.receipt.json',receipt);save('prior/spec-'+target.seq+'.attempt.json',attempt);
 }
 report.reusedSpecCalls=2;report.reusedSpecTokens=tests.receipts.reduce((n,x)=>n+x.usage.total_tokens,0);report.reusedSpecCost=0;report.controllerLabelBindings=labels;
 save('artifact/model-patched-tests.mjs',testCode);save('artifact/test-patch-binding.json',{originalHash:sha(priorTest),baseHash:bestHash,patches:tests.files.map(x=>({path:x.path,hash:sha(x.content)})),resultHash:sha(testCode),receipts:tests.receipts,labels,strategy:'exact-model-typed-spec-replay-controller-labels-only'});
 const authoredRed=await evaluateReviewReproduction(starter,testCode,{image});save('screen/authored-red.json',authoredRed);report.authoredRed=compact(authoredRed);
 if(authoredRed.status!=='behavior-fail'||authoredRed.counts.fail<1||authoredRed.counts.tests<12)throw Error('model-authored tests did not reproduce intended RED');
 const mutation=await evaluateQuinnTests(testCode,{image,clean:control('normal'),mutants:[control('edge'),control('adversarial')]});save('screen/mutation.json',mutation);
 report.mutation={status:mutation.status,clean:compact(mutation.clean),mutants:mutation.mutants.map(compact)};
 if(mutation.status!=='mutation-screen-pass'||mutation.clean.counts.tests<12)throw Error('authored tests failed correct-control/mutation gate; implementation withheld');
 const testHash=sha(testCode),priorCode=read(join(priorCodeRoot,'code-author/01.raw.txt')),priorCodeReceipt=json(join(priorCodeRoot,'code-author/01.receipt.json')),priorCodeAttempt=json(join(priorCodeRoot,'code-author/01.attempt.json')),priorCodeReport=json(join(priorCodeRoot,'report.json')),priorLocked=json(join(priorCodeRoot,'screen/locked-green.json')),priorAuthored=json(join(priorCodeRoot,'screen/authored-green.json'));
 const codeHash='c60e5071bb275f93c4645632dd039b0cb015ceab6e9c98093c06a6470eb12e9b';
 const previousRequest={...req,requestId:'Q016-dev-kilo-exact-spec-replay-20261129-08'};delete previousRequest.priorCodeRun;delete previousRequest.priorCodeArtifactId;delete previousRequest.repairAuthor;
 const previousScope=canonicalHash({source:SOURCE,fixtureHash,request:previousRequest,runId:46230923134});
 const priorCodeScope=canonicalHash({scope:previousScope,testHash,red:priorCodeReport.authoredRed,mutations:priorCodeReport.mutation});
 const priorCodeMeta={schema:1,scope:priorCodeScope,model:A,path:'board.mjs',format:'text',maxTokens:3000,priorHashes:[]};
 if(priorCodeReport.requestId!==previousRequest.requestId||priorCodeReport.fixtureHash!==fixtureHash||priorCodeReport.newInferenceCalls!==1||priorCodeReport.artifactHash!=='404bdaa357161074a013d614109aaf6055962fd5385fa0b4b9fce9890b7fbe5a'||Object.entries(priorCodeMeta).some(([k,v])=>JSON.stringify(priorCodeAttempt[k])!==JSON.stringify(v)||JSON.stringify(priorCodeReceipt[k])!==JSON.stringify(v))||priorCodeAttempt.promptHash!==priorCodeReceipt.promptHash||priorCodeReceipt.status!=='accepted'||priorCodeReceipt.httpStatus!==200||priorCodeReceipt.reportedModel!==A||priorCodeReceipt.finishReason!=='stop'||priorCodeReceipt.usage.cost!==0||sha(priorCode)!==codeHash||priorCodeReceipt.rawHash!==codeHash||testHash!=='11b73fa30a2f1560b5b5fd9a4bcaec004639916bb565a59bd577416bb3920665'||priorLocked.candidateHash!==codeHash||priorAuthored.candidateHash!==codeHash||priorAuthored.lockedTestHash!==testHash||priorLocked.counts.pass!==11||priorAuthored.counts.pass!==11)throw Error('prior exact implementation receipt invalid');
 save('prior/code.raw.mjs',priorCode);save('prior/code.receipt.json',priorCodeReceipt);save('prior/code.attempt.json',priorCodeAttempt);save('prior/code-locked-failure.json',priorLocked);save('prior/code-authored-failure.json',priorAuthored);
 const baselineLocked=await evaluateBoardCode(priorCode,{image}),baselineAuthored=await evaluateReviewReproduction(priorCode,testCode,{image});save('screen/baseline-locked.json',baselineLocked);save('screen/baseline-authored.json',baselineAuthored);
 if(baselineLocked.status!=='behavior-fail'||baselineLocked.counts.pass!==11||baselineAuthored.status!=='behavior-fail'||baselineAuthored.counts.pass!==11)throw Error('single-defect baseline did not reproduce');
 report.baselineCode={locked:compact(baselineLocked),authored:compact(baselineAuthored)};
 const implementation=await single('code-repair','cache-patch.json',REPAIR,1800,canonicalHash({scope,codeHash,testHash,locked:report.baselineCode.locked,authored:report.baselineCode.authored,mode:'two-cache-operations'}),
 'Repair only two existing code snippets. Return JSON {"lookup":"replacement lookup block","store":"replacement successful-write cache line(s)"}; no entire method, explanation or fences. The lookup must use per-tenant requestId key and collision-safe identity of id, trimmedTitle and expectedVersion. If that requestId already succeeded with identical payload, return cloned original result; if different payload, return {ok:false,code:"conflict"} BEFORE stale/version logic. The same store snippet will replace BOTH existing successful cache writes; store requestId plus fingerprint and the successful result, never failed results. Existing scope variables requestId,id,trimmedTitle,expectedVersion,tenantData.requestCache,result,cloneResult. Preserve all other code, no new dependencies. Exact source snippets: '+JSON.stringify(devCacheSections(priorCode)));
 const code=applyDevCachePatch(priorCode,JSON.parse(implementation.files[0].content)),artifact=intakeFrontierArtifact(fixture,{files:[{path:'board.mjs',content:code},{path:'board.test.mjs',content:testCode}]});
 report.reusedCodeTokens=priorCodeReceipt.usage.total_tokens;report.reusedCodeCost=0;save('artifact/repaired-board.mjs',code);save('artifact/code-patch-binding.json',{originalHash:codeHash,patchHash:sha(implementation.files[0].content),resultHash:sha(code),receipt:implementation.receipts[0]});
 report.artifactHash=artifact.artifactHash;save('artifact/manifest.json',artifact);
 const locked=await evaluateBoardCode(code,{image}),authored=await evaluateReviewReproduction(code,testCode,{image});save('screen/locked-green.json',locked);save('screen/authored-green.json',authored);
 if(locked.candidateHash!==sha(code)||authored.candidateHash!==sha(code)||authored.lockedTestHash!==testHash)throw Error('green receipt digest mismatch');
 report.lockedGreen=compact(locked);report.authoredGreen=compact(authored);
 if(locked.status!=='behavior-pass'||locked.counts.pass!==12||authored.status!=='behavior-pass'||authored.counts.tests!==mutation.clean.counts.tests)throw Error('unchanged locked/author tests failed; no independent review');
 const evidence={E1:{code,testCode,artifactHash:artifact.artifactHash},E2:{fixtureHash,contract:fixture.contract},E3:report.lockedRed,E4:report.authoredRed,E5:report.mutation,E6:{locked:report.lockedGreen,authored:report.authoredGreen},E7:{priorRejectedTestReceipt:priorReceipt,priorCleanCounts:priorMutation.clean.counts,failedWholeSuite:priorRepairReceipt,priorBestReceipts:bestReceipts,typedSpecReceipts:tests.receipts,labelBindings:labels,compiler:'dev-contract-test-tool.mjs',testHash:sha(testCode),priorCodeReceipt,codeRepair:implementation.receipts},E8:{source:SOURCE,runId,lockedSource:true,originalTestAuthor:priorRequest.author,author:A,repairAuthor:REPAIR,reviewer:R,synthetic:true,productionReady:false,paidFallback:false}};
 const packet={artifactHash:artifact.artifactHash,checklist:criteria,evidence};save('review/packet.json',packet);
 const result=await single('independent','review.json',R,3200,canonicalHash(packet),'Independent senior engineer: review exact synthetic artifact and trusted execution evidence. Evaluate all eight criteria against E1–E8, distinguish planned/verified evidence. Do not assume deployment or formal qualification. Reject material defects, incompatible contract, missing tests or unsupported claims. Return only JSON with artifactHash, checks (exact ids c1..c8 each pass boolean, reason 15–300 chars, evidence comma-separated actual E1..E8), independentChallenge 40–500 chars. Packet: '+JSON.stringify(packet));
 const review=JSON.parse(result.files[0].content);if(!reviewValid(review,criteria,artifact.artifactHash))throw Error('independent review schema/evidence binding invalid');
 report.score=review.checks.reduce((n,x,i)=>n+(x.pass?criteria[i].points:0),0);report.review=review;
 report.eligible=report.score>=90&&review.checks.slice(0,4).every(x=>x.pass)&&A!==R&&REPAIR!==R;report.status=report.eligible?'synthetic-case-pass':'case-needs-repair';save('review/decision.json',review);
}catch(e){report.failure=String(e.message??e).replace(/[^a-zA-Z0-9 :_./-]/g,'').slice(0,200)}
const receipts=['tests-author','code-author','code-repair','independent'].flatMap(dir=>existsSync(join(root,dir))?readdirSync(join(root,dir)).filter(x=>x.endsWith('.receipt.json')).map(x=>json(join(root,dir,x))):[]);
report.receipts=receipts.map(x=>({path:x.path,status:x.status,reportedModel:x.reportedModel,finishReason:x.finishReason,rawHash:x.rawHash,usage:x.usage,failure:x.failure}));
report.measuredTokens=receipts.every(x=>Number.isSafeInteger(x.usage?.total_tokens))&&receipts.length?receipts.reduce((n,x)=>n+x.usage.total_tokens,0):null;
save('report.json',report);console.log(JSON.stringify(report));if(!report.eligible)process.exitCode=1;
