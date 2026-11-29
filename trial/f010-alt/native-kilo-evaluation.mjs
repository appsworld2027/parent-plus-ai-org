import {readFileSync,writeFileSync,mkdirSync,appendFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {discoveryPacket} from '../../source/scripts/discovery-packet.mjs';
import {generateNative} from '../../source/scripts/discovery-native.mjs';
const exact='406ac1f23e693aa1434b5b84e991ecab20ac5587',model='nvidia/nemotron-3-ultra-550b-a55b:free',endpoint='https://ai-gateway.kilo.ai/api/v1',out='trial-output/f010-existing-native-kilo',sha=s=>createHash('sha256').update(s).digest('hex');
mkdirSync(out,{recursive:true});const save=(n,v)=>writeFileSync(out+'/'+n,typeof v==='string'?v:JSON.stringify(v,null,2)+'\n',{flag:'wx'});
const report={scope:'supervised live existing discoveryPacket and generateNative on actual F010 task; no CLI main invocation, commit, publication, or stage transition',exact,model,paidFallback:false,stageAdvanced:false,providerCalls:0};
try{
 if(execFileSync('git',['-C','source','rev-parse','HEAD'],{encoding:'utf8'}).trim()!==exact)throw Error('wrong exact candidate checkout');
 const task=readFileSync('trial/f010-alt/issue-170-exact-task.txt','utf8'),skill=readFileSync('source/.ai/skills/superpowers/brainstorming/SKILL.md','utf8'),template=readFileSync('source/templates/PRODUCT_THINKING.md','utf8');
 const onboarding="## 1. Bounded supervised trial\nMaya, existing role. No stage advancement or write actions. Exact issue product requirements below; this is a supervised internal pilot, not permission to publish.\n## 3. Feature contract\nIssue #170 remains ai:discovery. Original Groq run 46144125809 failed 429 during document generation; no complete canonical contract or stage advance. The integrated candidate is audit-only; do not claim tests passed, founder approval, implementation, or autonomous completion in discovery design. Reject deletion of an assertion-bearing test file even when it has no app imports and measured app coverage is unchanged. Distinguish configured thresholds from measured coverage. Jest negative thresholds are valid maximum-uncovered counts: -5 to -10 is a relaxation and must be rejected; -10 to -5 is stricter. Cover positive, negative, global and scoped thresholds; lowered and removed floors; constant-true assertions; weakened matchers/values; assertion deletion; renamed locked tests; skip/focus; ordinary and delivery PRs; changed, deleted and renamed paths. Preserve positive controls for app-only changes, legitimate new tests, unchanged/stricter floors and unrelated config. Ambiguous refactors require a distinct independent reviewer. Bind tests-first red/green and reviewer identity/verdict to the exact candidate SHA. No merge, release or deployed preview.";
 report.taskHash=sha(task);report.skillHash=sha(skill);report.templateHash=sha(template);report.onboardingHash=sha(onboarding);
 const catalog=await fetch(endpoint+'/models',{redirect:'error',signal:AbortSignal.timeout(15000)});const entry=(await catalog.json()).data.find(m=>m.id===model);
 if(!catalog.ok||!entry||Number(entry.pricing?.prompt)!==0||Number(entry.pricing?.completion)!==0)throw Error('exact free catalogue unavailable');
 const packet=name=>discoveryPacket({task,onboarding,skill,template,repo:'appsworld2027/parent-plus-ai-org',issue:'170',slug:'f010-quality-drift',folder:'docs/product',branch:'ai/contract-f010-quality-drift',document:name})+(name==='ACCEPTANCE.md'?'\nUse the exact A01–A16 scenario IDs and meanings from the native acceptance brief; do not reuse these IDs for reviewer-rubric labels. For every A case include Setup, Expected and Evidence needed. Keep negative cases separate; add P01–P09, B01–B03 and R01–R03 under their own IDs.':'')+(name==='REPORT'?'\nREPORT: exactly five short bullet lines, each at most 25 words after its bold label: Problem, Recommendation, Evidence, Tradeoff, Founder decision. Maximum 130 words total. No title, table, introduction, conclusion, appendix or repeated prior-document content. State evidence still required, not tests passed. Routine engineering choices require no founder decision; say none if no consequential product decision exists. Count words before returning JSON.':'');
 const output=await generateNative({packet,cap:7000,evaluationProvider:'kilo',
  call:async(req,name)=>{
   report.providerCalls++;
   if(req.model!==model)throw Error('model outside exact live free route');
   const res=await fetch(endpoint+'/chat/completions',{method:'POST',redirect:'error',headers:{'Content-Type':'application/json'},body:JSON.stringify(req),signal:AbortSignal.timeout(150000)});
   const raw=await res.text();if(!res.ok){save(name+'-error.txt',raw.slice(0,20000));throw Error('HTTP '+res.status+' for '+name);}
   const o=JSON.parse(raw);save(name+'-provider.json',raw);
   return o;
  },
  record:(name,requestSha,response)=>{const receipt={name,requestSha,model:response.model,finishReason:response.choices?.[0]?.finish_reason,usage:response.usage??null,responseHash:sha(JSON.stringify(response))};appendFileSync(out+'/receipts.jsonl',JSON.stringify(receipt)+'\n');console.log(JSON.stringify(receipt));},
  pause:async()=>new Promise(resolve=>setTimeout(resolve,1000))
 });
 const names=Object.keys(output),manifest=Object.fromEntries(names.map(n=>[n,sha(output[n])]));
 for(const n of names)save(n==='REPORT'?'REPORT.md':n,output[n]);
 report.artifactHash=sha(JSON.stringify(manifest));report.manifest=manifest;report.status='four-existing-native-docs-produced-structural-pass-review-required';save('manifest.json',{manifest,artifactHash:report.artifactHash,exact,model,notCanonical:true});
}catch(e){report.status='blocked';report.failure=String(e.message).slice(0,240);}
save('report.json',report);console.log(JSON.stringify(report));if(report.status!=='four-existing-native-docs-produced-structural-pass-review-required')process.exitCode=1;
