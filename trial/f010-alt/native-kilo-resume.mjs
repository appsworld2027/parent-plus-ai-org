import {readFileSync,writeFileSync,mkdirSync,appendFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {discoveryPacket} from '../../source/scripts/discovery-packet.mjs';
import {generateNative} from '../../source/scripts/discovery-native.mjs';
const exact='263a54fae102572eea07b1494bb4a4613ed32994',model='nvidia/nemotron-3-ultra-550b-a55b:free',endpoint='https://ai-gateway.kilo.ai/api/v1',out='trial-output/f010-existing-native-kilo-resume',sha=s=>createHash('sha256').update(s).digest('hex');
mkdirSync(out,{recursive:true});const save=(n,v)=>writeFileSync(out+'/'+n,typeof v==='string'?v:JSON.stringify(v,null,2)+'\n',{flag:'wx'});
const report={scope:'supervised exact native receipt recovery and REPORT-only live retry; no CLI main invocation, commit, publication, or stage transition',exact,model,paidFallback:false,stageAdvanced:false,providerCalls:0};
try{
 if(execFileSync('git',['-C','source','rev-parse','HEAD'],{encoding:'utf8'}).trim()!==exact)throw Error('wrong exact candidate checkout');
 const task=readFileSync('trial/f010-alt/issue-170-exact-task.txt','utf8'),skill=readFileSync('source/.ai/skills/superpowers/brainstorming/SKILL.md','utf8'),template=readFileSync('source/templates/PRODUCT_THINKING.md','utf8');
 const onboarding="## 1. Bounded supervised trial\nMaya, existing role. No stage advancement or write actions. Exact issue product requirements below, prior workflow correction is not permission to publish.\n## 3. Feature contract\nIssue #170 remains ai:discovery. Original Groq run 46144125809 failed 429 during third document; no complete canonical contract or stage advance. The integrated candidate is audit-only; do not claim tests passed, founder approval, implementation, or autonomous completion in discovery design. Known reviewer concerns: distinguish configured threshold vs measured coverage; explicit separate negatives for trivially true, weaker matcher/value, assertion deletion, test deletion despite no target app coverage, lowered threshold, removed threshold, renamed locked tests, skip/focus; positive controls app-only, legitimate new tests, unchanged and increased thresholds, unrelated config; ordinary and delivery modes, deletion and renames, scoped and negative Jest thresholds. No invented exception. Independent review for ambiguous refactors. Bind future test and independent reviewer evidence to exact candidate, no merge or deployed preview.";
 report.taskHash=sha(task);report.skillHash=sha(skill);report.templateHash=sha(template);report.onboardingHash=sha(onboarding);
 const prior='trial-output/prior-native',priorReport=JSON.parse(readFileSync(prior+'/report.json','utf8'));
 if(priorReport.exact!=='59b063fbddc5725a0bd9d8096a6845eb8684cecb'||priorReport.failure!=='Native document exceeds word limit for REPORT'||priorReport.providerCalls!==4)throw Error('wrong prior failed native trial');
 for(const k of ['taskHash','skillHash','templateHash','onboardingHash'])if(priorReport[k]!==report[k])throw Error('prior source identity mismatch '+k);
 const rows=readFileSync(prior+'/receipts.jsonl','utf8').trim().split('\n').map(JSON.parse),names=['SUMMARY.md','ACCEPTANCE.md','PRODUCT_THINKING.md','REPORT'];
 if(rows.length!==4||rows.some((r,i)=>r.name!==names[i]||r.model!==model||r.finishReason!=='stop'||r.usage?.cost!==0))throw Error('prior exact provider receipt mismatch');
 const resume=Object.fromEntries(rows.slice(0,3).map(row=>{const response=JSON.parse(readFileSync(prior+'/'+row.name+'-provider.json','utf8'));if(sha(JSON.stringify(response))!==row.responseHash)throw Error('prior response hash mismatch');return [row.name,{requestSha:row.requestSha,responseHash:row.responseHash,response}]}));
 report.reused=[];
 const catalog=await fetch(endpoint+'/models',{redirect:'error',signal:AbortSignal.timeout(15000)});const entry=(await catalog.json()).data.find(m=>m.id===model);
 if(!catalog.ok||!entry||Number(entry.pricing?.prompt)!==0||Number(entry.pricing?.completion)!==0)throw Error('exact free catalogue unavailable');
 const packet=name=>discoveryPacket({task,onboarding,skill,template,repo:'appsworld2027/parent-plus-ai-org',issue:'170',slug:'f010-quality-drift',folder:'docs/product',branch:'ai/contract-f010-quality-drift',document:name})+(name==='ACCEPTANCE.md'?'\nKeep individually numbered cases with separate observable setup/change, expected reject/accept/review, and evidence. Include A01–A16 conceptually, no combined negative fixtures.':'')+(name==='REPORT'?'\nREPORT: use exactly five short bullet lines, each with at most 25 words after its bold label: Problem, Recommendation, Evidence, Tradeoff, Founder decision. Aim for no more than 130 words total. No heading, table, introduction, numbered fixture list, repetition of prior documents, conclusion, or appendix. Compress rather than omit substance. State evidence still required, not tests passed. Routine engineering choices require no founder decision; say none if no consequential product decision exists. Count words before returning JSON. Any report longer than 300 words is rejected.':'');
 const output=await generateNative({packet,cap:7000,evaluationProvider:'kilo',resume,onReuse:(name,requestSha,response)=>{report.reused.push({name,requestSha,responseHash:sha(JSON.stringify(response))});console.log('REUSED_EXACT '+JSON.stringify(report.reused.at(-1)));},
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
 if(report.providerCalls!==1||report.reused.length!==3)throw Error('expected exactly three reused documents and one fresh report');
 const outputNames=Object.keys(output),manifest=Object.fromEntries(outputNames.map(n=>[n,sha(output[n])]));
 for(const n of outputNames)save(n==='REPORT'?'REPORT.md':n,output[n]);
 report.artifactHash=sha(JSON.stringify(manifest));report.manifest=manifest;report.status='four-existing-native-docs-produced-structural-pass-review-required';save('manifest.json',{manifest,artifactHash:report.artifactHash,exact,model,notCanonical:true});
}catch(e){report.status='blocked';report.failure=String(e.message).slice(0,240);}
save('report.json',report);console.log(JSON.stringify(report));if(report.status!=='four-existing-native-docs-produced-structural-pass-review-required')process.exitCode=1;
