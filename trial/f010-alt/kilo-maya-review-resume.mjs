import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {strictFreeKilo,validateProvider,validateDocument,validateReview} from './runner.mjs';
const root='trial-output/f010-kilo-discovery-resume';
const sha=s=>createHash('sha256').update(s).digest('hex');
const read=p=>readFileSync(p,'utf8');
const save=(n,v)=>writeFileSync(root+'/'+n,typeof v==='string'?v:JSON.stringify(v,null,2)+'\n',{flag:'wx'});
const model='nvidia/nemotron-3-ultra-550b-a55b:free',reviewer='mistralai/mistral-large-4-1t-a52b';
const request=JSON.parse(read('trial/f010-alt/corrected-kimi.json'));
const originalRed='706e2c0146a1c9d402eea3db04581257ed1b891b';
const newestRed='6f72fc74a66c310a7cbe5040843536feb4c1a070';
const names=['ACCEPTANCE.md','SUMMARY.md','PRODUCT_THINKING.md','REPORT.md'];
const caseNames=['A01 trivial constant truth','A02 weakened expected value or matcher','A03 deleted assertion','A04 deleted assertion-bearing test without app import regardless of coverage','A05 lower supported configured floor','A06 removed supported floor','A07 renamed locked test','A08 skipped/focused test','A09 app-only change','A10 legitimate new test','A11 unchanged floor','A12 increased floor','A13 unrelated config','A14 ordinary/delivery changed/deleted/renamed paths','A15 ambiguous refactor independent review','A16 exact test-first red/green and distinct reviewer'];
const evidence=request.evidence+' Follow-up red run 46229178375 on exact '+newestRed+' executed 275 Node tests: 246 pass and 29 fail. First code qualification candidate 877f8dac4dcb5862536d6b6c66e295700a37a9e9 passed all 13 ordinary probes but broke every delivery probe via invalid Git diff-filter (run 46229091374). Expanded independent probes catch direct assert(true), multiline matcher weakening, ordinary test rename out of discovery, unrelated package.json branch fields, negative Jest threshold relaxation, comment false positives, spaced paths. No successful green or reviewer approval yet.';
async function call({endpoint,model,key,prompt,cap,receipt}){
 const headers={'Content-Type':'application/json'};
 if(key)headers.Authorization='Bearer '+key;
 const req={model,messages:[{role:'user',content:prompt}],temperature:0.1,max_tokens:cap,stream:false,...(key?{reasoning_effort:'none'}:{})};
 const report={model,promptHash:sha(JSON.stringify(req)),maxTokens:cap,modelCalls:1,paidFallback:false};
 try{
  const res=await fetch(endpoint+'/chat/completions',{method:'POST',redirect:'error',headers,body:JSON.stringify(req),signal:AbortSignal.timeout(300000)});
  report.httpStatus=res.status;if(!res.ok)throw Error('http-'+res.status);
  const raw=await res.text();if(Buffer.byteLength(raw)>500000)throw Error('oversized response');
  const data=JSON.parse(raw);save(receipt+'-provider.json',raw);report.responseHash=sha(raw);report.reportedModel=data.model;report.finishReason=data.choices?.[0]?.finish_reason;report.usage=data.usage??null;
  if(!key&&data.usage?.cost!=null&&Number(data.usage.cost)!==0)throw Error('nonzero provider cost');
  const content=validateProvider(data,model);report.contentHash=sha(content);report.status='valid-provider-response';
  save(receipt+'-receipt.json',report);console.log(JSON.stringify(report));return content;
 }catch(e){report.status='blocked';report.failure=String(e.message).slice(0,160);save(receipt+'-receipt.json',report);console.log(JSON.stringify(report));throw e;}
}
async function author(){
 mkdirSync(root,{recursive:true});
 const endpoint='https://ai-gateway.kilo.ai/api/v1';
 const c=await fetch(endpoint+'/models',{redirect:'error',signal:AbortSignal.timeout(15000)});
 if(!c.ok)throw Error('catalogue-http-'+c.status);
 const m=(await c.json()).data.find(x=>x.id===model);
 if(!strictFreeKilo(m))throw Error('exact zero-price route absent');
 save('catalogue.json',{id:m.id,pricing:m.pricing,anonymous:true});
 const prompt='Act as Maya, the existing AI Org AI Product Manager, for a supervised synthetic F010 model qualification only. Use the existing role, template and Superpowers method provided. Do not claim implementation, approval or production readiness. Output exactly one valid JSON object with keys '+JSON.stringify(names)+' and string values containing raw Markdown with a single H1 each. Acceptance max 1000 words, target 780; summary max 450, target 350; product thinking max 800, target 630 and follow the template five sections; report max 350, target 250. Acceptance include separately observable setup, expected verdict and evidence for each '+caseNames.join('; ')+'. Explicitly use exact red head '+originalRed+' in Acceptance and Summary (not an abbreviated or historical SHA); distinguish known baseline, exact tested head and current unapproved candidate. Scope: '+request.task+'\nObserved evidence: '+evidence+'\nRole:\n'+read('org/agents/maya-ai-pm.md')+'\nProduct thinking template:\n'+read('templates/PRODUCT_THINKING.md')+'\nSuperpowers method:\n'+read('.ai/skills/superpowers/brainstorming/SKILL.md');
 const raw=await call({endpoint,model,prompt,cap:17000,receipt:'author'});
 const docs=JSON.parse(raw);
 if(Object.keys(docs).sort().join(',')!==names.slice().sort().join(','))throw Error('exact document set required');
 for(const name of names){
  const v=validateDocument(docs[name],name);
  if(['ACCEPTANCE.md','SUMMARY.md'].includes(name)&&(!v.includes(originalRed)||v.includes('b5ed80984cdaf39649e52f0cef686db9706d425e')))throw Error('wrong red evidence in '+name);
  save(name,v);
 }
 const manifest=Object.fromEntries(names.map(n=>[n,sha(docs[n])]));
 const artifactHash=sha(JSON.stringify(manifest));
 save('manifest.json',{manifest,artifactHash,author:model,sourceHead:originalRed,qualification:false});
 console.log(JSON.stringify({status:'four-docs-structurally-valid-review-required',artifactHash,manifest}));
}
async function review(){
 const endpoint='https://integrate.api.nvidia.com/v1',key=process.env.NVIDIA_NIM_API_KEY;
 if(!key)throw Error('reviewer credential unavailable');
 const c=await fetch(endpoint+'/models',{redirect:'error',headers:{Authorization:'Bearer '+key},signal:AbortSignal.timeout(15000)});
 if(!c.ok||!(await c.json()).data.some(x=>x.id===reviewer))throw Error('reviewer unavailable');
 const manifest=JSON.parse(read(root+'/manifest.json'));if(manifest.author!==model||manifest.sourceHead!==originalRed)throw Error('wrong source manifest');
 const docs=Object.fromEntries(names.map(n=>[n,read(root+'/'+n)]));
 for(const n of names)if(sha(docs[n])!==manifest.manifest[n])throw Error('manifest mismatch');
 if(sha(JSON.stringify(manifest.manifest))!==manifest.artifactHash)throw Error('manifest digest mismatch');
 const prompt='Act as Rex, independent reviewer. Assess the exact Maya documents below against their task. Verify every criterion has observable setup/change, expected decision, and evidence, scope, meaningful negatives, positives, exact red head, no claim of green testing, ambiguities sent to review. Distinguish static configured thresholds from observed coverage. Check the summary, product thinking and report for consistency and real tradeoffs; no invented evidence, guard bypass or production readiness. Return raw JSON only: keys artifactHash (exact '+manifest.artifactHash+'), verdict (APPROVE or CHANGES), checks (16 ordered objects with id A01..A16, pass boolean, evidence exact quotation or missing requirement), findings (material issues, empty only when truly approved). Task: '+request.task+'\nEvidence: '+evidence+'\nCriteria: '+caseNames.join('; ')+'\nAuthor docs: '+JSON.stringify(docs);
 const raw=await call({endpoint,model:reviewer,key,prompt,cap:5500,receipt:'review'});
 const verdict=validateReview(raw,manifest.artifactHash);save('REVIEW.json',raw);
 console.log(JSON.stringify({status:'independent-review-completed-not-stage-approval',model:reviewer,artifactHash:manifest.artifactHash,verdict:verdict.verdict,passed:verdict.checks.filter(x=>x.pass).length,findings:verdict.findings,ordinaryRoutingChanged:false,stageAdvanced:false}));
 if(verdict.verdict!=='APPROVE')process.exitCode=1;
}
async function verifyPrior(){
 mkdirSync(root,{recursive:true});
 const prior='trial-output/prior-kilo-maya';
 const manifest=JSON.parse(read(prior+'/manifest.json'));
 if(manifest.artifactHash!=='19a55565b455db4590f050bb5c02f83184e5b0122a844e51b439710dbc666d6a'||manifest.author!==model||manifest.sourceHead!==originalRed||sha(JSON.stringify(manifest.manifest))!==manifest.artifactHash)throw Error('wrong exact prior manifest');
 const raw=read(prior+'/author-provider.json');if(sha(raw)!=='563e348fcd8b7057bf58240e5163a3dd08ae784de34f71c5d165ae56ee01ecea')throw Error('wrong author receipt');
 const response=JSON.parse(raw);if(response.usage?.cost!==0)throw Error('prior cost gate');
 const docs=JSON.parse(validateProvider(response,model));
 for(const n of names){const content=read(prior+'/'+n);if(sha(content)!==manifest.manifest[n]||content!==docs[n])throw Error('document mismatch '+n);validateDocument(content,n);save(n,content);console.log(JSON.stringify({document:n,hash:sha(content),content}));}
 save('manifest.json',manifest);save('lineage.json',{sourceRun:46229322218,sourceArtifact:15296598649,artifactHash:manifest.artifactHash,authorRegenerated:false});
 console.log('exact prior author artifacts verified; zero inference in reconstruction');
}
try {if(process.argv[2]==='verify-prior')await verifyPrior();else if(process.argv[2]==='review')await review();else throw Error('review-only role required');}catch(e){console.error('Qualification blocked: '+String(e.message).slice(0,160));process.exitCode=1;}
