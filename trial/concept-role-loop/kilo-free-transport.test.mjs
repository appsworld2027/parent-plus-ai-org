import test from 'node:test';import assert from 'node:assert/strict';import {strictFreeKilo,validateKiloResponse,invokeFreeKilo} from './kilo-free-transport.mjs';
const model='nvidia/example:free',allowed=[model],response={model,choices:[{finish_reason:'stop',message:{content:'{"x":1}'}}],usage:{prompt_tokens:2,completion_tokens:3,total_tokens:5,cost:0,cost_details:{upstream_inference_cost:0}}};
test('catalogue requires exact allowed free model and every explicit zero price',()=>{
 assert.equal(strictFreeKilo({id:model,pricing:{prompt:'0',completion:0}},allowed),true);
 assert.equal(strictFreeKilo({id:model,pricing:{prompt:'0',completion:1}},allowed),false);
 assert.equal(strictFreeKilo({id:model,pricing:{prompt:'0'}},allowed),false);
 assert.equal(strictFreeKilo({id:'nvidia/other:free',pricing:{prompt:0,completion:0}},allowed),false);
});
test('response requires actual zero cost, exact identity and complete text without tool calls',()=>{
 const p=x=>validateKiloResponse(x,JSON.stringify(x),200,model);
 assert.equal(p(response).failure,undefined);
 assert.equal(p({...response,usage:{total_tokens:5}}).failure,'missing-or-nonzero-provider-cost');
 assert.equal(p({...response,usage:{cost:0,cost_details:{upstream_inference_cost:1}}}).failure,'missing-or-nonzero-provider-cost');
 assert.equal(p({...response,model:'different:free'}).failure,'identity-finish-or-artifact');
 assert.equal(p({...response,choices:[{finish_reason:'length',message:{content:'partial'}}]}).failure,'identity-finish-or-artifact');
});

test('direct-output JSON mode forwards only explicit Nemotron request controls',async()=>{
 const previous=globalThis.fetch;let sent;
 globalThis.fetch=async(_url,init)=>{sent=JSON.parse(init.body);return {ok:true,status:200,text:async()=>JSON.stringify(response)}};
 try{
  const result=await invokeFreeKilo({allowed,model,prompt:'Return one JSON object.',maxTokens:128,disableThinking:true,jsonObject:true});
  assert.equal(result.failure,undefined);
  assert.deepEqual(sent.chat_template_kwargs,{enable_thinking:false});
  assert.deepEqual(sent.response_format,{type:'json_object'});
  assert.equal(sent.max_tokens,128);
 }finally{globalThis.fetch=previous}
});
