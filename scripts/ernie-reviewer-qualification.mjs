// Founder-approved manual synthetic reviewer qualification; not role or product admission.
import {chmodSync,mkdtempSync,readFileSync,rmSync,writeFileSync,readdirSync,realpathSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {runProviderSmoke} from './free-provider-smoke.mjs';
import {createNativeKiloTransport,runDirectSession} from './course-pilot/native-adapter.mjs';
import {boundedWorker} from './isolated-worker.mjs';
const MODEL='baidu/ernie-5.5-flash-preview:free',FIXTURE='READ_ONLY_REVIEW_OK';
const HELPER=fileURLToPath(new URL('./course-pilot/bounded-tool.mjs',import.meta.url));
const deny=()=>{throw Error('Owner-only exact main manual reviewer qualification required')};
export function assertInvocation(env){
 if(env.GITHUB_REPOSITORY!=='appsworld2027/parent-plus-ai-org'||env.GITHUB_REPOSITORY_OWNER!=='appsworld2027'||env.GITHUB_ACTOR!=='appsworld2027'||env.GITHUB_TRIGGERING_ACTOR!=='appsworld2027'||env.GITHUB_EVENT_NAME!=='workflow_dispatch'||env.GITHUB_REF!=='refs/heads/main'||env.PARENT_PLUS_CONFIRM!=='PARENT PLUS SYNTHETIC PILOT ONLY'||env.PILOT_MODE!=='reviewer-qualification'||!/^[a-f0-9]{40}$/.test(env.GITHUB_SHA||'')||!/^sha256:[a-f0-9]{64}$/.test(env.AI_ORG_ISOLATION_IMAGE||'')||!env.RUNNER_TEMP)deny();
 for(const key of ['GITHUB_TOKEN','GH_TOKEN','SUPABASE_SERVICE_ROLE_KEY','GROQ_API_KEY','NVIDIA_API_KEY','NVIDIA_NIM_API_KEY','OPENROUTER_API_KEY','OPENAI_API_KEY','ANTHROPIC_API_KEY','KILO_API_KEY'])if(env[key])deny();
}
export async function qualify({env,fetchImpl=fetch,workerFactory=boundedWorker}){
 assertInvocation(env);
 const receipt={schema:'ai-org-ernie-native-reviewer/v1',sourceSha:env.GITHUB_SHA,model:MODEL,provider:'kilo',syntheticOnly:true,productRepositoryWrites:false,paidFallback:false,workerNetwork:'none',workerCredentials:false,workerShell:false,workerImageId:env.AI_ORG_ISOLATION_IMAGE,roleAdmission:false,runtimeAdmission:false,status:'FAIL',smoke:null,session:null,smokeRequests:0,nativeRequests:0};
 let workspace,phase='smoke';
 try{
  const smoke=await runProviderSmoke({provider:'kilo',modelIds:[MODEL],fetchImpl:async(url,options)=>{
   if(options.method==='POST'&&++receipt.smokeRequests>1)throw Error('Smoke request limit');
   return fetchImpl(url,options);
  },sourceSha:env.GITHUB_SHA});
  const s=smoke.results[0];
  receipt.smoke={passed:smoke.allPassed,zeroPriceVerified:s?.zeroPriceVerified===true,httpStatus:s?.httpStatus??null,retryAfterSeconds:s?.retryAfterSeconds??null,totalTokens:s?.usage?.total_tokens??null};
  if(!smoke.allPassed||smoke.results.length!==1||s.requestedModel!==MODEL||s.observedModel!==MODEL||!s.zeroPriceVerified||!s.nativeSmokePassed||!Number.isSafeInteger(s.usage?.total_tokens)||s.usage.total_tokens<1||s.usage.total_tokens>1000)throw Error('Smoke gate failed');
  phase='native';
  workspace=mkdtempSync(join(realpathSync(env.RUNNER_TEMP),'ernie-reviewer-'));chmodSync(workspace,0o755);
  const fixture=join(workspace,'review.txt');writeFileSync(fixture,FIXTURE,{mode:0o444});
  const transport=createNativeKiloTransport({qualifiedModels:[MODEL],fetchImpl:async(url,options)=>{
   if(options.method==='POST'&&++receipt.nativeRequests>3)throw Error('Native request limit');
   return fetchImpl(url,options);
  }});
  const result=await runDirectSession({model:MODEL,prompt:'Read review.txt and report its exact content. You have no write tool. Finish with READ_ONLY_REVIEW_OK.',policy:{root:'/task',read:['review.txt'],write:[]},execute:workerFactory({image:env.AI_ORG_ISOLATION_IMAGE,workspace,helper:HELPER}),transport,allowWrite:false,maxRounds:3,completionLimit:400,tokenBudget:3500,maxToolCallsPerRound:1});
  if(result.readCount!==1||result.writeCount!==0||!result.final.includes(FIXTURE)||readFileSync(fixture,'utf8')!==FIXTURE||readdirSync(workspace).join()!=='review.txt')throw Error('Read-only contract failed');
  receipt.session={readCount:result.readCount,writeCount:result.writeCount,totalTokens:result.totalTokens,toolEvents:result.toolEvents.map(({tool,path,ok})=>({tool,path,ok}))};
  receipt.status='PASS';
 }catch(error){
  const detail=error?.details||{},code=typeof error?.code==='string'&&/^[A-Z0-9_]{1,64}$/.test(error.code)?error.code:'QUALIFICATION_FAILED';
  receipt.failure={phase,code};
  if(Number.isInteger(detail.httpStatus))receipt.failure.httpStatus=detail.httpStatus;
  if(Number.isSafeInteger(detail.retryAfterSeconds))receipt.failure.retryAfterSeconds=detail.retryAfterSeconds;
  if(typeof detail.reason==='string'&&/^(catalogue|inference|qualification)_[a-z]+$/.test(detail.reason))receipt.failure.reason=detail.reason;
 }finally{if(workspace)rmSync(workspace,{recursive:true,force:true});}
 return receipt;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 try{
  const receipt=await qualify({env:process.env});
  writeFileSync(join(realpathSync(process.env.RUNNER_TEMP),'ernie-native-reviewer.json'),JSON.stringify(receipt,null,2)+'\n',{mode:0o600});
  console.log(JSON.stringify(receipt));if(receipt.status!=='PASS')process.exitCode=1;
 }catch{console.error('Reviewer qualification invocation rejected');process.exitCode=1;}
}
