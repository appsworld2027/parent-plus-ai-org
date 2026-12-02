import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {executeBoundedTool} from '../scripts/course-pilot/bounded-tool.mjs';
import {createNativeKiloTransport,createNativeProviderTransport,validateNativeProviderRoute,KILO_DIRECT_MODELS,GROQ_DIRECT_MODELS,runDirectSession} from '../scripts/course-pilot/native-adapter.mjs';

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
 const calls=[],events=[];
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
  onEvent:event=>events.push(event),
  allowWrite:true,maxRounds:4,completionLimit:500,tokenBudget:1000
 });
 assert.deepEqual(calls,['Read','Replace']);
 assert.equal(result.final,'PILOT_TOOL_OK');
 assert.equal(result.readCount,1);
 assert.equal(result.writeCount,1);
 assert.equal(result.totalTokens,55);
 assert.ok(events.some(event=>event.type==='tool_completed'&&event.tool==='Read'&&event.path==='probe.txt'&&event.ok));
 assert.ok(events.some(event=>event.type==='tool_completed'&&event.tool==='Replace'&&event.path==='probe.txt'&&event.ok));
 assert.ok(events.some(event=>event.type==='session_completed'&&event.totalTokens===55));
 assert.doesNotMatch(JSON.stringify(events),/PILOT_TOOL_OK|before|after/);
});

