import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {validateProvider} from './runner.mjs';
const exactCommit='59b063fbddc5725a0bd9d8096a6845eb8684cecb',model='qwen/qwen3.8-27b',endpoint='https://api.groq.com/openai/v1';
const out='trial-output/f010-native-adapter-text-review';
const sha=s=>createHash('sha256').update(s).digest('hex');
const read=p=>readFileSync('source/'+p,'utf8');
const save=(n,v)=>writeFileSync(out+'/'+n,typeof v==='string'?v:JSON.stringify(v,null,2)+'\n',{flag:'wx'});
mkdirSync(out,{recursive:true});
const report={scope:'supervised independent code-review qualification',exactCommit,qualityRun:46234228748,redRun:46234159369,model,authorModel:'nvidia/nemotron-3-ultra-550b-a55b:free',controllerAssisted:true,modelCalls:0,paidFallback:false,stageAdvanced:false,productionReady:false};
try {
 if(execFileSync('git',['-C','source','rev-parse','HEAD'],{encoding:'utf8'}).trim()!==exactCommit)throw Error('wrong checkout');
 const key=process.env.GROQ_API_KEY;if(!key)throw Error('approved Groq reviewer credential unavailable');
 const catalog=await fetch(endpoint+'/models',{redirect:'error',headers:{Authorization:'Bearer '+key},signal:AbortSignal.timeout(15000)});
 if(!catalog.ok||!(await catalog.json()).data.some(x=>x.id===model))throw Error('independent reviewer unavailable');
 const code=read('scripts/discovery-native.mjs'),tests=read('tests/discovery-completion.test.mjs'),codeHash=sha(code),testsHash=sha(tests);
 report.codeHash=codeHash;report.testsHash=testsHash;
 const testDiff=execFileSync('git',['-C','source','diff','056facd2c24b7d38876795a3e4ffdc7a135296e1',exactCommit,'--','tests/discovery-completion.test.mjs'],{encoding:'utf8'});
 const prompt='Independent Rex review of exact draft adapter candidate '+exactCommit+' code SHA '+codeHash+' test SHA '+testsHash+'. Hosted red 46234159369 had exact new test red (309/310); green 46234228748 310/310, zero skipped, 21 frontier and 12 Python. Scope: explicit Kilo evaluation-only support in existing native four-document generator; default main()/ordinary Groq behavior and routing unchanged; exact free ID only, zero numeric provider cost on each response, no paid/fallback, bound cap, original structural and tool/completion gates preserved. Actual free upstream harness evidence 46233946453. No stage/merge/release. Identify at most 2 concise concrete reproducible scope violations or regressions; unsupported code outside scope is not broad approval. Return one compact valid JSON object, no markdown, with commit, codeHash, testsHash, verdict APPROVE or CHANGES, findings [{severity:BLOCKER/MAJOR/MINOR,location,observation,reproduction,repair}]. Do not assume passing suite proves correctness. Exact code:\n'+code+'\nExact new test diff:\n'+testDiff;
 const req={model,messages:[{role:'user',content:prompt}],max_completion_tokens:2500,temperature:0.1,reasoning_effort:'none',reasoning_format:'hidden',response_format:{type:'text'},stream:false};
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
