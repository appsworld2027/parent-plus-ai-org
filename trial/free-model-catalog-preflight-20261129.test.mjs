import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isZeroPriceFreeModel,
  summarizeOpenRouter,
  summarizeNvidia,
  summarizeGroq,
  runPreflight,
} from './free-model-catalog-preflight-20261129.mjs';

test('zero-price free catalogue requires :free and every declared price to be zero', () => {
  assert.equal(isZeroPriceFreeModel({id:'x/model:free',pricing:{prompt:'0',completion:'0'}}),true);
  assert.equal(isZeroPriceFreeModel({id:'x/model',pricing:{prompt:'0',completion:'0'}}),false);
  assert.equal(isZeroPriceFreeModel({id:'x/model:free',pricing:{prompt:'0',completion:'0.000001'}}),false);
  assert.equal(isZeroPriceFreeModel({id:'x/model:free',pricing:{prompt:'0',completion:null}}),false);
  assert.equal(isZeroPriceFreeModel({id:'x/model:free',pricing:{prompt:'0'}}),false);
});

test('OpenRouter candidates require a confirmed free-tier key and JSON response support', () => {
  const rows=[
    {id:'x/strict:free',pricing:{prompt:'0',completion:'0'},supported_parameters:['response_format']},
    {id:'x/plain:free',pricing:{prompt:'0',completion:'0'},supported_parameters:[]},
    {id:'google/gemma-4-26b-a4b-it:free',pricing:{prompt:'0',completion:'0'},supported_parameters:['response_format']},
    {id:'x/paid:free',pricing:{prompt:'0',completion:'0.1'},supported_parameters:['response_format']},
  ];
  const denied=summarizeOpenRouter({is_free_tier:false,usage:12,limit:100},rows);
  assert.equal(denied.strictJsonCandidates.length,0);
  const allowed=summarizeOpenRouter({is_free_tier:true,usage:12,limit:100},rows);
  assert.deepEqual(allowed.strictJsonCandidates.map(x=>x.id),['x/strict:free','google/gemma-4-26b-a4b-it:free']);
  assert.equal(allowed.previouslyAttempted[0].previouslyAttempted,true);
  assert.equal(allowed.otherZeroPriceFreeModels[0].id,'x/plain:free');
});

test('NVIDIA and Groq catalogues distinguish known failures from new candidates', () => {
  const n=summarizeNvidia([{id:'moonshotai/kimi-k3.1-pro'},{id:'new/model'}]);
  assert.equal(n.knownRoutes.find(x=>x.id==='moonshotai/kimi-k3.1-pro').present,true);
  assert.deepEqual(n.otherModelIds,['new/model']);
  const g=summarizeGroq([{id:'openai/gpt-oss-120b'},{id:'new/groq-model'}]);
  assert.equal(g.knownRoutes.find(x=>x.id==='openai/gpt-oss-120b').present,true);
  assert.deepEqual(g.otherModelIds,['new/groq-model']);
});

test('preflight is metadata-only, uses GET endpoints, and never sends credentials in output', async () => {
  const calls=[];
  const fetchImpl=async (url,options) => {
    calls.push({url,method:options.method,authorization:options.headers.Authorization});
    const body=url.endsWith('/key')
      ? {data:{is_free_tier:true,usage:5,limit:200}}
      : {data:[{id:'x/model:free',pricing:{prompt:'0',completion:'0'},supported_parameters:['response_format']}]};
    return {ok:true,status:200,json:async()=>body};
  };
  const secret='TEST_SECRET_DO_NOT_ECHO';
  const result=await runPreflight({
    env:{OPENROUTER_API_KEY:secret,NVIDIA_NIM_API_KEY:secret,GROQ_API_KEY:secret},
    fetchImpl,
    request:{requestId:'test',scope:'metadata-only',noInference:true,paidFallback:false},
  });
  assert.equal(calls.length,4);
  assert.ok(calls.every(x=>x.method==='GET'));
  assert.ok(calls.every(x=>!x.url.includes('/chat/completions')));
  assert.ok(calls.every(x=>x.authorization==='Bearer '+secret));
  assert.equal(result.inferenceRequests,0);
  assert.equal(result.paidFallback,false);
  assert.equal(JSON.stringify(result).includes(secret),false);
});

test('preflight rejects any request that permits inference or paid fallback', async () => {
  await assert.rejects(
    runPreflight({request:{requestId:'bad',scope:'metadata-only',noInference:false,paidFallback:false}}),
    /metadata-only request contract rejected/,
  );
});
