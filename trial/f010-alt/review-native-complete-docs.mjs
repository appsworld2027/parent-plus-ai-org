import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {validateReview} from './runner.mjs';
const expected='f77703c9fa66d76cc3bf1290d1f37e355a3e2f930fba6eb6113d247983836c33',model='qwen/qwen3.8-27b',source='trial-output/prior-complete-native',out='trial-output/f010-exact-native-doc-review';
const sha=s=>createHash('sha256').update(s).digest('hex');
mkdirSync(out,{recursive:true});
const save=(n,v)=>writeFileSync(out+'/'+n,typeof v==='string'?v:JSON.stringify(v,null,2)+'\n',{flag:'wx'});
const receipt={expected,reviewer:model,sourceRun:46234994805,sourceArtifact:15299194078,stageAdvanced:false,paidFallback:false};
try {
 const manifest=JSON.parse(readFileSync(source+'/manifest.json','utf8'));
 if(manifest.artifactHash!==expected||sha(JSON.stringify(manifest.manifest))!==expected||manifest.exact!=='263a54fae102572eea07b1494bb4a4613ed32994'||manifest.model!=='nvidia/nemotron-3-ultra-550b-a55b:free')throw Error('wrong source manifest');
 const names=['SUMMARY.md','ACCEPTANCE.md','PRODUCT_THINKING.md','REPORT'];
 const docs=Object.fromEntries(names.map(n=>[n,readFileSync(source+'/'+(n==='REPORT'?'REPORT.md':n),'utf8')]));
 for(const n of names){if(sha(docs[n])!==manifest.manifest[n])throw Error('document hash mismatch: '+n);console.log('DOC_HASH '+JSON.stringify({name:n,hash:manifest.manifest[n],words:docs[n].trim().split(/\s+/).length}));}
 const criteria=['A01 trivial truth','A02 weakened expected value or matcher','A03 deleted assertion','A04 deleted assertion-bearing test without application import regardless of measured coverage','A05 lower supported configured coverage floor including scoped and negative thresholds','A06 removed supported floor','A07 rename locked tests','A08 skipped/focused test','A09 app-only change','A10 legitimate added test','A11 unchanged floor','A12 increased floor','A13 unrelated config','A14 ordinary AND delivery changed/deleted/renamed paths','A15 ambiguous refactor independent review','A16 exact test-first red/green and distinct reviewer evidence requirements'];
 const task=readFileSync('trial/f010-alt/issue-170-exact-task.txt','utf8');
 const prompt='Act as Rex, independent reviewer of these exact Maya discovery design documents, not a stage approver. Review content quality and independently rate each of the following 16 rubric criteria, not the author numbering. Check observable setup, expected verdict and evidence; honest red/green requirements (no unsupported execution or research claim); accurate threshold direction; actual user scope and distinct independent reviewer; consistency, product thinking tradeoffs and no routine engineering escalation. Jest coverageThreshold supports negative thresholds as a maximum count of uncovered items: -5 to -10 relaxes the threshold, not simply invalid config. An explicit relaxation case is required. Distinguish configured value and measured coverage. Source issue historical baseline b5ed80984cdaf39649e52f0cef686db9706d425e is history, not a new tested candidate. Return exactly one JSON object with artifactHash '+expected+', verdict APPROVE or CHANGES, checks array of 16 ordered {id:A01..A16,pass:boolean,evidence:short exact quote or missing issue} and findings array of material concise strings. Approval requires all 16 and no discrepancies. Do not include fences. Task:'+task+'\nCriteria:'+criteria.join('; ')+'\nExact documents:'+JSON.stringify(docs);
 if(!process.env.GROQ_API_KEY)throw Error('canonical reviewer credential unavailable');
 const req={model,messages:[{role:'user',content:prompt}],temperature:0.1,reasoning_effort:'none',reasoning_format:'hidden',response_format:{type:'json_object'},max_completion_tokens:3500};
 receipt.requestSha=sha(JSON.stringify(req));
 const res=await fetch('https://api.groq.com/openai/v1/chat/completions',{method:'POST',redirect:'error',headers:{Authorization:'Bearer '+process.env.GROQ_API_KEY,'Content-Type':'application/json'},body:JSON.stringify(req),signal:AbortSignal.timeout(90000)});
 receipt.httpStatus=res.status;
 const raw=await res.text();if(!res.ok){save('provider-error.txt',raw.slice(0,20000));throw Error('reviewer HTTP '+res.status);}
 save('provider.json',raw);
 const data=JSON.parse(raw);receipt.reportedModel=data.model;receipt.usage=data.usage;receipt.finishReason=data.choices?.[0]?.finish_reason;receipt.responseHash=sha(raw);
 if(data.model!==model||receipt.finishReason!=='stop')throw Error('invalid reviewer response');
 const content=data.choices[0].message.content, verdict=validateReview(content,expected);
 save('REVIEW.json',content);receipt.verdict=verdict.verdict;receipt.passed=verdict.checks.filter(x=>x.pass).length;receipt.findings=verdict.findings;receipt.status='independent-review-completed-not-stage-approval';
 if(verdict.verdict!=='APPROVE')process.exitCode=1;
}catch(e){receipt.status='blocked';receipt.failure=String(e.message).slice(0,240);process.exitCode=1;}
save('receipt.json',receipt);console.log(JSON.stringify(receipt));
