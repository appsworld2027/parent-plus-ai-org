import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {validateProvider} from './runner.mjs';
const exactCommit='8145b1992a10f2703ccb9a9f1ac9f28d4c675a92',model='minimaxai/minimax-m3.1-flash',endpoint='https://integrate.api.nvidia.com/v1';
const out='trial-output/f010-minimax-review';
const sha=s=>createHash('sha256').update(s).digest('hex');
const read=p=>readFileSync('source/'+p,'utf8');
const save=(n,v)=>writeFileSync(out+'/'+n,typeof v==='string'?v:JSON.stringify(v,null,2)+'\n',{flag:'wx'});
mkdirSync(out,{recursive:true});
const report={scope:'supervised independent code-review qualification',exactCommit,qualityRun:46230215848,redRun:46230098389,model,authorModel:'nvidia/nemotron-3-ultra-550b-a55b:free',controllerAssisted:true,modelCalls:0,paidFallback:false,stageAdvanced:false,productionReady:false};
try {
 if(execFileSync('git',['-C','source','rev-parse','HEAD'],{encoding:'utf8'}).trim()!==exactCommit)throw Error('wrong checkout');
 const key=process.env.NVIDIA_NIM_API_KEY;if(!key)throw Error('developer credential unavailable');
 const catalog=await fetch(endpoint+'/models',{redirect:'error',headers:{Authorization:'Bearer '+key},signal:AbortSignal.timeout(15000)});
 if(!catalog.ok||!(await catalog.json()).data.some(x=>x.id===model))throw Error('independent reviewer unavailable');
 const code=read('scripts/contract-lock.mjs'),tests=read('tests/contract-lock.test.mjs'),codeHash=sha(code),testsHash=sha(tests);
 report.codeHash=codeHash;report.testsHash=testsHash;
 const prompt='Act as Rex, independent code reviewer, in a supervised evaluation. Review exact candidate '+exactCommit+' guard SHA256 '+codeHash+' and tests SHA256 '+testsHash+'. Hosted run 46230215848: 289/289 Node tests, 21/21 frontier checks, 58 independent real Git fixture probes, zero failures. Earlier exact red run 46230098389: 12 failed of 289. Model authored multiple candidate patches, controller corrected Git/path plumbing. These are test facts, not proof of general correctness. Re-evaluate your previously rejected findings using exact independently reproduced results: 46230215848 PASSED separate negative thresholds -5 to -10 (must block) and -10 to -5 (must accept), unrelated custom.branches outside jest.coverageThreshold (must accept), locked rename, spaced file path and comments in both PR modes. New zero-inference exact-source witness run 46230743795 passed all 78 contract-lock tests including FULL package.json deletion blocked in both modes, unmodified code hash '+codeHash+'. Fixture passes BASE_REF exact commit, not origin. These facts refute prior claims of opposite outcomes; do not repeat them or weaken the tests. For each material finding identify a NEW uncovered deterministic reproduction and exact code quote, explain why current test evidence does not cover it. Do not invent a test result. Evaluate real residual limitations (known direct syntax vs aliases/dynamic code, valid new tests, scoped numeric floors). Do not assume broad unsupported language coverage. The reviewer is allowed to return CHANGES only with meaningful evidence; do not manufacture findings or auto-approve. Find material defects in assertion weakening/deletion (multiline, comments, quoted strings, nesting, aliases, matcher chains), supported configured Jest thresholds (scope/key, negative thresholds and merge base), deleted/renamed tests, compatibility and no regression on valid tests. Do not demand out-of-scope broad framework support; reject silent false accepts or unreasonable false positives, semantic certainty, fail-open errors, or weak evidence. No security remediation, release, merge or approval claims. Output raw JSON (no fences), exact fields commit, codeHash, testsHash, verdict (APPROVE or CHANGES), findings (array of objects severity BLOCKER/MAJOR/MINOR, location, observation, reproduction, repair). Cite exact code evidence, max 8 findings. APPROVE only if no material issue. Role: '+read('org/agents/rex-reviewer.md')+'\nCode:\n'+code+'\nTests:\n'+tests;
 const req={model,messages:[{role:'user',content:prompt}],max_tokens:12000,temperature:0.15,stream:true,stream_options:{include_usage:true}};
 report.promptHash=sha(JSON.stringify(req));report.modelCalls=1;
 const res=await fetch(endpoint+'/chat/completions',{method:'POST',redirect:'error',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json',Accept:'text/event-stream'},body:JSON.stringify(req),signal:AbortSignal.timeout(300000)});
 report.httpStatus=res.status;if(!res.ok){const message=await res.text();if(Buffer.byteLength(message)<20000)save('provider-error.txt',message);throw Error('http-'+res.status);}
 const reader=res.body.getReader(),decoder=new TextDecoder();
 let raw='',buffer='',content='',finish=null,actualModel=null,done=false,usage=null,chunkCount=0;
 function consume(line){
   if(!line.startsWith('data:'))return;
   const payload=line.slice(5).trim();
   if(payload==='[DONE]'){done=true;return;}
   const v=JSON.parse(payload);chunkCount++;
   if(v.model){if(actualModel&&actualModel!==v.model)throw Error('stream model identity changed');actualModel=v.model;}
   if(v.usage)usage=v.usage;
   const choice=v.choices?.[0];
   if(choice?.delta?.tool_calls?.length)throw Error('unexpected tools');
   if(typeof choice?.delta?.content==='string')content+=choice.delta.content;
   if(choice?.finish_reason)finish=choice.finish_reason;
 }
 try{
  while(true){
   const part=await reader.read();if(part.done)break;
   const decoded=decoder.decode(part.value,{stream:true});raw+=decoded;buffer+=decoded;
   if(Buffer.byteLength(raw)>1000000)throw Error('stream exceeds evidence bound');
   let cut;while((cut=buffer.indexOf('\n'))>=0){consume(buffer.slice(0,cut).trimEnd());buffer=buffer.slice(cut+1);}
  }
  const tail=decoder.decode();raw+=tail;buffer+=tail;if(buffer.trim())consume(buffer.trimEnd());
 }finally{save('provider-stream.txt',raw);report.responseHash=sha(raw);report.reportedModel=actualModel;report.finishReason=finish;report.usage=usage;report.chunkCount=chunkCount;report.streamDone=done;}
 if(!done||finish!=='stop'||actualModel!==model||!content.trim())throw Error('incomplete or wrong model stream');
 let json=content.trim();const fence=/^\x60\x60\x60(?:json)?\s*\n([\s\S]+)\n\x60\x60\x60$/.exec(json);if(fence){json=fence[1];report.formatNormalization='single fenced JSON object, raw receipt retained';}const v=JSON.parse(json);
 if(Object.keys(v).sort().join(',')!=='codeHash,commit,findings,testsHash,verdict'||v.commit!==exactCommit||v.codeHash!==codeHash||v.testsHash!==testsHash||!['APPROVE','CHANGES'].includes(v.verdict)||!Array.isArray(v.findings)||v.findings.length>8)throw Error('invalid exact review verdict');
 for(const f of v.findings)if(!['BLOCKER','MAJOR','MINOR'].includes(f.severity)||!['location','observation','reproduction','repair'].every(k=>typeof f[k]==='string'&&f[k].trim()&&f[k].length<1800))throw Error('invalid finding');
 if(v.verdict==='APPROVE'&&v.findings.some(x=>x.severity!=='MINOR')||v.verdict==='CHANGES'&&!v.findings.length)throw Error('contradictory verdict');
 save('review.json',json);report.status='independent-review-completed';report.verdict=v.verdict;report.findings=v.findings;report.reviewHash=sha(content);
}catch(e){report.status='blocked';report.failure=String(e.message).slice(0,160);}
save('report.json',report);console.log(JSON.stringify(report));if(report.status!=='independent-review-completed'||report.verdict!=='APPROVE')process.exitCode=1;
