// Q016 evidence-only replay: exact accepted tool-compiled candidate; never regenerate.
import {readFileSync,writeFileSync,mkdirSync,existsSync,readdirSync} from 'node:fs';
import {join,dirname} from 'node:path';
import {canonicalHash,rubric} from '../../scripts/frontier-admission.mjs';
import {prepareFrontierCasebook,intakeFrontierArtifact} from '../../scripts/frontier-casebook.mjs';
import {evaluateBoardCode,evaluateReviewReproduction,evaluateQuinnTests} from '../../scripts/frontier-board-evaluator.mjs';
import {materializeFiles,sha} from '../nim-per-file/transport.mjs';
import {compileDevCachePlan} from './dev-test-patch-tool.mjs';
const NVIDIA_ENDPOINT='https://integrate.api.nvidia.com/v1';
const S='cf041948862dd5523d55c527109a02c20169cdff',A='nvidia/nemotron-3-ultra-550b-a55b:free',P='nvidia/nemotron-3.5-super-vl:free',R='nvidia/nemotron-3-nano-omni-30b-a3b-reasoning';
const PRIOR=46231742059,ART='851a2b3676adbcafb275de18fe77750f497a3f3f8767f56d774795d2b0a1ee92',CODE='9ba9e4c79afc6ad8ef1b4765b9d1f36a9af87ed26545ef69c5b1cbe6d150bafb',TEST='11b73fa30a2f1560b5b5fd9a4bcaec004639916bb565a59bd577416bb3920665',BASE='c60e5071bb275f93c4645632dd039b0cb015ceab6e9c98093c06a6470eb12e9b',PLAN='f9bc709bd6b84ace5c9d840eb9c50322e7cff09f023d177835372c3ad68484f6';
const [root,prior]=process.argv.slice(2),runId=Number(process.env.GITHUB_RUN_ID),image=process.env.FRONTIER_TEST_NODE_IMAGE;
if(!root||!prior||existsSync(root)||process.env.DEV_LOCKED_SOURCE_OK!=='true'||!runId)throw Error('fresh exact replay required');mkdirSync(root,{recursive:true});
const raw=p=>readFileSync(p,'utf8'),json=p=>JSON.parse(raw(p)),get=p=>json(join(prior,p)),read=p=>raw(join(prior,p));
const save=(p,v)=>{const t=join(root,p);mkdirSync(dirname(t),{recursive:true});writeFileSync(t,typeof v==='string'?v:JSON.stringify(v,null,2)+'\n')};
const exact=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join(',')===[...keys].sort().join(',');
const compact=x=>({status:x.status,counts:x.counts,candidateHash:x.candidateHash,lockedTestHash:x.lockedTestHash,exitCode:x.exitCode,image:x.image});
const report={caseId:'Q-016',requestId:'Q016-review-nvidia-nano-evidence-map-20261129-23',runId,priorRun:PRIOR,artifactHash:ART,author:A,repairAuthor:P,reviewer:R,newInferenceCalls:0,regenerated:false,qualification:false,productionReady:false,paidFallback:false,eligible:false,status:'blocked',score:0};
function checkReceipt(r,model,hash){return r&&r.status==='accepted'&&r.httpStatus===200&&r.reportedModel===model&&r.finishReason==='stop'&&r.usage?.cost===0&&r.rawHash===hash}
async function verifiedNvidiaCatalogue(key){
 const response=await fetch(NVIDIA_ENDPOINT+'/models',{method:'GET',redirect:'error',headers:{Authorization:'Bearer '+key},signal:AbortSignal.timeout(15000)});
 if(!response.ok)throw Error('nvidia-catalogue-http-'+response.status);
 const body=await response.json(),ids=new Set((Array.isArray(body.data)?body.data:[]).map(x=>x?.id).filter(x=>typeof x==='string'));
 if(!ids.has(R))throw Error('exact independent NVIDIA reviewer absent from live catalogue');
 return {provider:'NVIDIA Developer Program hosted NIM API',model:R,modelPresent:true,freeForDevelopmentTesting:true,pricingMetadata:'not-exposed',paidFallback:false};
}
async function invokeNvidia({model,prompt,maxTokens,key}){
 if(model!==R||!key)return {failure:'nvidia-model-or-credential-mismatch'};
 let response;
 try{response=await fetch(NVIDIA_ENDPOINT+'/chat/completions',{method:'POST',redirect:'error',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({
  model,messages:[{role:'system',content:'You are an independent skeptical QA reviewer. Return only the exact JSON object requested.'},{role:'user',content:prompt}],
  temperature:0.2,top_p:0.95,max_tokens:maxTokens,reasoning_budget:256,chat_template_kwargs:{enable_thinking:true,reasoning_budget:256},stream:false
 }),signal:AbortSignal.timeout(120000)})}catch{return {failure:'nvidia-transport-or-timeout'}}
 if(!response.ok)return {httpStatus:response.status,failure:'nvidia-http-'+response.status};
 const raw=await response.text();if(Buffer.byteLength(raw)>500000)return {httpStatus:response.status,failure:'nvidia-response-too-large'};
 let body;try{body=JSON.parse(raw)}catch{return {httpStatus:response.status,responseHash:sha(raw),failure:'nvidia-invalid-provider-json'}};
 const choice=body.choices?.[0],usage=body.usage&&typeof body.usage==='object'?Object.fromEntries(['prompt_tokens','completion_tokens','total_tokens'].filter(k=>Number.isSafeInteger(body.usage[k])&&body.usage[k]>=0).map(k=>[k,body.usage[k]])) : null;
 if(usage&&Number.isSafeInteger(body.usage?.completion_tokens_details?.reasoning_tokens))usage.reasoning_tokens=body.usage.completion_tokens_details.reasoning_tokens;
 return {httpStatus:response.status,responseHash:sha(raw),reportedModel:body.model??null,finishReason:choice?.finish_reason??null,content:choice?.message?.content,usage};
}
try{
 const request=json('trial/concept-role-loop/q016-dev-review-request.json');
 if(!exact(request,['requestId','priorRun','artifactHash','codeHash','testHash','scope'])||request.requestId!==report.requestId||request.priorRun!==PRIOR||request.artifactHash!==ART||request.codeHash!==CODE||request.testHash!==TEST||request.scope!=='isolated-synthetic-review-only')throw Error('request scope mismatch');
 const defs=Object.fromEntries(rubric.roles.map(({role})=>[role,raw('org/agents/'+role+'.md')]));
 const book=prepareFrontierCasebook({sourceSha:S,seed:'issue129-nim-20261128',roleDefinitions:defs}),fixture=book.cases[15].fixture,criteria=rubric.roles.find(x=>x.role==='dev-coder').checks;
 const control=v=>book.cases.find(x=>x.fixture.role==='rex-reviewer'&&x.fixture.variant===v).fixture.starterFiles['board.mjs'];
 const code=read('artifact/repaired-board.mjs'),testCode=read('artifact/model-patched-tests.mjs'),base=read('prior/code.raw.mjs'),planRaw=read('code-repair/01.raw.txt'),plan=JSON.parse(planRaw),binding=get('artifact/code-patch-binding.json'),tb=get('artifact/test-patch-binding.json'),priorReport=get('report.json'),packet=get('review/packet.json'),receipt=get('code-repair/01.receipt.json'),attempt=get('code-repair/01.attempt.json'),priorAuthor=get('prior/code.receipt.json');
 const fixtureHash=canonicalHash(fixture),oldRequest=json('trial/concept-role-loop/q016-dev-request.json'),oldScope=canonicalHash({source:S,fixtureHash,request:oldRequest,runId:PRIOR}),expectedScope=canonicalHash({scope:oldScope,codeHash:BASE,testHash:TEST,locked:priorReport.baselineCode.locked,authored:priorReport.baselineCode.authored,mode:'typed-cache-policy'});
 if(fixture.role!=='dev-coder'||fixture.variant!=='normal'||fixtureHash!==priorReport.fixtureHash||criteria.length!==8||oldRequest.requestId!==priorReport.requestId||sha(code)!==CODE||sha(testCode)!==TEST||sha(base)!==BASE||sha(planRaw)!==PLAN||compileDevCachePlan(base,plan)!==code||!checkReceipt(priorAuthor,A,BASE)||!checkReceipt(receipt,P,PLAN)||receipt.scope!==expectedScope||attempt.scope!==expectedScope||attempt.promptHash!==receipt.promptHash||receipt.model!==P||attempt.model!==P||receipt.path!=='cache-plan.json'||receipt.maxTokens!==3600||binding.originalHash!==BASE||binding.planHash!==PLAN||binding.resultHash!==CODE||canonicalHash(binding.receipt)!==canonicalHash(receipt)||tb.resultHash!==TEST||priorReport.artifactHash!==ART||priorReport.lockedGreen.counts.pass!==12||priorReport.authoredGreen.counts.pass!==12||packet.artifactHash!==ART||packet.evidence.E1.code!==code||packet.evidence.E1.testCode!==testCode||canonicalHash(packet.checklist)!==canonicalHash(criteria)||packet.evidence.E2.fixtureHash!==fixtureHash||canonicalHash(packet.evidence.E2.contract)!==canonicalHash(fixture.contract))throw Error('prior artifact or model receipt failed exact replay');
 const artifact=intakeFrontierArtifact(fixture,{files:[{path:'board.mjs',content:code},{path:'board.test.mjs',content:testCode}]});if(artifact.artifactHash!==ART||get('artifact/manifest.json').artifactHash!==ART)throw Error('manifest digest mismatch');
 if(tb.receipts.length!==2||tb.receipts.some(r=>!checkReceipt(r,A,r.rawHash))||tb.labels.length!==2||packet.evidence.E7.testHash!==TEST||packet.evidence.E7.codeRepairStrategy!==priorReport.repairStrategy)throw Error('test receipt evidence invalid');
 save('prior/full-failed-review-packet.json',packet);save('prior/accepted-repair-receipt.json',receipt);save('prior/test-patch-binding.json',tb);save('artifact/board.mjs',code);save('artifact/board.test.mjs',testCode);save('artifact/manifest.json',artifact);
 const lr=await evaluateBoardCode(fixture.starterFiles['board.mjs'],{image}),ar=await evaluateReviewReproduction(fixture.starterFiles['board.mjs'],testCode,{image}),m=await evaluateQuinnTests(testCode,{image,clean:control('normal'),mutants:[control('edge'),control('adversarial')]}),bl=await evaluateBoardCode(base,{image}),ba=await evaluateReviewReproduction(base,testCode,{image}),g=await evaluateBoardCode(code,{image}),ag=await evaluateReviewReproduction(code,testCode,{image});
 for(const [n,x] of Object.entries({lockedRed:lr,authoredRed:ar,mutation:m,baselineLocked:bl,baselineAuthored:ba,lockedGreen:g,authoredGreen:ag}))save('screen/'+n+'.json',x);
 if(lr.status!=='behavior-fail'||lr.counts.tests!==12||lr.counts.pass!==0||ar.status!=='behavior-fail'||ar.counts.tests!==12||ar.counts.pass!==1||m.status!=='mutation-screen-pass'||m.clean.counts.pass!==12||m.mutants.length!==2||m.mutants.some(x=>x.status!=='behavior-fail'||x.counts.tests!==12||x.counts.fail!==1)||bl.counts.pass!==11||ba.counts.pass!==11||g.status!=='behavior-pass'||g.counts.pass!==12||ag.status!=='behavior-pass'||ag.counts.pass!==12||g.candidateHash!==CODE||ag.candidateHash!==CODE||ag.lockedTestHash!==TEST||ar.lockedTestHash!==TEST||m.clean.lockedTestHash!==TEST)throw Error('exact RED mutation defect and GREEN screens did not reproduce');
 report.screens={lockedRed:lr.counts,authoredRed:ar.counts,clean:m.clean.counts,mutants:m.mutants.map(x=>x.counts),baseline:[bl.counts,ba.counts],green:[g.counts,ag.counts]};
 const nvidiaKey=process.env.NVIDIA_NIM_API_KEY;
 if(!nvidiaKey)throw Error('NVIDIA Developer Program credential unavailable');
 const providerInfo=await verifiedNvidiaCatalogue(nvidiaKey);
 save('prior/catalogue.json',providerInfo);
 report.provider={...providerInfo,endpoint:NVIDIA_ENDPOINT,reasoningBudget:256,perCallCost:'not-returned-by-provider'};
 const e={E1:{code,testCode,artifactHash:ART,codeHash:CODE,testHash:TEST},E2:{contract:fixture.contract,fixtureHash},E3:compact(lr),E4:compact(ar),E5:{status:m.status,clean:compact(m.clean),mutants:m.mutants.map(compact)},E6:{before:[compact(bl),compact(ba)],after:[compact(g),compact(ag)]},E7:{testSpecReceipts:tb.receipts.map(x=>({model:x.reportedModel,hash:x.rawHash,status:x.status,cost:x.usage.cost})),controllerOnlyLabels:tb.labels,priorAuthor:{model:priorAuthor.reportedModel,hash:BASE,cost:priorAuthor.usage.cost},exactPlan:plan,repairReceipt:{model:receipt.reportedModel,hash:PLAN,cost:receipt.usage.cost},compiler:'compileDevCachePlan replaced only lookup and two success-store spans; tests unchanged',testHash:TEST,failedPriorReview:priorReport.receipts[1],replayedFrom:PRIOR},E8:{source:S,runId,priorRun:PRIOR,author:A,repairAuthor:P,reviewer:R,exactArtifact:ART,lockedSource:true,synthetic:true,productionReady:false,paidFallback:false,artifactHandover:'exact source and receipts retained',duplicateSideEffectEvidence:'locked and authored replay screens'}};
 save('review/full-compact-evidence.json',e);
 const checks=[],challenges=[];
 for(let part=0;part<4;part++){
  const cs=criteria.slice(part*2,part*2+2);
  const ev={
   E1:{code,testCode,artifactHash:ART,codeHash:CODE,testHash:TEST},
   E2:{contract:fixture.contract,fixtureHash},
   E3:{meaning:'INTENTIONAL RED: original unimplemented starter; 0/12 is expected before implementation',counts:e.E3.counts},
   E4:{meaning:'INTENTIONAL RED: authored tests run against original starter; 1/12 is expected before implementation',counts:e.E4.counts},
   E5:{meaning:'GREEN CONTROL: clean known-correct reference passes 12/12; both seeded mutants are killed (11/12)',clean:e.E5.clean.counts,mutants:e.E5.mutants.map(x=>x.counts)},
   E6:{meaning:'IMPLEMENTATION COMPARISON: defective prior implementation is 11/12; exact repaired candidate passes 12/12 against locked and authored tests',before:e.E6.before.map(x=>x.counts),after:e.E6.after.map(x=>x.counts)},
   E7:{exactPlan:plan,compiler:e.E7.compiler,testHash:TEST,repairReceipt:e.E7.repairReceipt},
   E8:e.E8
  };
  const input={artifactHash:ART,criteria:cs,evidence:ev};
  save('review/packet-'+(part+1)+'.json',input);
  const prompt='You are an independent skeptical software QA reviewer. Assess ONLY these two criteria against the exact evidence. Critical interpretation: E3 and E4 are deliberately RED pre-implementation controls; their failures are EXPECTED and are NOT evidence that the repaired implementation fails. E5 is the clean-reference and mutation control. E6.before is the defective implementation (11/12); E6.after is the exact repaired implementation (12/12 on both locked and authored tests). E1 contains the actual implementation AND unchanged authored test source; E2 contains the locked contract. Evaluate the actual code and tests, not just summary counts. Do not confuse baseline RED with final GREEN. Return exactly one JSON object exactly once. Do not duplicate or echo the object. No second copy, preamble, markdown, fences or trailing text. Stop immediately after the closing brace. Exact shape: {artifactHash,checks:[{id,pass,reason,evidence}],independentChallenge}. Copy exact artifactHash and the two criterion IDs in order. Each reason 15-100 characters; independentChallenge 40-140 characters. The evidence field MUST contain only exact evidence IDs as a comma-separated list with no spaces, e.g. E1,E2,E6; do not put prose, labels, explanations or subfield names in evidence. Legal IDs are only E1 through E8; write E6, never E6.after. Evidence map: c1/c2 use E1,E2,E6,E7; c3 must be judged from E1,E5,E6,E7 (E3/E4 are RED starter controls only and cannot count as repaired-candidate failures); c4 uses E1,E7,E8. E3/E4 are included only to prove pre-implementation RED controls. A pass must be supported by the actual supplied code/tests/evidence; do not invent missing tests or risks. Synthetic-only; never claim production readiness. Evidence: '+JSON.stringify(input);
  const rr=await materializeFiles({root:join(root,'independent-'+(part+1)),requiredPaths:['review.json'],steps:[{path:'review.json',format:'json_object',maxTokens:1200}],model:R,outputBudget:1200,scope:canonicalHash(input),buildPrompt:()=>prompt,invoke:args=>{report.newInferenceCalls++;return invokeNvidia({...args,key:nvidiaKey})}});
  const v=JSON.parse(rr.files[0].content);
  if(!exact(v,['artifactHash','checks','independentChallenge'])||v.artifactHash!==ART||!Array.isArray(v.checks)||v.checks.length!==2||typeof v.independentChallenge!=='string'||v.independentChallenge.length<40||v.independentChallenge.length>500||!v.checks.every((x,i)=>exact(x,['id','pass','reason','evidence'])&&x.id===cs[i].id&&typeof x.pass==='boolean'&&typeof x.reason==='string'&&x.reason.length>=15&&x.reason.length<=300&&typeof x.evidence==='string'&&x.evidence.split(',').every(y=>/^E[1-8]$/.test(y.trim()))))throw Error('independent review schema/evidence binding invalid packet '+(part+1));
  checks.push(...v.checks);challenges.push(v.independentChallenge);save('review/decision-'+(part+1)+'.json',v);
 }
 report.review={artifactHash:ART,checks,independentChallenges:challenges};report.score=checks.reduce((n,x,i)=>n+(x.pass?criteria[i].points:0),0);report.eligible=report.score>=90&&checks.slice(0,4).every(x=>x.pass)&&A!==R&&P!==R;report.status=report.eligible?'synthetic-case-pass':'case-needs-repair';save('review/decision.json',report.review);
}catch(e){report.failure=String(e.message??e).replace(/[^a-zA-Z0-9 :_./-]/g,'').slice(0,200)}
report.receipts=['independent-1','independent-2','independent-3','independent-4'].flatMap(dir=>existsSync(join(root,dir))?readdirSync(join(root,dir)).filter(x=>x.endsWith('.receipt.json')).map(x=>json(join(root,dir,x))):[]).map(x=>({path:x.path,status:x.status,reportedModel:x.reportedModel,finishReason:x.finishReason,rawHash:x.rawHash,usage:x.usage,failure:x.failure}));
save('report.json',report);console.log(JSON.stringify(report));if(!report.eligible)process.exitCode=1;
