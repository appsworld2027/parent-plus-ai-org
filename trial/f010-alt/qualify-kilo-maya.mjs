import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {prepareFixture,scoreFixture} from '../../baseline/scripts/role-qualification.mjs';
import {validateProvider} from './runner.mjs';
const endpoint='https://ai-gateway.kilo.ai/api/v1',model='nvidia/nemotron-3-ultra-550b-a55b:free',out='trial-output/f010-standard-qualification';
mkdirSync(out,{recursive:true});
const save=(n,v)=>writeFileSync(out+'/'+n,typeof v==='string'?v:JSON.stringify(v,null,2)+'\n',{flag:'wx'});
const sha=s=>createHash('sha256').update(s).digest('hex');
const report={scope:'standard unchanged Maya synthetic fixture; qualification evidence only, no routing change',fixture:'maya-v1',model,provider:'kilo',baseline:'6a6693ab41daaabe4d5138591bf9860c568c7010',paidFallback:false,stageAdvanced:false};
try {
 const prepared=prepareFixture('maya-v1');report.fixtureHash=prepared.fixtureHash;report.promptHash=prepared.promptHash;
 const catalog=await fetch(endpoint+'/models',{redirect:'error',signal:AbortSignal.timeout(15000)});
 if(!catalog.ok)throw Error('model catalog unavailable');const modelRecord=(await catalog.json()).data.find(x=>x.id===model);
 if(!modelRecord||Number(modelRecord.pricing?.prompt)!==0||Number(modelRecord.pricing?.completion)!==0)throw Error('exact zero-priced model not available');
 const req={model,messages:[{role:'user',content:prepared.prompt}],max_tokens:2000,temperature:0.1,stream:false};
 const res=await fetch(endpoint+'/chat/completions',{method:'POST',redirect:'error',headers:{'Content-Type':'application/json'},body:JSON.stringify(req),signal:AbortSignal.timeout(120000)});
 report.httpStatus=res.status;if(!res.ok){const raw=await res.text();if(raw.length<20000)save('provider-error.txt',raw);throw Error('http-'+res.status);}
 const raw=await res.text();save('provider.json',raw);const data=JSON.parse(raw);report.responseHash=sha(raw);report.reportedModel=data.model;report.finishReason=data.choices?.[0]?.finish_reason;report.usage=data.usage??null;
 if(data.usage?.cost==null||Number(data.usage.cost)!==0)throw Error('missing/invalid zero-cost receipt');
 const content=validateProvider(data,model);save('response.txt',content);
 const score=scoreFixture('maya-v1',content,{action:'run',engine:'free',role:prepared.role,stage:prepared.stage,free_model:'kilo/'+model,free_provider:'kilo'},{handbookSha:report.baseline,runId:process.env.GITHUB_RUN_ID,attempt:process.env.GITHUB_RUN_ATTEMPT,repository:process.env.GITHUB_REPOSITORY});
 report.score=score;report.status=score.objectiveChecksPassed?'objective-checks-passed':'objective-checks-failed';
}catch(e){report.status='blocked';report.failure=String(e.message).slice(0,180);}
save('report.json',report);console.log(JSON.stringify(report));if(report.status!=='objective-checks-passed')process.exitCode=1;
