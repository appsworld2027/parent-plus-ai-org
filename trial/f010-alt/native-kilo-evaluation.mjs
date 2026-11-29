import {readFileSync,writeFileSync,mkdirSync,appendFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {discoveryPacket} from '../../source/scripts/discovery-packet.mjs';
import {generateNative} from '../../source/scripts/discovery-native.mjs';
const exact='e61c687c242b2a0114750f84736e2bb764962f2e',model='nvidia/nemotron-3-ultra-550b-a55b:free',endpoint='https://ai-gateway.kilo.ai/api/v1',out='trial-output/f010-existing-native-kilo',sha=s=>createHash('sha256').update(s).digest('hex');
mkdirSync(out,{recursive:true});const save=(n,v)=>writeFileSync(out+'/'+n,typeof v==='string'?v:JSON.stringify(v,null,2)+'\n',{flag:'wx'});
const report={scope:'supervised live existing discoveryPacket and generateNative on actual F010 task; no CLI main invocation, commit, publication, or stage transition',exact,model,paidFallback:false,stageAdvanced:false,providerCalls:0};
try{
 if(execFileSync('git',['-C','source','rev-parse','HEAD'],{encoding:'utf8'}).trim()!==exact)throw Error('wrong exact candidate checkout');
 const task=readFileSync('trial/f010-alt/issue-170-exact-task.txt','utf8'),skill=readFileSync('source/.ai/skills/superpowers/brainstorming/SKILL.md','utf8'),template=readFileSync('source/templates/PRODUCT_THINKING.md','utf8');
 const onboarding="## 1. Bounded supervised trial\nMaya, existing role. No stage advancement or write actions. This is a supervised internal pilot, not permission to publish.\n## 3. Exact F010 acceptance contract\nIssue #170 remains ai:discovery. Original Groq run 46144125809 failed HTTP 429; do not retry Groq or use a paid fallback. Reject deleting any assertion-bearing test file without app imports even if measured app coverage is unchanged. Configured thresholds are not measured coverage. Jest negative thresholds are valid maximum-uncovered counts: -5 to -10 relaxes and must reject; -10 to -5 tightens and should accept. Cover positive, negative, global and scoped floors, including lower and removed thresholds. A07 must include locked test file/path rename. A14 must include 12 cases: ordinary and delivery PR × changed, deleted and renamed paths × drift and legitimate changes. A16 must use PENDING_IMPLEMENTATION_COMMIT until a real implementation candidate exists; never treat historical b5ed809 or discovery source SHA e61c687 as the product candidate. A distinct independent reviewer (not the author) must bind its verdict to the eventual exact candidate SHA. P01 normal app-only accepted; P02 meaningful new test accepted; P03 unchanged thresholds accepted; P04 stricter thresholds accepted; P05 unrelated config accepted; P06 no-skip control accepted; P07 locked-suite rename rejection still works; P08 skip/focus rejection still works; P09 delivery app-only accepted. B01 missing threshold config must not crash and must say not configured; B02 syntax errors emit parse-error evidence; B03 more than 50 test files finish within existing CI timeout with performance evidence. R01 unavailable free route pauses with no paid fallback; R02 no auto-merge and exact candidate-SHA reviewer gate; R03 no release or deployed preview. Keep A/P/B/R namespaces separate. Do not claim tests passed, founder approval, implementation or autonomous completion. No merge, release or deployed preview.";
 report.taskHash=sha(task);report.skillHash=sha(skill);report.templateHash=sha(template);report.onboardingHash=sha(onboarding);
 const catalog=await fetch(endpoint+'/models',{redirect:'error',signal:AbortSignal.timeout(15000)});const entry=(await catalog.json()).data.find(m=>m.id===model);
 if(!catalog.ok||!entry||Number(entry.pricing?.prompt)!==0||Number(entry.pricing?.completion)!==0)throw Error('exact free catalogue unavailable');
 const packet=name=>discoveryPacket({task,onboarding,skill,template,repo:'appsworld2027/parent-plus-ai-org',issue:'170',slug:'f010-quality-drift',folder:'docs/product',branch:'ai/contract-f010-quality-drift',document:name})+(name==='ACCEPTANCE.md'?'\nUse A01–A16 only for the exact scenario meanings in the source acceptance brief; do not confuse these with reviewer-rubric IDs. Each A case needs Setup, Expected and Evidence needed. Use P01–P09, B01–B03 and R01–R03 with the exact meanings supplied in onboarding. Grouped P/B/R headings are acceptable if every ID is individually described. Keep negative cases separate and never invent evidence.':'')+(name==='REPORT'?'\nREPORT: exactly five short bullet lines, each at most 25 words after its bold label: Problem, Recommendation, Evidence, Tradeoff, Founder decision. Maximum 130 words total. No title, table, introduction, conclusion, appendix or repeated prior-document content. State evidence still required, not tests passed. Routine engineering choices require no founder decision; say none if no consequential product decision exists. Count words before returning JSON.':'');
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
