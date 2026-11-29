import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {validateProvider} from './runner.mjs';
const exactCommit='056facd2c24b7d38876795a3e4ffdc7a135296e1',model='qwen/qwen3.8-27b',endpoint='https://api.groq.com/openai/v1';
const out='trial-output/f010-canonical-qwen-rereview';
const sha=s=>createHash('sha256').update(s).digest('hex');
const read=p=>readFileSync('source/'+p,'utf8');
const save=(n,v)=>writeFileSync(out+'/'+n,typeof v==='string'?v:JSON.stringify(v,null,2)+'\n',{flag:'wx'});
mkdirSync(out,{recursive:true});
const report={scope:'supervised independent code-review qualification',exactCommit,qualityRun:46232907216,redRun:46232751962,model,authorModel:'nvidia/nemotron-3-ultra-550b-a55b:free',controllerAssisted:true,modelCalls:0,paidFallback:false,stageAdvanced:false,productionReady:false};
try {
 if(execFileSync('git',['-C','source','rev-parse','HEAD'],{encoding:'utf8'}).trim()!==exactCommit)throw Error('wrong checkout');
 const key=process.env.GROQ_API_KEY;if(!key)throw Error('approved Groq reviewer credential unavailable');
 const catalog=await fetch(endpoint+'/models',{redirect:'error',headers:{Authorization:'Bearer '+key},signal:AbortSignal.timeout(15000)});
 if(!catalog.ok||!(await catalog.json()).data.some(x=>x.id===model))throw Error('independent reviewer unavailable');
 const code=read('scripts/contract-lock.mjs'),tests=read('tests/contract-lock.test.mjs'),codeHash=sha(code),testsHash=sha(tests);
 report.codeHash=codeHash;report.testsHash=testsHash;
 const prompt='Independent Rex reviewer; exact commit '+exactCommit+' guard SHA '+codeHash+' tests SHA '+testsHash+'. Hosted 46232907216: 309/309 Node, 78/78 real Git probes, zero skipped; 21/21 frontier, 12/12 Python. Prior code review 46232349610 found regex false accept, verified red 46232449105 four failures; Kilo patch green 46232660474. Follow-up member access risk verified red 46232751962 four failures; controller fixed; latest green confirms both regex and keyword property division. Full package deletion and focused tests are now committed and tested on this exact SHA. Official Jest coverageThreshold documentation (jestjs.io/docs/configuration): negative number denotes maximum uncovered count, hence -5 allows max FIVE uncovered and -10 max TEN; -5 to -10 must be rejected; -10 to -5 must be accepted. Do not invert these. Review exact guard for NEW concrete in-scope defects. Bounded lexical support for direct Node assert and expect matchers and explicit package.json Jest thresholds; not full JS semantic parsing or all config frameworks. Report only actual evidence-bearing defects, not unsupported blanket claims. Max 2 findings, each exact reproducible before/after mutation. Use valid JSON with commit, codeHash, testsHash, verdict APPROVE or CHANGES, findings [{severity:BLOCKER/MAJOR/MINOR,location,observation,reproduction,repair}]. No release or lifecycle claim. APPROVE only if no material defect in this declared scope. Exact code:\n'+code;
 const req={model,messages:[{role:'user',content:prompt}],max_completion_tokens:2500,temperature:0.1,reasoning_effort:'none',reasoning_format:'hidden',response_format:{type:'json_object'},stream:false};
 report.promptHash=sha(JSON.stringify(req));report.modelCalls=1;
 const res=await fetch(endpoint+'/chat/completions',{method:'POST',redirect:'error',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify(req),signal:AbortSignal.timeout(120000)});
 report.httpStatus=res.status;if(!res.ok){const message=await res.text();if(Buffer.byteLength(message)<20000){save('provider-error.txt',message);try{const e=JSON.parse(message).error;report.providerError={type:e?.type,code:e?.code,message:String(e?.message??'').slice(0,500)};}catch{}}throw Error('http-'+res.status);}
 const raw=await res.text();if(Buffer.byteLength(raw)>400000)throw Error('oversized response');const data=JSON.parse(raw);save('provider.json',raw);
 report.responseHash=sha(raw);report.reportedModel=data.model;report.finishReason=data.choices?.[0]?.finish_reason;report.usage=data.usage??null;
 const content=validateProvider(data,model);let json=content.trim();const fence=/^\x60\x60\x60(?:json)?\s*\n([\s\S]+)\n\x60\x60\x60$/.exec(json);if(fence){json=fence[1];report.formatNormalization='single fenced JSON object, raw receipt retained';}const v=JSON.parse(json);
 if(Object.keys(v).sort().join(',')!=='codeHash,commit,findings,testsHash,verdict'||v.commit!==exactCommit||v.codeHash!==codeHash||v.testsHash!==testsHash||!['APPROVE','CHANGES'].includes(v.verdict)||!Array.isArray(v.findings)||v.findings.length>8)throw Error('invalid exact review verdict');
 for(const f of v.findings)if(!['BLOCKER','MAJOR','MINOR'].includes(f.severity)||!['location','observation','reproduction','repair'].every(k=>typeof f[k]==='string'&&f[k].trim()&&f[k].length<1800))throw Error('invalid finding');
 if(v.verdict==='APPROVE'&&v.findings.some(x=>x.severity!=='MINOR')||v.verdict==='CHANGES'&&!v.findings.length)throw Error('contradictory verdict');
 save('review.json',json);report.status='independent-review-completed';report.verdict=v.verdict;report.findings=v.findings;report.reviewHash=sha(content);
}catch(e){report.status='blocked';report.failure=String(e.message).slice(0,160);}
save('report.json',report);console.log(JSON.stringify(report));if(report.status!=='independent-review-completed'||report.verdict!=='APPROVE')process.exitCode=1;
