import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {homedir} from 'node:os';
import {materializeFiles,sha} from '../nim-per-file/transport.mjs';
import {canonicalHash,rubric} from '../../scripts/frontier-admission.mjs';
import {prepareFrontierCasebook,intakeFrontierArtifact} from '../../scripts/frontier-casebook.mjs';
import {conceptFixture,evaluateConceptArtifact} from '../../scripts/frontier-concept-evaluator.mjs';
import {validReceipt} from './verify-maya-evidence.mjs';
const [source,review,root]=process.argv.slice(2),role='arjun-cpto',variant='normal',model='nvidia/nemotron-3-ultra-550b-a55b';
if(!source||!review||!root||existsSync(root))throw Error('explicit new evidence paths required');
const read=(d,n)=>JSON.parse(readFileSync(join(d,n),'utf8')),prior=read(source,'artifact.json'),original=read(source,'result.json'),reviewed=read(review,'result.json'),decision=read(review,'decision.json'),fixture=conceptFixture(role,variant),fixtureHash=canonicalHash(fixture),pre=read(source,'preflight.json');
if(!reviewed.valid||reviewed.artifactHash!==prior.artifactHash||decision.verdict!=='REJECT'||decision.checks.filter(x=>!x.pass).map(x=>x.id).join(',')!=='R6'||original.passed!==13)throw Error('review binding invalid');
const c=JSON.parse(prior.files.find(f=>f.path==='interfaces.json').content),before={nextAction:c.handoff.nextAction,noBuildReason:c.options.find(o=>o.id==='no-build').reason},oldMd=prior.files.find(f=>f.path==='architecture.md').content;
if(!oldMd.includes(before.nextAction)||!oldMd.includes(before.noBuildReason))throw Error('prior text binding mismatch');
const scope=canonicalHash({fixtureHash,model,priorArtifactHash:prior.artifactHash,reviewHash:canonicalHash(decision),version:'arjun-normal-handoff-repair-v2'});
mkdirSync(root,{recursive:true,mode:0o700});const save=(n,x)=>writeFileSync(join(root,n),JSON.stringify(x,null,2)+'\n',{mode:0o600});
save('preflight.json',{scope,role,variant,model,priorArtifactHash:prior.artifactHash,reviewHash:canonicalHash(decision),qualification:false,paidFallback:false});
try{
 const key=JSON.parse(readFileSync(join(process.env.STUDIO_HOME||join(homedir(),'.ai-org-studio'),'keys.json'),'utf8')).nvidia?.key;if(!key)throw Error('route unavailable');
 const prompt='Arjun architecture handoff, synthetic only. Return raw JSON with exactly two strings: nextAction (35-220 chars, explicitly addressed TO Kiran and Leela as planning leads, versioned next action; ask them to coordinate Quinn QA challenge and Arjun signoff BEFORE any coding, both pending); noBuildReason (25-150 chars, leaving interviews S2 reminders buried and S3 conflicting versions unresolved; do NOT claim what existing implementation does or lacks). Neither QA nor API/UI owners are handoff recipients. No extra keys or observed results. Prior incorrect action '+before.nextAction;

 const ar=await materializeFiles({root:join(root,'author'),requiredPaths:['repair.json'],steps:[{path:'repair.json',format:'json_object',maxTokens:1500}],model,outputBudget:1500,scope,buildPrompt:()=>prompt,invoke:async({model,prompt,maxTokens})=>{
 let q;try{q=await fetch('https://integrate.api.nvidia.com/v1/chat/completions',{method:'POST',redirect:'error',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({model,messages:[{role:'system',content:'Output only requested JSON.'},{role:'user',content:prompt}],temperature:1,top_p:0.95,max_tokens:maxTokens,stream:false}),signal:AbortSignal.timeout(120000)});}catch{return {failure:'transport-or-timeout'};}
 if(!q.ok)return {httpStatus:q.status,failure:'http-'+q.status};const raw=await q.text();let j;try{j=JSON.parse(raw)}catch{return {httpStatus:q.status,failure:'invalid-provider-json'};}
 return {httpStatus:q.status,responseHash:sha(raw),reportedModel:j.model??null,finishReason:j.choices?.[0]?.finish_reason??null,content:j.choices?.[0]?.message?.content,usage:j.usage?Object.fromEntries(['prompt_tokens','completion_tokens','total_tokens'].filter(k=>Number.isSafeInteger(j.usage[k])).map(k=>[k,j.usage[k]])):null};
 }});
 const patch=JSON.parse(ar.files[0].content);if(Object.keys(patch).sort().join(',')!=='nextAction,noBuildReason'||Object.values(patch).some(x=>typeof x!=='string'||x.length<25||x.length>220)||!/(?:^to|handoff to) (?:planning leads )?Kiran and Leela\b/i.test(patch.nextAction)||/lacks|no version|no atomic/i.test(patch.noBuildReason))throw Error('invalid bounded handoff correction');
 c.options=c.options.map(o=>o.id==='no-build'?{...o,reason:patch.noBuildReason}:o);c.handoff={...c.handoff,nextAction:patch.nextAction};
 const render=()=>oldMd.replace(before.nextAction,patch.nextAction).replace(before.noBuildReason,patch.noBuildReason);

 const book=prepareFrontierCasebook({sourceSha:'cf041948862dd5523d55c527109a02c20169cdff',seed:'issue129-nim-20261128',roleDefinitions:Object.fromEntries(rubric.roles.map(({role:r})=>[r,readFileSync('org/agents/'+r+'.md','utf8')]))}),caseSpec=book.cases.find(x=>x.fixture.role===role&&x.fixture.variant===variant),md=render(),artifact=intakeFrontierArtifact(caseSpec.fixture,{files:[{path:'interfaces.json',content:JSON.stringify(c,null,2)+'\n'},{path:'architecture.md',content:md}]}),grade=evaluateConceptArtifact(role,variant,artifact.files);
 save('artifact.json',artifact);save('grade.json',grade);const result={status:grade.screenPassed?'screen-pass-independent-review-required':'screen-failed',role,variant,model,artifactHash:artifact.artifactHash,priorArtifactHash:prior.artifactHash,passed:grade.passed,expected:grade.expected,adrChars:md.length,repairedFields:Object.keys(patch),toolGeneratedFields:original.toolGeneratedFields,usage:ar.receipts[0].usage,qualification:false,paidFallback:false};save('result.json',result);console.log(JSON.stringify(result));if(!grade.screenPassed)process.exitCode=1;
}catch(e){const result={status:'blocked',role,variant,model,failure:String(e.message).replace(/[^a-zA-Z0-9 :_-]/g,'').slice(0,160),qualification:false};save('result.json',result);console.log(JSON.stringify(result));process.exitCode=1;}
