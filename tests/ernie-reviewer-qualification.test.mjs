import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {assertInvocation,qualify} from '../scripts/ernie-reviewer-qualification.mjs';
const model='baidu/ernie-5.5-flash-preview:free';
const env={GITHUB_REPOSITORY:'appsworld2027/parent-plus-ai-org',GITHUB_REPOSITORY_OWNER:'appsworld2027',GITHUB_ACTOR:'appsworld2027',GITHUB_TRIGGERING_ACTOR:'appsworld2027',GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_REF:'refs/heads/main',PARENT_PLUS_CONFIRM:'PARENT PLUS SYNTHETIC PILOT ONLY',PILOT_MODE:'reviewer-qualification',GITHUB_SHA:'a'.repeat(40),AI_ORG_ISOLATION_IMAGE:'sha256:'+'b'.repeat(64),RUNNER_TEMP:tmpdir()};
const response=(x,status=200)=>new Response(JSON.stringify(x),{status});
test('reviewer invocation rejects non-owner, non-main, wrong mode and credentials',()=>{
 assert.doesNotThrow(()=>assertInvocation(env));
 for(const overrides of [{GITHUB_ACTOR:'other'},{GITHUB_TRIGGERING_ACTOR:'other'},{GITHUB_REF:'refs/heads/test'},{PILOT_MODE:'full'},{KILO_API_KEY:'not-allowed'},{GITHUB_TOKEN:'not-allowed'}])assert.throws(()=>assertInvocation({...env,...overrides}));
});
test('exact ERNIE smoke and read-only native session use three total inference calls',async()=>{
 let posts=0,reads=0;
 const receipt=await qualify({env,fetchImpl:async(url,options)=>{
  assert.equal(options.headers.Authorization,undefined);
  if(options.method==='GET')return response({data:[{id:model,pricing:{prompt:'0',completion:'0'},supported_parameters:['tools','tool_choice']}]});
  const sent=JSON.parse(options.body);assert.equal(sent.model,model);posts++;
  const usage={prompt_tokens:10,completion_tokens:10,total_tokens:20};
  if(posts===1)return response({model,usage,choices:[{finish_reason:'tool_calls',message:{tool_calls:[{type:'function',function:{name:'report_ready',arguments:'{"ready":true,"note":"SYNTHETIC_OK"}'}}]}}]});
  assert.deepEqual(sent.tools.map(t=>t.function.name),['Read']);
  if(posts===2)return response({model,usage,choices:[{finish_reason:'tool_calls',message:{tool_calls:[{id:'read-1',type:'function',function:{name:'Read',arguments:'{"path":"review.txt"}'}}]}}]});
  return response({model,usage,choices:[{finish_reason:'stop',message:{content:'READ_ONLY_REVIEW_OK'}}]});
 },workerFactory:({workspace})=>async(policy,req)=>{
  assert.deepEqual(policy.write,[]);assert.equal(req.tool,'Read');reads++;
  const content=readFileSync(join(workspace,'review.txt'),'utf8');
  return {ok:true,result:{path:'review.txt',content,sha256:createHash('sha256').update(content).digest('hex')}};
 }});
 assert.equal(receipt.status,'PASS');assert.equal(posts,3);assert.equal(reads,1);assert.equal(receipt.nativeRequests,2);assert.equal(receipt.roleAdmission,false);assert.equal(receipt.runtimeAdmission,false);
});
test('paid catalogue blocks before inference and never creates a worker',async()=>{
 let posts=0;
 const receipt=await qualify({env,fetchImpl:async(_url,options)=>{if(options.method==='POST')posts++;return response({data:[{id:model,pricing:{prompt:'1',completion:'0'}}]});},workerFactory:()=>{throw Error('must not run')}});
 assert.equal(receipt.status,'FAIL');assert.equal(posts,0);assert.equal(receipt.nativeRequests,0);
});
test('rate limited smoke stops without retry or native inference',async()=>{
 let posts=0;
 const receipt=await qualify({env,fetchImpl:async(_url,options)=>{
 if(options.method==='GET')return response({data:[{id:model,pricing:{prompt:'0',completion:'0'}}]});
 posts++;return response({error:'PRIVATE'},429);
 },workerFactory:()=>{throw Error('must not run')}});
 assert.equal(receipt.status,'FAIL');assert.equal(receipt.smoke.httpStatus,429);assert.equal(posts,1);assert.equal(receipt.nativeRequests,0);assert.doesNotMatch(JSON.stringify(receipt),/PRIVATE/);
});
