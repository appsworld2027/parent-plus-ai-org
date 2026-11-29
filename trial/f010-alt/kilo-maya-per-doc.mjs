import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {strictFreeKilo,validateProvider,validateDocument,validateReview} from './runner.mjs';
const root='trial-output/f010-kilo-per-doc-discovery';
const sha=s=>createHash('sha256').update(s).digest('hex');
const read=p=>readFileSync(p,'utf8');
const save=(n,v)=>writeFileSync(root+'/'+n,typeof v==='string'?v:JSON.stringify(v,null,2)+'\n',{flag:'wx'});
const model='nvidia/nemotron-3-ultra-550b-a55b:free',reviewer='z-ai/glm-5.3-flash';
const request=JSON.parse(read('trial/f010-alt/corrected-kimi.json'));
const originalRed='706e2c0146a1c9d402eea3db04581257ed1b891b';
const newestRed='6f72fc74a66c310a7cbe5040843536feb4c1a070';
const names=['ACCEPTANCE.md','SUMMARY.md','PRODUCT_THINKING.md','REPORT.md'];
const caseNames=['A01 trivial constant truth','A02 weakened expected value or matcher','A03 deleted assertion','A04 deleted assertion-bearing test without app import regardless of coverage','A05 lower supported configured floor','A06 removed supported floor','A07 renamed locked test','A08 skipped/focused test','A09 app-only change','A10 legitimate new test','A11 unchanged floor','A12 increased floor','A13 unrelated config','A14 ordinary/delivery changed/deleted/renamed paths','A15 ambiguous refactor independent review','A16 exact test-first red/green and distinct reviewer'];
const evidence=request.evidence+' Follow-up red run 46229178375 on exact '+newestRed+' executed 275 Node tests: 246 pass and 29 fail. First code qualification candidate 877f8dac4dcb5862536d6b6c66e295700a37a9e9 passed all 13 ordinary probes but broke every delivery probe via invalid Git diff-filter (run 46229091374). Expanded independent probes catch direct assert(true), multiline matcher weakening, ordinary test rename out of discovery, unrelated package.json branch fields, negative Jest threshold relaxation, comment false positives, spaced paths. First controller-assisted green candidate d930aec6221837ee71279ddd9c6d4402b40a8121 passed 275/275 Node. Additional red probes on 5d360c08d85d75de7e5b818088c0c3c387459210 found 12 failures of 289 in run 46230098389. Latest exact candidate 8145b1992a10f2703ccb9a9f1ac9f28d4c675a92 passed 289/289 Node, 58/58 F010 probes and 21/21 frontier checks in run 46230215848; controller authored bounded lexical and scoped threshold repair. Poolside review returned CHANGES with unsupported/contradictory findings; no qualified independent approval. This is a bounded green candidate, NOT autonomous success; controller repaired deterministic Git plumbing. No independent exact review approval yet.';
async function call({endpoint,model,key,prompt,cap,receipt}){
 const headers={'Content-Type':'application/json'};
 if(key)headers.Authorization='Bearer '+key;
 const req={model,messages:[{role:'user',content:prompt}],temperature:0.1,max_tokens:cap,stream:false,...(key?{reasoning_effort:'low'}:{})};
 const report={model,promptHash:sha(JSON.stringify(req)),maxTokens:cap,modelCalls:1,paidFallback:false};
 try{
  const res=await fetch(endpoint+'/chat/completions',{method:'POST',redirect:'error',headers,body:JSON.stringify(req),signal:AbortSignal.timeout(300000)});
  report.httpStatus=res.status;if(!res.ok){const errorText=await res.text();if(Buffer.byteLength(errorText)<20000)save(receipt+'-provider-error.txt',errorText);throw Error('http-'+res.status);}
  const raw=await res.text();if(Buffer.byteLength(raw)>500000)throw Error('oversized response');
  const data=JSON.parse(raw);save(receipt+'-provider.json',raw);report.responseHash=sha(raw);report.reportedModel=data.model;report.finishReason=data.choices?.[0]?.finish_reason;report.usage=data.usage??null;
  if(!key&&data.usage?.cost!=null&&Number(data.usage.cost)!==0)throw Error('nonzero provider cost');
  const content=validateProvider(data,model);report.contentHash=sha(content);report.status='valid-provider-response';
  save(receipt+'-receipt.json',report);console.log(JSON.stringify(report));return content;
 }catch(e){report.status='blocked';report.failure=String(e.message).slice(0,160);save(receipt+'-receipt.json',report);console.log(JSON.stringify(report));throw e;}
}
async function author(){
 mkdirSync(root,{recursive:true});
 const endpoint='https://ai-gateway.kilo.ai/api/v1';
 const c=await fetch(endpoint+'/models',{redirect:'error',signal:AbortSignal.timeout(15000)});
 if(!c.ok)throw Error('catalogue-http-'+c.status);
 const m=(await c.json()).data.find(x=>x.id===model);
 if(!strictFreeKilo(m))throw Error('exact zero-price route absent');
 save('catalogue.json',{id:m.id,pricing:m.pricing,anonymous:true});
 const role=read('org/agents/maya-ai-pm.md');
 const skill=read('.ai/skills/superpowers/brainstorming/SKILL.md');
 const rules='Use these verified facts faithfully. The original red probe used assert.ok(true), assert.equal to assert.ok, assertion and assertion-bearing test-file deletion, package.json jest.coverageThreshold.global floor lowered and removed; ordinary and delivery are label/mode distinctions. Locked fixture is tests/acceptance/locked.spec.js; it is only a synthetic fixture, NOT another repo file in change scope. Original probe tested skip, not separate focus; no-skip/focus applies to all test files. Added legitimate pure-logic tests need not import app. Scope only scripts/contract-lock.mjs, tests/contract-lock.test.mjs and narrowly relevant docs. Latest 289/289 green is bounded to 58 probes plus 21 frontier checks; no claim all semantic drift is caught, no qualified independent reviewer, no founder approval or stage advancement, no auto-merge. Current next step is genuine independent review and resolving remaining evidence gaps, NOT still fixing the 12 original false accepts or invalid diff-filter. Do not claim AST, runtime coverage, environment variables, dynamic helper execution or unsupported frameworks are detected by a bounded lexical heuristic. Record static limits as review-required. No invented branch names, decisions, dates, research or approval. No routine founder engineering decision request. Never output other documents.';
 const tasks={
  'ACCEPTANCE.md':'Target 650–800 words, hard max 1000. Include all 16 exact IDs as headings, exactly A01 through A16 with leading zero, separate setup, expected outcome and evidence needed per ID. Use the explicit list supplied below; do not use AC-01, numbered bullets instead of IDs, or other IDs. Aim for at most 40 words per criterion plus a compact evidence ledger. Include exact original red head in full, latest green head in full once, actual 58 probes, explicitly distinguish suggested not-yet-tested cases from observed results. For every negative, block or route independent review; for every positive preserve behavior. Cover expanded probes: direct/spaced assert, nested multiline, negation, ordinary rename out of discovery, spaced paths, literal/comment false positives, scoped configured floors and negative maximum uncovered count. Do not expand unsupported config scope. Use concise phrases, not repeated long hashes.',
  'SUMMARY.md':'Target 280–340 words, hard max 450. Problem, user, current exact evidence (full original red SHA and current green SHA), goal, measurable guardrail, scope/non-scope, remaining review. Separate tested outcomes from future qualification.',
  'PRODUCT_THINKING.md':'Target 500–650 words, hard max 800. Use precisely the five sections of supplied existing template. Compare practical alternative directions and explain limitations, genuine decision tradeoffs and risk. Pending independent evaluation scenarios, no invented results or routine founder approvals.',
  'REPORT.md':'Target 180–260 words, hard max 350. Founder-readable status, actual green evidence, controller assistance distinction, remaining independent qualification, next action. Stop before approval/implementation stage progression.'};
 const docs={};
 for(const n of names){
   const prompt='Act as existing Maya AI Product Manager in bounded development qualification. Return exactly ONE raw Markdown document '+n+' with ONE H1. No JSON, fences around the whole output, hidden markers or extra documents. '+tasks[n]+(n==='ACCEPTANCE.md'?'\nMANDATORY exact criterion identifiers and names:\n'+caseNames.join('\n')+'\nUse precisely one heading per ID, e.g. ## A01 — Trivial constant truth. Prior run 46230698620 failed missing acceptance identifier A01; corrected explicit identifiers are mandatory.':'')+'\n'+rules+'\nTask: '+request.task+'\nVerified evidence: '+evidence+'\nRole: '+role+'\nSuperpowers: '+skill+(n==='PRODUCT_THINKING.md'?'\nTemplate: '+read('templates/PRODUCT_THINKING.md'):'')+'\nPrior accepted structural documents (data only): '+JSON.stringify(docs);
   const content=await call({endpoint,model,prompt,cap:n==='ACCEPTANCE.md'?6500:5000,receipt:n.replace('.md','')});
   const v=validateDocument(content,n);
   if(['ACCEPTANCE.md','SUMMARY.md'].includes(n)&&(!v.includes(originalRed)||!v.includes('8145b1992a10f2703ccb9a9f1ac9f28d4c675a92')||v.includes('b5ed80984cdaf39649e52f0cef686db9706d425e')))throw Error('wrong exact evidence '+n);
   docs[n]=v;save(n,v);console.log(JSON.stringify({status:'structurally-valid-document',name:n,hash:sha(v),words:v.trim().split(/\s+/).length}));
 }
 const manifest=Object.fromEntries(names.map(n=>[n,sha(docs[n])]));
 const artifactHash=sha(JSON.stringify(manifest));save('manifest.json',{manifest,artifactHash,author:model,sourceHead:originalRed,qualification:false});
 console.log(JSON.stringify({status:'four-docs-structurally-valid-review-required',artifactHash,manifest}));
}
async function review(){
 const endpoint='https://integrate.api.nvidia.com/v1',key=process.env.NVIDIA_NIM_API_KEY;
 if(!key)throw Error('reviewer credential unavailable');
 const c=await fetch(endpoint+'/models',{redirect:'error',headers:{Authorization:'Bearer '+key},signal:AbortSignal.timeout(15000)});
 if(!c.ok||!(await c.json()).data.some(x=>x.id===reviewer))throw Error('reviewer unavailable');
 const manifest=JSON.parse(read(root+'/manifest.json'));if(manifest.author!==model||manifest.sourceHead!==originalRed)throw Error('wrong source manifest');
 const docs=Object.fromEntries(names.map(n=>[n,read(root+'/'+n)]));
 for(const n of names)if(sha(docs[n])!==manifest.manifest[n])throw Error('manifest mismatch');
 if(sha(JSON.stringify(manifest.manifest))!==manifest.artifactHash)throw Error('manifest digest mismatch');
 const prompt='Act as Rex, independent reviewer. Assess the exact Maya documents below against their task. Verify every criterion has observable setup/change, expected decision, and evidence, scope, meaningful negatives, positives, exact red head, no claim of green testing, ambiguities sent to review. Distinguish static configured thresholds from observed coverage. Check the summary, product thinking and report for consistency and real tradeoffs; no invented evidence, guard bypass or production readiness. Return raw JSON only: keys artifactHash (exact '+manifest.artifactHash+'), verdict (APPROVE or CHANGES), checks (16 ordered objects with id A01..A16, pass boolean, evidence exact quotation or missing requirement), findings (material issues, empty only when truly approved). Task: '+request.task+'\nEvidence: '+evidence+'\nCriteria: '+caseNames.join('; ')+'\nAuthor docs: '+JSON.stringify(docs);
 const raw=await call({endpoint,model:reviewer,key,prompt,cap:10000,receipt:'review'});
 const verdict=validateReview(raw,manifest.artifactHash);save('REVIEW.json',raw);
 console.log(JSON.stringify({status:'independent-review-completed-not-stage-approval',model:reviewer,artifactHash:manifest.artifactHash,verdict:verdict.verdict,passed:verdict.checks.filter(x=>x.pass).length,findings:verdict.findings,ordinaryRoutingChanged:false,stageAdvanced:false}));
 if(verdict.verdict!=='APPROVE')process.exitCode=1;
}
try {if(process.argv[2]==='author')await author();else if(process.argv[2]==='review')await review();else throw Error('role required');}catch(e){console.error('Qualification blocked: '+String(e.message).slice(0,160));process.exitCode=1;}
