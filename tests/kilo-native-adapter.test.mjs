import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createNativeKiloTransport,KILO_DIRECT_MODELS,GROQ_DIRECT_MODELS,runDirectSession} from '../scripts/course-pilot/native-adapter.mjs';

const model='nvidia/nemotron-3.5-super-vl:free';
const sha=value=>createHash('sha256').update(value).digest('hex');
const response=(body,status=200)=>new Response(JSON.stringify(body),{status});
const catalog=(prompt='0',completion='0',supported=['tools','tool_choice'])=>({data:[{id:model,pricing:{prompt,completion},supported_parameters:supported}]});
const body={model,messages:[],tools:[],tool_choice:'required',max_completion_tokens:320,temperature:0};

test('Kilo checks live catalogue before every inference and sends no authorization header',async()=>{
 const calls=[];
 const transport=createNativeKiloTransport({qualifiedModels:[model],fetchImpl:async(url,options)=>{
  calls.push({url,options});
  if(url.endsWith('/models'))return response(catalog());
  return response({model,choices:[{message:{role:'assistant',content:'ok'},finish_reason:'stop'}],usage:{prompt_tokens:12,completion_tokens:8,total_tokens:20}});
 },now:()=> '2026-12-01T00:00:00.000Z'});
 const result=await transport(body);
 assert.equal(calls.length,2);
 assert.equal(calls[0].url,'https://ai-gateway.kilo.ai/api/v1/models');
 assert.equal(calls[0].options.headers.Authorization,undefined);
 assert.equal(calls[1].options.headers.Authorization,undefined);
 assert.equal(calls[1].url,'https://ai-gateway.kilo.ai/api/v1/chat/completions');
 const sent=JSON.parse(calls[1].options.body);
 assert.equal(sent.max_tokens,320);
 assert.equal(sent.max_completion_tokens,undefined);
 assert.equal(result.body.model,model);
 assert.equal(result.rate.provider,'kilo');
 assert.equal(result.rate.pricing.prompt,'0');
 assert.equal(result.rate.pricing.completion,'0');
 assert.equal(result.rate.catalogCheckedAt,'2026-12-01T00:00:00.000Z');
});

test('Kilo requires its own native tool-call qualification even when catalogue lists tool support',async()=>{
 let calls=0;
 const unqualified=createNativeKiloTransport({fetchImpl:async url=>{calls++;return url.endsWith('/models')?response(catalog()):response({model,choices:[{message:{content:'must not run'},finish_reason:'stop'}],usage:{total_tokens:2}})}});
 await assert.rejects(()=>unqualified(body),/prior native tool qualification/);
 assert.equal(calls,1);
});

test('Kilo refuses missing, paid or tool-ineligible catalogue entries before inference',async()=>{
 for(const entry of [{data:[]},catalog('0.000001','0'),catalog('0','0',['tools'])]){
  let calls=0;
  const transport=createNativeKiloTransport({qualifiedModels:[model],fetchImpl:async()=>{calls++;return response(entry)}});
  await assert.rejects(()=>transport(body));
  assert.equal(calls,1);
 }
});

test('Kilo stops on HTTP 429 without retry or model fallback',async()=>{
 let calls=0;
 const transport=createNativeKiloTransport({qualifiedModels:[model],fetchImpl:async url=>{
  calls++;
  if(url.endsWith('/models'))return response(catalog());
  return response({error:'rate limited'},429);
 }});
 await assert.rejects(()=>transport(body),/HTTP 429/);
 assert.equal(calls,2);
});

test('Kilo model executes real bounded Read and Replace tool loop in the native adapter',async()=>{
 assert.ok(KILO_DIRECT_MODELS.includes(model));
 const replies=[
  {model,choices:[{message:{tool_calls:[{id:'read-1',type:'function',function:{name:'Read',arguments:JSON.stringify({path:'probe.txt'})}}]},finish_reason:'tool_calls'}],usage:{total_tokens:20}},
  {model,choices:[{message:{tool_calls:[{id:'replace-1',type:'function',function:{name:'Replace',arguments:JSON.stringify({path:'probe.txt',sha256:sha('before'),old:'before',replacement:'after'})}}]},finish_reason:'tool_calls'}],usage:{total_tokens:25}},
  {model,choices:[{message:{content:'PILOT_TOOL_OK'},finish_reason:'stop'}],usage:{total_tokens:10}}
 ];
 let index=0;
 const calls=[];
 const result=await runDirectSession({
  model,prompt:'Read probe.txt. Replace before with after using the exact prior read hash. Finish with PILOT_TOOL_OK.',
  policy:{root:'/task',read:['probe.txt'],write:['probe.txt']},
  execute:async(policy,request)=>{
   calls.push(request.tool);
   if(request.tool==='Read')return {ok:true,result:{path:'probe.txt',content:'before',sha256:sha('before')}};
   if(request.tool==='Replace')return {ok:true,result:{path:'probe.txt',beforeSha256:sha('before'),afterSha256:sha('after')}};
   return {ok:false,error:'unexpected tool'};
  },
  transport:async request=>{
   assert.equal(request.model,model);
   assert.equal(request.temperature,0);
   return {body:replies[index++],rate:{provider:'kilo',pricing:{prompt:'0',completion:'0'}}};
  },
  allowWrite:true,maxRounds:4,completionLimit:500,tokenBudget:1000
 });
 assert.deepEqual(calls,['Read','Replace']);
 assert.equal(result.final,'PILOT_TOOL_OK');
 assert.equal(result.readCount,1);
 assert.equal(result.writeCount,1);
 assert.equal(result.totalTokens,55);
});

test('Kilo rejects model aliases and Groq transport model allowlist remains separate',async()=>{
 const transport=createNativeKiloTransport({fetchImpl:async()=>response(catalog())});
 await assert.rejects(()=>transport({...body,model:'kilo-auto/free'}),/allowlist/);
});


test('Kilo permits omitted tool metadata only after exact model passed native tool qualification',async()=>{
 const noToolMetadata={data:[{id:model,pricing:{prompt:'0',completion:'0'}}]};
 const unqualified=createNativeKiloTransport({fetchImpl:async(url)=>url.endsWith('/models')?response(noToolMetadata):response({model,choices:[{message:{content:'ok'},finish_reason:'stop'}],usage:{total_tokens:2}})});
 await assert.rejects(()=>unqualified(body),/prior native tool qualification/);
 const qualified=createNativeKiloTransport({qualifiedModels:[model],fetchImpl:async(url)=>url.endsWith('/models')?response(noToolMetadata):response({model,choices:[{message:{content:'ok'},finish_reason:'stop'}],usage:{total_tokens:2}})});
 const result=await qualified(body);
 assert.equal(result.body.model,model);
});

test('Kilo and Groq model allowlists remain separate',()=>{
 assert.ok(KILO_DIRECT_MODELS.includes('baidu/ernie-5.5-flash-preview:free'));
 assert.ok(!GROQ_DIRECT_MODELS.includes(model));
});
