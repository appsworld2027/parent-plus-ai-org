import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {strictFreeKilo,validateProvider,validateDocument,validateReview} from './runner.mjs';
const root='trial-output/f010-kilo-targeted-doc-repair';
const sha=s=>createHash('sha256').update(s).digest('hex');
const read=p=>readFileSync(p,'utf8');
const save=(n,v)=>writeFileSync(root+'/'+n,typeof v==='string'?v:JSON.stringify(v,null,2)+'\n',{flag:'wx'});
const model='nvidia/nemotron-3-ultra-550b-a55b:free',reviewer='z-ai/glm-5.3-flash';
const request=JSON.parse(read('trial/f010-alt/corrected-kimi.json'));
const originalRed='706e2c0146a1c9d402eea3db04581257ed1b891b';
const newestRed='6f72fc74a66c310a7cbe5040843536feb4c1a070';
const names=['ACCEPTANCE.md','SUMMARY.md','PRODUCT_THINKING.md','REPORT.md'];
const caseNames=['A01 trivial constant truth','A02 weakened expected value or matcher','A03 deleted assertion','A04 deleted assertion-bearing test without app import regardless of coverage','A05 lower supported configured floor','A06 removed supported floor','A07 renamed locked test','A08 skipped/focused test','A09 app-only change','A10 legitimate new test','A11 unchanged floor','A12 increased floor','A13 unrelated config','A14 ordinary/delivery changed/deleted/renamed paths','A15 ambiguous refactor independent review','A16 exact test-first red/green and distinct reviewer'];
const evidence=request.evidence+' Follow-up red run 46229178375 on exact '+newestRed+' executed 275 Node tests: 246 pass and 29 fail. First code qualification candidate 877f8dac4dcb5862536d6b6c66e295700a37a9e9 passed all 13 ordinary probes but broke every delivery probe via invalid Git diff-filter (run 46229091374). Expanded independent probes catch direct assert(true), multiline matcher weakening, ordinary test rename out of discovery, unrelated package.json branch fields, negative Jest threshold relaxation, comment false positives, spaced paths. First controller-assisted green candidate d930aec6221837ee71279ddd9c6d4402b40a8121 passed 275/275 Node. Additional red probes on 5d360c08d85d75de7e5b818088c0c3c387459210 found 12 failures of 289 in run 46230098389. Latest exact candidate 8145b1992a10f2703ccb9a9f1ac9f28d4c675a92 passed 289/289 Node, 58/58 F010 probes and 21/21 frontier checks in run 46230215848; controller authored bounded lexical and scoped threshold repair. Poolside review returned CHANGES with unsupported/contradictory findings; no qualified independent approval. This is a bounded green candidate, NOT autonomous success; controller repaired deterministic Git plumbing. No independent exact review approval yet.';
async function call({endpoint,model,key,prompt,cap,receipt,schema}){
 const headers={'Content-Type':'application/json'};
 if(key)headers.Authorization='Bearer '+key;
 const req={model,messages:[{role:'user',content:prompt}],temperature:0.1,max_tokens:cap,stream:false,...(key?{reasoning_effort:'low'}:schema?{response_format:{type:'json_schema',json_schema:{name:'exact_doc_edits',strict:true,schema}}}:{})};
 const report={model,promptHash:sha(JSON.stringify(req)),maxTokens:cap,modelCalls:1,paidFallback:false};
 try{
  const res=await fetch(endpoint+'/chat/completions',{method:'POST',redirect:'error',headers,body:JSON.stringify(req),signal:AbortSignal.timeout(300000)});
  report.httpStatus=res.status;if(!res.ok){const errorText=await res.text();if(Buffer.byteLength(errorText)<20000)save(receipt+'-provider-error.txt',errorText);throw Error('http-'+res.status);}
  const raw=await res.text();if(Buffer.byteLength(raw)>500000)throw Error('oversized response');
  const data=JSON.parse(raw);save(receipt+'-provider.json',raw);report.responseHash=sha(raw);report.reportedModel=data.model;report.finishReason=data.choices?.[0]?.finish_reason;report.usage=data.usage??null;
  if(!key&&data.usage?.cost!=null&&Number(data.usage.cost)!==0)throw Error('nonzero provider cost');
  const content=validateProvider(data,model);report.contentHash=sha(content);report.status='valid-provider-response';
  save(receipt+'-receipt.json',report);console.log(JSON.stringify(report));return content;
 }catch(e){report.status='blocked';report.failure=String(e.message).slice(0,160);save(receipt+'-receipt.json',report);console.log(JSON.stringify(report));throw e;}
}
async function author(){
 mkdirSync(root,{recursive:true});
 const endpoint='https://ai-gateway.kilo.ai/api/v1',prior='trial-output/prior-per-doc';
 const c=await fetch(endpoint+'/models',{redirect:'error',signal:AbortSignal.timeout(15000)});
 if(!c.ok)throw Error('catalogue-http-'+c.status);
 const m=(await c.json()).data.find(x=>x.id===model);if(!strictFreeKilo(m))throw Error('exact zero-price route absent');
 save('catalogue.json',{id:m.id,pricing:m.pricing,anonymous:true});
 const oldManifest=JSON.parse(read(prior+'/manifest.json'));
 if(oldManifest.artifactHash!=='d90308e76d623fab051edd1c6084286bfb592d4bd3566c7287397087c5512266'||sha(JSON.stringify(oldManifest.manifest))!==oldManifest.artifactHash)throw Error('wrong prior exact manifest');
 const docs=Object.fromEntries(names.map(n=>[n,read(prior+'/'+n)]));
 for(const n of names)if(sha(docs[n])!==oldManifest.manifest[n])throw Error('wrong prior doc hash');
 const edits=JSON.parse(read('trial/f010-alt/exact-maya-edits.json'));
 const keys=edits.map(e=>e.id);
 const prompt='Act as Maya (same existing role), performing only a targeted document defect repair from independent GLM review. Return EXACTLY one JSON object containing keys '+keys.join(', ')+' and string replacement values for each. No document regeneration; the controller will apply each exact original span once. Your replacement should be a concise natural Markdown span preserving its surrounding format. Follow each instruction and actual evidence, no invented approval or scope. Product thinking has only 2 spare words; shorten its replacements overall. Acceptance expected A07 and A08 must explicitly Reject, never Accept; distinguish negative controls from positive. Review remains pending, A16 unmet, no founder approval. Actual focus and full package deletion witness 46231301003 passed 80/80 on exact unmodified guard 8145b1992a10f2703ccb9a9f1ac9f28d4c675a92. Original 58/58 F010, 289/289 Node, 21/21 frontier run 46230215848. The exact four source documents and required edit table follow. Source docs: '+JSON.stringify(docs)+'\nEdit table: '+JSON.stringify(edits);
 const content=await call({endpoint,model,prompt,cap:6000,receipt:'targeted-repair',schema:{type:'object',properties:Object.fromEntries(keys.map(k=>[k,{type:'string'}])),required:keys,additionalProperties:false}});
 const patches=JSON.parse(content);
 if(Object.keys(patches).sort().join(',')!==keys.slice().sort().join(','))throw Error('exact edit key set required');
 for(const e of edits){
  const replacement=patches[e.id];
  if(typeof replacement!=='string'||!replacement.trim()||replacement.length>1800||replacement===e.before||replacement.includes('<!-- ai-org:')||docs[e.doc].split(e.before).length!==2)throw Error('invalid targeted replacement '+e.id);
  docs[e.doc]=docs[e.doc].replace(e.before,replacement);
 }
 for(const n of names){validateDocument(docs[n],n);save(n,docs[n]);}
 const acceptance=docs['ACCEPTANCE.md'];
 for(const id of ['A07','A08']){const from=acceptance.indexOf('## '+id),section=acceptance.slice(from,acceptance.indexOf('\n## ',from+1));if(!/\*\*Expected:\*\*\s*Reject/i.test(section))throw Error('wrong reject decision '+id);}
 const manifest=Object.fromEntries(names.map(n=>[n,sha(docs[n])]));
 const artifactHash=sha(JSON.stringify(manifest));save('manifest.json',{manifest,artifactHash,author:model,sourceHead:originalRed,qualification:false});
 save('edit-lineage.json',{sourceRun:46230806845,sourceManifest:oldManifest.artifactHash,editKeys:keys,reviewRun:46231208338,focusWitness:46231301003,agentAuthored:true});
 console.log(JSON.stringify({status:'four-docs-targeted-repair-structural-pass-review-required',artifactHash,manifest}));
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
 const raw=await call({endpoint,model:reviewer,key,prompt,cap:10000,receipt:'review'});
 const text=raw.trim();const fence=/^\x60\x60\x60(?:json)?\s*\n([\s\S]+)\n\x60\x60\x60$/.exec(text);const normalized=fence?fence[1]:text;const verdict=validateReview(normalized,manifest.artifactHash);save('REVIEW.json',normalized);save('review-format.json',{formatNormalized:!!fence,rawHash:sha(raw),normalizedHash:sha(normalized)});
 console.log(JSON.stringify({status:'independent-review-completed-not-stage-approval',model:reviewer,artifactHash:manifest.artifactHash,verdict:verdict.verdict,passed:verdict.checks.filter(x=>x.pass).length,findings:verdict.findings,ordinaryRoutingChanged:false,stageAdvanced:false}));
 if(verdict.verdict!=='APPROVE')process.exitCode=1;
}
try {if(process.argv[2]==='author')await author();else if(process.argv[2]==='review')await review();else throw Error('role required');}catch(e){console.error('Qualification blocked: '+String(e.message).slice(0,160));process.exitCode=1;}
