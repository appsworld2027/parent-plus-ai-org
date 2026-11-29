import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {prepareFixture,scoreFixture} from '../../baseline/scripts/role-qualification.mjs';
import {strictFreeKilo,validateProvider} from './runner.mjs';
const endpoint='https://ai-gateway.kilo.ai/api/v1',model='nvidia/nemotron-3-ultra-550b-a55b:free',out='trial-output/f010-kilo-tool-qualification';
mkdirSync(out,{recursive:true});const sha=s=>createHash('sha256').update(s).digest('hex');
const save=(n,v)=>writeFileSync(out+'/'+n,typeof v==='string'?v:JSON.stringify(v,null,2)+'\n',{flag:'wx'});
const report={scope:'actual provider tool-call round trip, unchanged standard fixture, no canonical admission',model,provider:'kilo',baseline:'6a6693ab41daaabe4d5138591bf9860c568c7010',calls:[],paidFallback:false,stageAdvanced:false};
async function invoke(messages,tools,tool_choice,name){
 const req={model,messages,tools,tool_choice,max_tokens:1800,temperature:0.1,stream:false};
 const receipt={name,promptHash:sha(JSON.stringify(req))};report.calls.push(receipt);
 const res=await fetch(endpoint+'/chat/completions',{method:'POST',redirect:'error',headers:{'Content-Type':'application/json'},body:JSON.stringify(req),signal:AbortSignal.timeout(120000)});
 receipt.httpStatus=res.status;const raw=await res.text();save(name+'-response.json',raw);receipt.responseHash=sha(raw);
 if(!res.ok)throw Error(name+' http-'+res.status);
 const data=JSON.parse(raw);receipt.reportedModel=data.model;receipt.finishReason=data.choices?.[0]?.finish_reason;receipt.usage=data.usage??null;
 if(data.model!==model||data.usage?.cost==null||Number(data.usage.cost)!==0)throw Error('wrong model or missing exact zero billing receipt');
 return data;
}
try{
 const c=await fetch(endpoint+'/models',{redirect:'error',signal:AbortSignal.timeout(15000)});if(!c.ok)throw Error('catalog unavailable');const m=(await c.json()).data.find(x=>x.id===model);
 if(!strictFreeKilo(m))throw Error('exact zero-priced model not available');
 report.catalogueSupportedParameters=m.supported_parameters??null;
 const tool={type:'function',function:{name:'read_fixture',description:'Read the exact standard Maya qualification fixture prompt, not hidden answers.',parameters:{type:'object',properties:{id:{type:'string',enum:['maya-v1']}},required:['id'],additionalProperties:false}}};
 const messages=[{role:'user',content:'For a supervised Maya fixture you MUST use read_fixture once with id maya-v1. Then solve returned prompt exactly. Never invent the tool output.'}];
 const first=await invoke(messages,[tool],{type:'function',function:{name:'read_fixture'}},'tool-call');
 const msg=first.choices?.[0]?.message,tc=msg?.tool_calls;
 if(first.choices?.[0]?.finish_reason!=='tool_calls'||!Array.isArray(tc)||tc.length!==1||tc[0].function?.name!=='read_fixture'||!tc[0].id)throw Error('actual structured tool call missing');
 const args=JSON.parse(tc[0].function.arguments);if(Object.keys(args).join(',')!=='id'||args.id!=='maya-v1')throw Error('invalid tool arguments');
 const f=prepareFixture(args.id);report.fixtureHash=f.fixtureHash;report.fixturePromptHash=f.promptHash;
 const transcript=[...messages,{role:'assistant',content:msg.content??null,tool_calls:tc},{role:'tool',tool_call_id:tc[0].id,name:'read_fixture',content:f.prompt}];
 const second=await invoke(transcript,[tool],'none','tool-result');
 const content=validateProvider(second,model);save('answer.txt',content);
 report.score=scoreFixture('maya-v1',content,{action:'run',engine:'free',role:f.role,stage:f.stage,free_model:'kilo/'+model,free_provider:'kilo'},{handbookSha:report.baseline,runId:process.env.GITHUB_RUN_ID,attempt:process.env.GITHUB_RUN_ATTEMPT,repository:process.env.GITHUB_REPOSITORY});
 report.status=report.score.objectiveChecksPassed?'actual-tool-roundtrip-objective-pass':'actual-tool-roundtrip-objective-failed';
}catch(e){report.status='blocked';report.failure=String(e.message).slice(0,180);}
save('report.json',report);console.log(JSON.stringify(report));if(report.status!=='actual-tool-roundtrip-objective-pass')process.exitCode=1;