test('runDirectSession emits sanitized usage evidence before rejecting an observed token-budget overrun',async()=>{
 const events=[];
 await assert.rejects(()=>runDirectSession({
  model,prompt:'PRIVATE_PROMPT_MUST_NOT_BE_LOGGED',policy:{root:'/task',read:['probe.txt'],write:[]},
  execute:async()=>({ok:true,result:{path:'probe.txt',content:'PRIVATE_FILE_CONTENT',sha256:sha('PRIVATE_FILE_CONTENT')}}),
  transport:async()=>({body:{model,choices:[{message:{content:'PRIVATE_MODEL_OUTPUT'},finish_reason:'stop'}],usage:{prompt_tokens:2600,completion_tokens:20,total_tokens:2620}}}),
  onEvent:event=>events.push(event),maxRounds:2,completionLimit:200,tokenBudget:2500
 }),error=>{assert.equal(error.code,'OBSERVED_TOKEN_BUDGET_EXCEEDED');assert.equal(error.details.requestTokens,2620);assert.equal(error.details.sessionTokens,2620);assert.equal(error.details.tokenBudget,2500);return true;});
 const completed=events.find(event=>event.type==='model_request_completed');
 assert.equal(completed.promptTokens,2600);assert.equal(completed.completionTokens,20);assert.equal(completed.sessionTokens,2620);
 assert.ok(events.some(event=>event.type==='token_budget_exceeded'&&event.sessionTokens===2620));
 assert.doesNotMatch(JSON.stringify(events),/PRIVATE_PROMPT_MUST_NOT_BE_LOGGED|PRIVATE_FILE_CONTENT|PRIVATE_MODEL_OUTPUT/);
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


test('tool-call failures expose safe structured diagnostics without argument or file contents',async()=>{
 const modelId=model;
 const makeCall=(name,args,id='call-1')=>({type:'function',id,function:{name,arguments:args}});
 const run=async(call,execute=async()=>({ok:true,result:{path:'safe.txt',content:'PRIVATE_FILE_CONTENT',sha256:sha('PRIVATE_FILE_CONTENT')}}))=>{
  const events=[];
  const error=await runDirectSession({
   model:modelId,prompt:'Synthetic diagnostic only',
   policy:{root:'/task',read:['safe.txt'],write:[]},execute,
   transport:async()=>({body:{model:modelId,choices:[{finish_reason:'tool_calls',message:{tool_calls:[call]}}],usage:{total_tokens:50}}}),
   onEvent:event=>events.push(event),maxRounds:2,completionLimit:200,tokenBudget:400
  }).then(()=>null).catch(value=>value);
  return{error,events};
 };
 const denied=await run(makeCall('Shell',JSON.stringify({command:'PRIVATE_ARGUMENT_SENTINEL'})));
 assert.equal(denied.error.code,'TOOL_CALL_UNAPPROVED');
 assert.equal(denied.error.details.toolName,'unrecognized');
 assert.equal(denied.error.details.toolAllowed,false);
 const invalid=await run(makeCall('Read','PRIVATE_INVALID_JSON_SENTINEL {'));
 assert.equal(invalid.error.code,'TOOL_ARGUMENTS_INVALID_JSON');
 assert.equal(invalid.error.details.argumentsType,'string');
 const pathDenied=await run(makeCall('Read',JSON.stringify({path:'../private.txt'})));
 assert.equal(pathDenied.error.code,'TOOL_ARGUMENTS_REJECTED');
 assert.equal(pathDenied.error.details.pathAllowed,false);
 const executorFailed=await run(makeCall('Read',JSON.stringify({path:'safe.txt'})),async()=>{throw Error('PRIVATE_EXECUTOR_ERROR_SENTINEL');});
 assert.equal(executorFailed.error.code,'BOUNDED_TOOL_EXECUTION_FAILED');
 assert.equal(executorFailed.error.details.causeType,'Error');
 for(const item of [denied,invalid,pathDenied,executorFailed]){
  const journal=JSON.stringify(item.events);
  assert.doesNotMatch(journal,/PRIVATE_ARGUMENT_SENTINEL|PRIVATE_INVALID_JSON_SENTINEL|PRIVATE_EXECUTOR_ERROR_SENTINEL|PRIVATE_FILE_CONTENT/);
 }
 assert.equal(pathDenied.events.find(x=>x.type==='tool_call_rejected')?.pathAllowed,false);
});

test('invalid tool rounds report only bounded shape metadata, never model content',async()=>{
 const makeRun=async(message)=>{
  const events=[];
  const error=await runDirectSession({
   model,prompt:'Synthetic tool-round diagnostic',policy:{root:'/task',read:['safe.txt'],write:[]},execute:async()=>({ok:true}),
   transport:async()=>({body:{model,choices:[{finish_reason:'tool_calls',message}],usage:{total_tokens:20}}}),
   onEvent:event=>events.push(event),maxRounds:6,completionLimit:500,tokenBudget:1000
  }).then(()=>null).catch(value=>value);
  return{error,events};
 };
 const missing=await makeRun({content:'PRIVATE_MODEL_CONTENT_SENTINEL'});
 assert.equal(missing.error.code,'TOOL_ROUND_INVALID');
 assert.equal(missing.error.details.toolCallsArray,false);
 assert.equal(missing.error.details.toolCallsFieldType,'undefined');
 assert.equal(missing.error.details.toolCallCount,0);
 assert.equal(missing.error.details.toolCallCountValid,false);
 assert.equal(missing.error.details.roundLimitReached,false);
 assert.equal(missing.error.details.contentPresent,true);
 assert.ok(missing.error.details.contentBytes>0);
 const tooMany=await makeRun({tool_calls:Array.from({length:5},(_,i)=>({id:'id-'+i,type:'function',function:{name:'Read',arguments:JSON.stringify({path:'safe.txt'})}}))});
 assert.equal(tooMany.error.code,'TOOL_ROUND_INVALID');
 assert.equal(tooMany.error.details.toolCallsArray,true);
 assert.equal(tooMany.error.details.toolCallCount,5);
 assert.equal(tooMany.error.details.toolCallCountValid,false);
 for(const item of [missing,tooMany])assert.doesNotMatch(JSON.stringify(item.events),/PRIVATE_MODEL_CONTENT_SENTINEL/);
});

test('sessions disable parallel tool calls and use exact controller-preloaded receipts for Replace',async()=>{
 const replies=[
  {model,choices:[{finish_reason:'tool_calls',message:{tool_calls:[{id:'read-context',type:'function',function:{name:'Read',arguments:JSON.stringify({path:'context.md'})}}]}}],usage:{total_tokens:20}},
  {model,choices:[{finish_reason:'tool_calls',message:{tool_calls:[{id:'replace-doc',type:'function',function:{name:'Replace',arguments:JSON.stringify({path:'doc.md',sha256:sha('before'),old:'before',replacement:'after'})}}]}}],usage:{total_tokens:30}},
  {model,choices:[{finish_reason:'stop',message:{content:'DOCS_UPDATED'}}],usage:{total_tokens:15}}
 ];
 let index=0;const calls=[];
 const result=await runDirectSession({
  model,prompt:'Read context and update doc using the controller supplied exact SHA.',
  policy:{root:'/task',read:['context.md'],write:['doc.md']},
  initialReadHashes:{'doc.md':sha('before')},
  execute:async(_policy,request)=>{
   calls.push(request.tool);
   if(request.tool==='Read')return{ok:true,result:{path:'context.md',content:'current context',sha256:sha('current context')}};
   if(request.tool==='Replace')return{ok:true,result:{path:'doc.md',beforeSha256:sha('before'),afterSha256:sha('after')}};
   return{ok:false,error:'unexpected'};
  },
  transport:async request=>{
   assert.equal(request.parallel_tool_calls,false);
   if(index===0)assert.deepEqual(request.tools.map(tool=>tool.function.name),['Read','Replace']);
   return{body:replies[index++]};
  },
  allowWrite:true,maxRounds:4,completionLimit:300,tokenBudget:1000
 });
 assert.equal(result.final,'DOCS_UPDATED');
 assert.equal(result.readCount,1);
 assert.equal(result.preloadedReadCount,1);
 assert.equal(result.writeCount,1);
 assert.deepEqual(calls,['Read','Replace']);
});

test('controller-preloaded receipts cannot authorize paths outside the write allowlist',async()=>{
 await assert.rejects(()=>runDirectSession({
  model,prompt:'Invalid preloaded receipt',
  policy:{root:'/task',read:['context.md'],write:['doc.md']},
  initialReadHashes:{'other.md':sha('before')},
  execute:async()=>({ok:true}),transport:async()=>({body:{model,choices:[{finish_reason:'stop',message:{content:'no'}}],usage:{total_tokens:1}}})
 }),/Invalid controller-preloaded read receipts/);
});

test('single-call stages reject parallel batches above their explicit limit',async()=>{
 const events=[];
 const error=await runDirectSession({
  model,prompt:'One tool call per round',policy:{root:'/task',read:['context.md'],write:[]},
  execute:async()=>({ok:true,result:{path:'context.md',content:'ctx',sha256:sha('ctx')}}),
  transport:async()=>({body:{model,choices:[{finish_reason:'tool_calls',message:{tool_calls:[
   {id:'one',type:'function',function:{name:'Read',arguments:JSON.stringify({path:'context.md'})}},
   {id:'two',type:'function',function:{name:'Read',arguments:JSON.stringify({path:'context.md'})}}
  ]}}],usage:{total_tokens:20}}}),
  onEvent:event=>events.push(event),maxRounds:4,completionLimit:300,tokenBudget:1000,maxToolCallsPerRound:1
 }).then(()=>null).catch(value=>value);
 assert.equal(error.code,'TOOL_ROUND_INVALID');
 assert.equal(error.details.toolCallCount,2);
 assert.equal(error.details.maxToolCallsPerRound,1);
 assert.equal(error.details.toolCallCountValid,false);
 assert.equal(events.some(event=>event.type==='tool_call_received'),false);
});

test('native adapter system prompt states exact tool-call and round-budget limits',async()=>{
 const seenPrompts=[];
 const runWith=async(maxToolCallsPerRound,maxRounds)=>{
  await runDirectSession({
   model,prompt:'Check system prompt limits.',policy:{root:'/task',read:['safe.txt'],write:[]},
   execute:async()=>({ok:true,result:{path:'safe.txt',content:'ok',sha256:sha('ok')}}),
   transport:async body=>{
    seenPrompts.push({maxToolCallsPerRound,maxRounds,sys:body.messages[0].content});
    return{body:{model,choices:[{finish_reason:'stop',message:{content:'DONE'}}],usage:{total_tokens:10}}};
   },
   requireRead:false,maxRounds,completionLimit:200,tokenBudget:1000,maxToolCallsPerRound
  });
 };
 await runWith(1,8);
 await runWith(4,6);
 assert.match(seenPrompts[0].sys,/at most ONE tool call per response/);
 assert.match(seenPrompts[0].sys,/at most 8 rounds total; reserve the final round/);
 assert.match(seenPrompts[1].sys,/at most 4 tool calls per response/);
 assert.match(seenPrompts[1].sys,/at most 6 rounds total; reserve the final round/);
});

test('preloaded read receipts authorize Replace without exposing a Read tool schema',async()=>{
 const replies=[
  {model,choices:[{finish_reason:'tool_calls',message:{tool_calls:[{id:'rep-1',type:'function',function:{name:'Replace',arguments:JSON.stringify({path:'doc.md',sha256:sha('before'),old:'before',replacement:'after'})}}]}}],usage:{total_tokens:30}},
  {model,choices:[{finish_reason:'stop',message:{content:'MAYA_DOC_COMPLETE: acceptance'}}],usage:{total_tokens:15}}
 ];
 let index=0;
 const result=await runDirectSession({
  model,prompt:'Replace doc using preloaded SHA.',
  policy:{root:'/task',read:['doc.md'],write:['doc.md']},
  initialReadHashes:{'doc.md':sha('before')},
  execute:async(_policy,req)=>{
   assert.equal(req.tool,'Replace');
   return{ok:true,result:{path:'doc.md',beforeSha256:sha('before'),afterSha256:sha('after')}};
  },
  transport:async body=>{
   assert.deepEqual(body.tools.map(t=>t.function.name),['Replace']);
   assert.equal(body.tools.some(t=>t.function.name==='Read'),false);
   return{body:replies[index++]};
  },
  allowWrite:true,maxRounds:2,completionLimit:2400,tokenBudget:8000,maxToolCallsPerRound:1
 });
 assert.equal(result.readCount,0);
 assert.equal(result.preloadedReadCount,1);
 assert.equal(result.writeCount,1);
 assert.equal(result.final,'MAYA_DOC_COMPLETE: acceptance');
});

test('Kilo direct sessions bound reasoning tokens below completion limit so tool calls are not truncated',async()=>{
 const seen=[];
 await runDirectSession({
  model,prompt:'Check bounded reasoning parameter.',
  policy:{root:'/task',read:['doc.md'],write:[]},
  execute:async()=>({ok:true,result:{path:'doc.md',content:'ok',sha256:sha('ok')}}),
  transport:async body=>{
   seen.push(body.reasoning);
   return{body:{model,choices:[{finish_reason:'stop',message:{content:'DONE'}}],usage:{total_tokens:10}}};
  },
  requireRead:false,maxRounds:2,completionLimit:4500,tokenBudget:16000,maxToolCallsPerRound:1
 });
 assert.deepEqual(seen,[{max_tokens:1000}]);
});
test('controller-preloaded receipt authorizes exact Replace without exposing or granting Read',async()=>{
 const root=mkdtempSync(join(tmpdir(),'kilo-preloaded-replace-'));
 try{
  writeFileSync(join(root,'doc.md'),'before');
  const replies=[
   {model,choices:[{finish_reason:'tool_calls',message:{tool_calls:[{id:'replace-preloaded',type:'function',function:{name:'Replace',arguments:JSON.stringify({path:'doc.md',sha256:sha('before'),old:'before',replacement:'after'})}}]}}],usage:{total_tokens:30}},
   {model,choices:[{finish_reason:'stop',message:{content:'PRELOADED_REPLACE_OK'}}],usage:{total_tokens:15}}
  ];
  let index=0;
  const calls=[];
  const result=await runDirectSession({
   model,prompt:'Use the controller-preloaded exact SHA to replace the unique old text once. Do not Read.',
   policy:{root,read:[],write:['doc.md']},
   initialReadHashes:{'doc.md':sha('before')},
   execute:async(policy,request)=>{
    calls.push(request.tool);
    return{ok:true,result:executeBoundedTool(policy,request)};
   },
   transport:async body=>{
    assert.deepEqual(body.tools.map(tool=>tool.function.name),['Replace']);
    return{body:replies[index++]};
   },
   allowWrite:true,maxRounds:2,completionLimit:2400,tokenBudget:18000,maxToolCallsPerRound:1
  });
  assert.deepEqual(calls,['Replace']);
  assert.equal(result.final,'PRELOADED_REPLACE_OK');
  assert.equal(result.readCount,0);
  assert.equal(result.preloadedReadCount,1);
  assert.equal(result.writeCount,1);
  assert.equal(readFileSync(join(root,'doc.md'),'utf8'),'after');
  assert.throws(()=>executeBoundedTool({root,read:[],write:['doc.md'],preloadedRead:['doc.md']},{tool:'Read',path:'doc.md'}),/Path denied by exact task allowlist/);
 }finally{rmSync(root,{recursive:true,force:true});}
});

test('Kilo native failures expose only sanitized phase, status and bounded retry metadata',async()=>{
 const privateText='PRIVATE_PROVIDER_BODY_OR_CAUSE';
 const cases=[
  ['catalogue_http','PROVIDER_RATE_LIMITED',429,1,()=>new Response(privateText,{status:429,headers:{'retry-after':'17'}})],
  ['inference_http','PROVIDER_RATE_LIMITED',429,2,()=>new Response(privateText,{status:429,headers:{'retry-after':'17'}})],
  ['inference_http','KILO_HTTP_ERROR',503,2,()=>new Response(privateText,{status:503})],
  ['catalogue_fetch','KILO_TRANSPORT_FAILED',undefined,1,()=>{throw Error(privateText)}],
  ['inference_fetch','KILO_TRANSPORT_FAILED',undefined,2,()=>{throw Error(privateText)}],
  ['inference_read','KILO_TRANSPORT_FAILED',200,2,()=>({ok:true,status:200,text:async()=>{throw Error(privateText)}})],
  ['catalogue_json','KILO_RESPONSE_INVALID',200,1,()=>new Response(privateText)],
  ['inference_json','KILO_RESPONSE_INVALID',200,2,()=>new Response(privateText)],
  ['inference_identity','KILO_RESPONSE_INVALID',200,2,()=>response({model:privateText})],
  ['inference_choices','KILO_RESPONSE_INVALID',200,2,()=>response({model,choices:[]})],
  ['inference_usage','KILO_RESPONSE_INVALID',200,2,()=>response({model,choices:[{}]})]
 ];
 for(const [reason,code,status,expectedCalls,fail] of cases){
  let calls=0;
  const transport=createNativeKiloTransport({qualifiedModels:[model],fetchImpl:async()=>{
   calls++;return calls===expectedCalls?fail():response(catalog());
  }});
  await assert.rejects(()=>transport(body),error=>{
   assert.equal(error.code,code);assert.equal(error.details.reason,reason);
   assert.equal(error.details.provider,'kilo');assert.equal(error.details.model,model);
   assert.equal(error.details.httpStatus,status);assert.equal(error.status,status);
   assert.equal(error.details.retryAfterSeconds,status===429?17:undefined);
   assert.doesNotMatch(error.message+JSON.stringify(error.details),new RegExp(privateText));
   return true;
  });
  assert.equal(calls,expectedCalls);
 }
});

const genericRoute=(overrides={})=>({
 provider:'future-provider',
 modelId:'vendor/reasoner-v9',
 id:'future-provider/vendor/reasoner-v9',
 baseUrl:'https://api.future-provider.example/v1',
 apiFormat:'openai_chat',
 apiKeyRequired:true,
 billingGuard:'provider-enforced-no-charge',
 paidFallback:false,
 zeroChargeVerified:true,
 termsVerified:true,
 billingEvidence:'https://future-provider.example/pricing',
 termsEvidence:'https://future-provider.example/terms',
 modelFamily:'reasoner-v9',
 verifiedAt:'2026-12-02T00:00:00.000Z',
 expiresAt:'2026-12-12T00:00:00.000Z',
 ...overrides
});
const genericBody={model:'vendor/reasoner-v9',messages:[{role:'user',content:'synthetic'}],tools:[],tool_choice:'auto',max_completion_tokens:256,temperature:0};

test('provider-neutral transport accepts arbitrary qualified provider and model IDs without a provider/model allowlist',()=>{
 const route=genericRoute();
 assert.equal(validateNativeProviderRoute(route,Date.parse('2026-12-03T00:00:00.000Z')).id,route.id);
 const other=genericRoute({provider:'new-provider',modelId:'new-vendor/new-free-model',id:'new-provider/new-vendor/new-free-model',modelFamily:'new-family'});
 assert.equal(validateNativeProviderRoute(other,Date.parse('2026-12-03T00:00:00.000Z')).provider,'new-provider');
});

test('provider-neutral transport sends only the selected route credential and preserves exact model identity',async()=>{
 const calls=[];
 const transport=createNativeProviderTransport({route:genericRoute(),apiKey:'secret-provider-key',now:()=>Date.parse('2026-12-03T00:00:00.000Z'),fetchImpl:async(url,options)=>{
  calls.push({url,options});
  return response({model:'vendor/reasoner-v9',choices:[{message:{content:'ok'},finish_reason:'stop'}],usage:{prompt_tokens:10,completion_tokens:5,total_tokens:15}});
 }});
 const result=await transport(genericBody);
 assert.equal(calls.length,1);
 assert.equal(calls[0].url,'https://api.future-provider.example/v1/chat/completions');
 assert.equal(calls[0].options.headers.authorization,'Bearer secret-provider-key');
 const sent=JSON.parse(calls[0].options.body);
 assert.equal(sent.model,'vendor/reasoner-v9');
 assert.equal(sent.max_tokens,256);
 assert.equal(sent.max_completion_tokens,undefined);
 assert.equal(result.body.model,'vendor/reasoner-v9');
 assert.equal(result.rate.provider,'future-provider');
 assert.equal(result.rate.model,'vendor/reasoner-v9');
});

test('provider-neutral transport supports explicit alternate auth header and no-auth routes',async()=>{
 const route=genericRoute({authHeader:'x-api-key',authScheme:'',apiKeyRequired:true});
 let headers;
 await createNativeProviderTransport({route,apiKey:'header-key',now:()=>Date.parse('2026-12-03T00:00:00.000Z'),fetchImpl:async(_url,options)=>{
  headers=options.headers;
  return response({model:route.modelId,choices:[{message:{content:'ok'},finish_reason:'stop'}],usage:{total_tokens:2}});
 }})(genericBody);
 assert.equal(headers['x-api-key'],'header-key');
 const noAuth=genericRoute({provider:'kilo',modelId:'vendor/free-model:free',id:'kilo/vendor/free-model:free',apiKeyRequired:false,baseUrl:'https://ai-gateway.kilo.ai/api/v1',modelFamily:'vendor-free'});
 let noAuthHeaders;
 await createNativeProviderTransport({route:noAuth,now:()=>Date.parse('2026-12-03T00:00:00.000Z'),fetchImpl:async(_url,options)=>{
  noAuthHeaders=options.headers;
  return response({model:noAuth.modelId,choices:[{message:{content:'ok'},finish_reason:'stop'}],usage:{total_tokens:2}});
 }})({...genericBody,model:noAuth.modelId});
 assert.equal(noAuthHeaders.authorization,undefined);
 assert.equal(noAuthHeaders['x-api-key'],undefined);
});

test('provider-neutral transport rejects missing credentials, paid routes, stale receipts and unsupported formats',()=>{
 const now=Date.parse('2026-12-03T00:00:00.000Z');
 assert.throws(()=>createNativeProviderTransport({route:genericRoute(),now:()=>now}),/credential is missing/);
 assert.throws(()=>createNativeProviderTransport({route:genericRoute({paidFallback:true}),apiKey:'key',now:()=>now}),/zero-charge/);
 assert.throws(()=>createNativeProviderTransport({route:genericRoute({expiresAt:'2026-12-02T00:00:00.000Z'}),apiKey:'key',now:()=>now}),/expired/);
 assert.throws(()=>createNativeProviderTransport({route:genericRoute({apiFormat:'anthropic_messages'}),apiKey:'key',now:()=>now}),/OpenAI Chat Completions only/);
 assert.throws(()=>createNativeProviderTransport({route:genericRoute({baseUrl:'http://api.future-provider.example/v1'}),apiKey:'key',now:()=>now}),/public HTTPS/);
 assert.throws(()=>createNativeProviderTransport({route:genericRoute({baseUrl:'https://localhost/v1'}),apiKey:'key',now:()=>now}),/public HTTPS/);
 assert.throws(()=>createNativeProviderTransport({route:genericRoute({zeroChargeVerified:false}),apiKey:'key',now:()=>now}),/zero-charge/);
 assert.throws(()=>createNativeProviderTransport({route:genericRoute({id:'other/model'}),apiKey:'key',now:()=>now}),/bind exact/);
});

test('provider-neutral transport stops on HTTP 429 without retry',async()=>{
 let calls=0;
 const transport=createNativeProviderTransport({route:genericRoute(),apiKey:'key',now:()=>Date.parse('2026-12-03T00:00:00.000Z'),fetchImpl:async()=>{calls++;return response({error:'rate limited'},429)}});
 await assert.rejects(()=>transport(genericBody),error=>error.status===429&&error.code==='PROVIDER_RATE_LIMITED');
 assert.equal(calls,1);
});

test('runDirectSession accepts a newly discovered model ID when its injected provider adapter is qualified',async()=>{
 const modelId='vendor/reasoner-v9',events=[];
 const result=await runDirectSession({
  model:modelId,prompt:'Read probe.txt and finish with DYNAMIC_MODEL_OK.',policy:{root:'/task',read:['probe.txt'],write:[]},
  execute:async()=>({ok:true,result:{path:'probe.txt',content:'synthetic',sha256:sha('synthetic')}}),
  transport:createNativeProviderTransport({route:genericRoute(),apiKey:'synthetic-test-key',now:()=>Date.parse('2026-12-03T00:00:00.000Z'),fetchImpl:async()=>response({model:modelId,choices:[{message:{content:'DYNAMIC_MODEL_OK'},finish_reason:'stop'}],usage:{total_tokens:3}})}),
  onEvent:event=>events.push(event),maxRounds:2,completionLimit:200,tokenBudget:300,requireRead:false
 });
 assert.equal(result.final,'DYNAMIC_MODEL_OK');
 assert.ok(events.some(event=>event.type==='model_request_completed'&&event.model===modelId));
});


test('generic adapter cannot initiate a live request without a trusted registry',()=>{assert.throws(()=>createNativeProviderTransport({route:genericRoute(),apiKey:'key',now:()=>Date.parse('2026-12-03T00:00:00.000Z')}),/synthetic test transport/);});

test('arbitrary injected transport cannot authorize an unknown model',async()=>{let calls=0;await assert.rejects(runDirectSession({model:'vendor/unknown',prompt:'synthetic',policy:{root:'/task',read:['probe.txt'],write:[]},execute:()=>{},transport:async()=>{calls++},requireRead:false}),/Invalid trusted/);assert.equal(calls,0);});
