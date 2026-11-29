// Recover accepted prefix from a failed multi-step model task; no inference.
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import {join,dirname,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {sha} from '../nim-per-file/transport.mjs';
import {canonicalHash} from '../../scripts/frontier-admission.mjs';
import {applyIrisPatch,rejectKnownIrisDefects} from './iris-patch-tool.mjs';
const BASE='5c1c19f9c5d4570cbb811ebec2946f5c277d0c5046d5ab1cfead6f7e896b7a70',M='nvidia/nemotron-3-ultra-550b-a55b:free',E='8301d3e7ecb507764acb0225df349506aaa8e7ef',PRIOR=46231823332;
const [root,prior]=process.argv.slice(2),runId=Number(process.env.GITHUB_RUN_ID);
if(!root||!prior||existsSync(root)||process.env.IRIS_LOCKED_EVALUATOR_OK!=='true'||process.env.IRIS_EVALUATOR_COMMIT!==E||!runId)throw Error('fresh isolated replay required');
mkdirSync(root,{recursive:true});
const raw=x=>readFileSync(x,'utf8'),read=x=>raw(join(prior,x)),json=x=>JSON.parse(read(x)),save=(p,v)=>{const t=join(root,p);mkdirSync(dirname(t),{recursive:true});writeFileSync(t,typeof v==='string'?v:JSON.stringify(v,null,2)+'\n')};
const report={requestId:'Q013-accepted-prefix-replay-20261129-08',caseId:'Q-013',priorRun:PRIOR,runId,newInferenceCalls:0,modelCost:0,qualification:false,productionReady:false,paidFallback:false,status:'blocked',attempts:[]};
try{
 const req=JSON.parse(raw('trial/concept-role-loop/q013-iris-prefix-request.json'));
 if(req.requestId!==report.requestId||req.scope!=='isolated-synthetic-report-only'||req.priorRun!==PRIOR||req.priorArtifact!==15298645875||req.baselineHash!==BASE||req.noInference!==true||req.paidFallback!==false)throw Error('scope mismatch');
 const base=read('prior/partial-board.html'),old=json('browser/original-report.json'),final=json('browser/browser-report.json'),priorReport=json('report.json');
 if(sha(base)!==BASE||old.candidateHash!==BASE||old.passed!==5||final.passed!==5||final.candidateHash!==BASE||priorReport.requestId!=='Q013-iris-kilo-ultra-free-exact-patches-20261129-07'||priorReport.newInferenceCalls!==3)throw Error('baseline evidence mismatch');
 const scope=canonicalHash({boardHash:BASE,browserReport:old,model:M,version:'iris-three-function-patches-v4-anonymous-exact-free'}),dir='patch-'+M.replace(/[^a-zA-Z0-9-]/g,'-');
 const parts=['button','load'],hashes=['83b76e6cd63fe9dfae08a8da4ba6c08b30616221bd8b89f427c976655dee362b','66f8345ae81503ba4181a7b2afd511490c9257d2f67c05173c47728f79ebceef'],previous=[];
 const values=parts.map((part,i)=>{
  const prefix=dir+'/0'+(i+1),v=read(prefix+'.raw.txt'),r=json(prefix+'.receipt.json'),a=json(prefix+'.attempt.json'),metadata={scope,model:M,path:part+'.json',format:'json_object',maxTokens:[3000,3500][i],priorHashes:[...previous]};
  if(sha(v)!==hashes[i]||r.rawHash!==hashes[i]||r.status!=='accepted'||r.httpStatus!==200||r.reportedModel!==M||r.finishReason!=='stop'||r.usage?.cost!==0||r.promptHash!==a.promptHash||Object.entries(metadata).some(([k,x])=>JSON.stringify(r[k])!==JSON.stringify(x)||JSON.stringify(a[k])!==JSON.stringify(x)))throw Error('accepted prefix receipt binding invalid '+part);
  previous.push({path:part+'.json',hash:hashes[i]});save('prior/'+part+'.raw.json',v);save('prior/'+part+'.receipt.json',r);const value=JSON.parse(v);rejectKnownIrisDefects(part,value);return value;
 });
 const rejected=json(dir+'/03.receipt.json');if(rejected.status!=='rejected'||rejected.finishReason!=='length'||rejected.usage?.cost!==0||JSON.stringify(rejected.priorHashes)!==JSON.stringify(previous))throw Error('last rejected step provenance invalid');save('prior/rejected-save.receipt.json',rejected);
 const evaluator=await import(pathToFileURL(resolve(process.env.IRIS_EVALUATOR_PATH)).href);
 const browser=async html=>({...await evaluator.evaluateIrisHtml(html,{image:process.env.FRONTIER_IRIS_IMAGE}),workflowRunId:runId,evaluatorCommit:E});
 const baseline=await browser(base);save('browser/baseline.json',baseline);if(baseline.candidateHash!==BASE||baseline.passed!==5||JSON.stringify(baseline.checks)!==JSON.stringify(old.checks))throw Error('baseline no longer reproduces');
 let best=base,bestReport=baseline,current=base;
 for(let i=0;i<parts.length;i++){
  current=applyIrisPatch(current,parts[i],values[i]);const screen=await browser(current);save('author/prefix-'+parts[i]+'.html',current);save('browser/prefix-'+parts[i]+'.json',screen);
  if(screen.candidateHash!==sha(current)||screen.status==='infrastructure-or-incomplete')throw Error('browser evidence incomplete');
  const nonregression=Object.entries(bestReport.checks).every(([id,x])=>!x.pass||screen.checks[id]?.pass);
  report.attempts.push({part:parts[i],passed:screen.passed,hash:screen.candidateHash,nonregression,failed:Object.entries(screen.checks).filter(([_,x])=>!x.pass).map(([id])=>id)});
  if(nonregression&&screen.passed>bestReport.passed){best=current;bestReport=screen}
 }
 save('author/best-board.html',best);save('browser/best-report.json',bestReport);report.best={passed:bestReport.passed,expected:bestReport.expected,candidateHash:sha(best),status:bestReport.status,failed:Object.entries(bestReport.checks).filter(([_,x])=>!x.pass).map(([id])=>id)};
 report.status='replay-complete';report.improved=bestReport.passed>baseline.passed;
}catch(e){report.failure=String(e.message??e).slice(0,200)}
save('report.json',report);console.log(JSON.stringify(report));if(report.status!=='replay-complete')process.exitCode=1;
