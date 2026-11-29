import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {strictFreeKilo,validateProvider,validateDocument,validateReview} from './runner.mjs';
const root='trial-output/f010-final-candidate-docs';
const sha=s=>createHash('sha256').update(s).digest('hex');
const read=p=>readFileSync(p,'utf8');
const save=(n,v)=>writeFileSync(root+'/'+n,typeof v==='string'?v:JSON.stringify(v,null,2)+'\n',{flag:'wx'});
const model='nvidia/nemotron-3-ultra-550b-a55b:free',reviewer='qwen/qwen3.8-27b';
const request=JSON.parse(read('trial/f010-alt/corrected-kimi.json'));
const originalRed='706e2c0146a1c9d402eea3db04581257ed1b891b';
const newestRed='6f72fc74a66c310a7cbe5040843536feb4c1a070';
const names=['ACCEPTANCE.md','SUMMARY.md','PRODUCT_THINKING.md','REPORT.md'];
const caseNames=['A01 trivial constant truth','A02 weakened expected value or matcher','A03 deleted assertion','A04 deleted assertion-bearing test without app import regardless of coverage','A05 lower supported configured floor','A06 removed supported floor','A07 renamed locked test','A08 skipped/focused test','A09 app-only change','A10 legitimate new test','A11 unchanged floor','A12 increased floor','A13 unrelated config','A14 ordinary/delivery changed/deleted/renamed paths','A15 ambiguous refactor independent review','A16 exact test-first red/green and distinct reviewer'];
const evidence="Original red 46227347358 head 706e2c0146a1c9d402eea3db04581257ed1b891b (12 false accepts). Earlier 289/289 candidate 8145b1992a10f2703ccb9a9f1ac9f28d4c675a92. Independent Qwen review 46232349610 found plausible regex issue and incorrect negative-threshold interpretation. Correct Jest negative threshold is max uncovered count; -5 allows five, -10 allows ten. Real regex red 46232449105 (four failures of 299); Kilo actual repair 46232576145 targeted 86/86, full green 46232660474 299/299. Controller property-context red 46232751962 four fails of 309; controller deterministic fix. Latest exact candidate 056facd2c24b7d38876795a3e4ffdc7a135296e1 run 46232907216: 309/309 Node, 78/78 F010 Git fixtures, 21/21 frontier, 12/12 Python, focus and package deletion now committed. Independent Qwen APPROVE 46232984796, code SHA256 790be95430a8a09d302ac95d2ba7ffb0fd18c670689b0852d4afa5f205d0543e test SHA256 2ec22238061d3c14f9f4c8433d1a3714b3602fc88acd0fb562b453530c5213be. Actual bounded code approval not autonomous first-class workflow, route qualification, or release. Controller assistance disclosed. All routes unchanged; no stage advance or merge.";
async function call({endpoint,model,key,prompt,cap,receipt,schema}){
 const headers={'Content-Type':'application/json'};
 if(key)headers.Authorization='Bearer '+key;
 const req={model,messages:[{role:'user',content:prompt}],temperature:0.1,stream:false,...(key?{max_completion_tokens:cap,reasoning_effort:'none',reasoning_format:'hidden',response_format:{type:'json_object'}}:schema?{max_tokens:cap,response_format:{type:'json_schema',json_schema:{name:'exact_doc_edits',strict:true,schema}}}:{})};
 const report={model,promptHash:sha(JSON.stringify(req)),maxTokens:cap,modelCalls:1,paidFallback:false};
 try{
  const res=await fetch(endpoint+'/chat/completions',{method:'POST',redirect:'error',headers,body:JSON.stringify(req),signal:AbortSignal.timeout(300000)});
  report.httpStatus=res.status;if(!res.ok){const errorText=await res.text();if(Buffer.byteLength(errorText)<20000)save(receipt+'-provider-error.txt',errorText);throw Error('http-'+res.status);}
  const raw=await res.text();if(Buffer.byteLength(raw)>500000)throw Error('oversized response');
  const data=JSON.parse(raw);save(receipt+'-provider.json',raw);report.responseHash=sha(raw);report.reportedModel=data.model;report.finishReason=data.choices?.[0]?.finish_reason;report.usage=data.usage??null;
  if(!key&&(data.usage?.cost==null||Number(data.usage.cost)!==0))throw Error('nonzero provider cost');
  const content=validateProvider(data,model);report.contentHash=sha(content);report.status='valid-provider-response';
  save(receipt+'-receipt.json',report);console.log(JSON.stringify(report));return content;
 }catch(e){report.status='blocked';report.failure=String(e.message).slice(0,160);save(receipt+'-receipt.json',report);console.log(JSON.stringify(report));throw e;}
}
async function author(){
 mkdirSync(root,{recursive:true});
 const endpoint='https://ai-gateway.kilo.ai/api/v1',prior='trial/f010-alt/evidence/20261129-repaired-discovery';
 const c=await fetch(endpoint+'/models',{redirect:'error',signal:AbortSignal.timeout(15000)});
 if(!c.ok)throw Error('catalogue-http-'+c.status);
 const m=(await c.json()).data.find(x=>x.id===model);if(!strictFreeKilo(m))throw Error('exact zero-price route absent');
 save('catalogue.json',{id:m.id,pricing:m.pricing,anonymous:true});
 const oldManifest=JSON.parse(read(prior+'/manifest.json'));
 if(oldManifest.artifactHash!=='3824bd27fd1a03a3d55eb1d2fc2a4b354d88dd73a4bc10c5de24399d5b2131ad'||sha(JSON.stringify(oldManifest.manifest))!==oldManifest.artifactHash)throw Error('wrong prior exact manifest');
 const docs=Object.fromEntries(names.map(n=>[n,read(prior+'/'+n)]));
 for(const n of names)if(sha(docs[n])!==oldManifest.manifest[n])throw Error('wrong prior doc hash');
 const evidenceMap=[["8145b1992a10f2703ccb9a9f1ac9f28d4c675a92","056facd2c24b7d38876795a3e4ffdc7a135296e1"],["46230215848","46232907216"],["289/289","309/309"],["58/58","78/78"],["289 Node","309 Node"],["58 F010","78 F010"],["| 58 | 58 |","| 78 | 78 |"]];
 for(const n of names)for(const [oldValue,newValue] of evidenceMap)docs[n]=docs[n].split(oldValue).join(newValue);
 const edits=JSON.parse(read('trial/f010-alt/exact-maya-final-edits.json'));
 const keys=edits.map(e=>e.id);
 const prompt='Act as existing Maya role on a supervised qualification. Reconcile exact approved bounded code candidate evidence with prior four-doc CHANGES review. Return EXACTLY JSON keys '+keys.join(', ')+' as string Markdown replacements for the precise spans. Keep all four documents within existing word limits; shorten particularly Product Thinking and Report. Do not invent evidence. Actual independent Qwen APPROVE is code review only, not stage or route approval. Preserve A07/A08 reject and all original criteria. Static limitations and controller work must remain visible. Evidence: '+evidence+'\nCurrent exact docs after deterministic factual identifier substitution: '+JSON.stringify(docs)+'\nEdit table: '+JSON.stringify(edits);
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
 for(const n of names)if(!docs[n].includes('46232984796'))throw Error('missing exact code review reference '+n);
 const manifest=Object.fromEntries(names.map(n=>[n,sha(docs[n])]));
 const artifactHash=sha(JSON.stringify(manifest));save('manifest.json',{manifest,artifactHash,author:model,sourceHead:originalRed,qualification:false});
 save('edit-lineage.json',{sourceRun:46231438348,sourceManifest:oldManifest.artifactHash,editKeys:keys,reviewRun:46232984796,focusWitness:46232907216,agentAuthored:true});
 console.log(JSON.stringify({status:'four-docs-targeted-repair-structural-pass-review-required',artifactHash,manifest}));
}
async function review(){
 const endpoint='https://api.groq.com/openai/v1',key=process.env.GROQ_API_KEY;
 if(!key)throw Error('reviewer credential unavailable');
 const c=await fetch(endpoint+'/models',{redirect:'error',headers:{Authorization:'Bearer '+key},signal:AbortSignal.timeout(15000)});
 if(!c.ok||!(await c.json()).data.some(x=>x.id===reviewer))throw Error('reviewer unavailable');
 const manifest=JSON.parse(read(root+'/manifest.json'));if(manifest.author!==model||manifest.sourceHead!==originalRed)throw Error('wrong source manifest');
 const docs=Object.fromEntries(names.map(n=>[n,read(root+'/'+n)]));
 for(const n of names)if(sha(docs[n])!==manifest.manifest[n])throw Error('manifest mismatch');
 if(sha(JSON.stringify(manifest.manifest))!==manifest.artifactHash)throw Error('manifest digest mismatch');
 const prompt='Act as Rex, independent reviewer. Assess the exact Maya documents below against their task. Verify every criterion has observable setup/change, expected decision, and evidence, scope, meaningful negatives, positives, exact red head, accurate verified green testing, ambiguities sent to review. Distinguish static configured thresholds from observed coverage. Check the summary, product thinking and report for consistency and real tradeoffs; no invented evidence, guard bypass or production readiness. A16 now has actual bounded exact candidate code approval; do not confuse it with workflow or route approval. Evaluate exact current evidence, not stale documents.. Return raw JSON only: keys artifactHash (exact '+manifest.artifactHash+'), verdict (APPROVE or CHANGES), checks (16 ordered objects with id A01..A16, pass boolean, evidence exact quotation or missing requirement), findings (material issues, empty only when truly approved). Task: '+request.task+'\nEvidence: '+evidence+'\nCriteria: '+caseNames.join('; ')+'\nAuthor docs: '+JSON.stringify(docs);
 const raw=await call({endpoint,model:reviewer,key,prompt,cap:2600,receipt:'review'});
 const text=raw.trim();const fence=/^\x60\x60\x60(?:json)?\s*\n([\s\S]+)\n\x60\x60\x60$/.exec(text);const normalized=fence?fence[1]:text;const verdict=validateReview(normalized,manifest.artifactHash);save('REVIEW.json',normalized);save('review-format.json',{formatNormalized:!!fence,rawHash:sha(raw),normalizedHash:sha(normalized)});
 console.log(JSON.stringify({status:'independent-review-completed-not-stage-approval',model:reviewer,artifactHash:manifest.artifactHash,verdict:verdict.verdict,passed:verdict.checks.filter(x=>x.pass).length,findings:verdict.findings,ordinaryRoutingChanged:false,stageAdvanced:false}));
 if(verdict.verdict!=='APPROVE')process.exitCode=1;
}
try {if(process.argv[2]==='author')await author();else if(process.argv[2]==='review')await review();else throw Error('role required');}catch(e){console.error('Qualification blocked: '+String(e.message).slice(0,160));process.exitCode=1;}
