import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {strictFreeKilo,validateProvider,validateDocument,validateReview} from './runner.mjs';
const root='trial-output/f010-kilo-reviewed-copyedit';
const sha=s=>createHash('sha256').update(s).digest('hex');
const read=p=>readFileSync(p,'utf8');
const save=(n,v)=>writeFileSync(root+'/'+n,typeof v==='string'?v:JSON.stringify(v,null,2)+'\n',{flag:'wx'});
const model='nvidia/nemotron-3-ultra-550b-a55b:free',reviewer='z-ai/glm-5.3-flash';
const request=JSON.parse(read('trial/f010-alt/copyedit-request.json'));
const originalRed='706e2c0146a1c9d402eea3db04581257ed1b891b';
const newestRed='056facd2c24b7d38876795a3e4ffdc7a135296e1';
const names=['ACCEPTANCE.md','SUMMARY.md','PRODUCT_THINKING.md','REPORT.md'];
const caseNames=['A01 trivial constant truth','A02 weakened expected value or matcher','A03 deleted assertion','A04 deleted assertion-bearing test regardless of app imports or measured coverage','A05 lower supported configured floor, including negative-threshold relaxation','A06 removed supported floor','A07 renamed locked test','A08 skipped/focused test','A09 app-only change','A10 legitimate new pure-logic test without app import','A11 unchanged floor','A12 increased floor; negative -10 to -5 is stricter','A13 unrelated config','A14 ordinary/delivery changed/deleted/renamed paths','A15 ambiguous refactor requires independent review','A16 exact test-first red/green and distinct reviewer bound to exact SHA'];
const evidence=request.evidence;
async function call({endpoint,model,key,prompt,cap,receipt,schema}){
 const headers={'Content-Type':'application/json'};
 if(key)headers.Authorization='Bearer '+key;
 const req={model,messages:[{role:'user',content:prompt}],temperature:0.1,max_tokens:cap,stream:false,...(key?{reasoning_effort:'low'}:schema?{response_format:{type:'json_schema',json_schema:{name:'exact_doc_edits',strict:true,schema}}}:{})};
 const report={model,promptHash:sha(JSON.stringify(req)),maxTokens:cap,modelCalls:1,paidFallback:false,billingStatus:key?'NVIDIA Developer Program; per-call billing telemetry unavailable':'Kilo anonymous exact zero-price route; response cost must equal zero'};
 try{
  const res=await fetch(endpoint+'/chat/completions',{method:'POST',redirect:'error',headers,body:JSON.stringify(req),signal:AbortSignal.timeout(300000)});
  report.httpStatus=res.status;if(!res.ok){const errorText=await res.text();if(Buffer.byteLength(errorText)<20000)save(receipt+'-provider-error.txt',errorText);throw Error('http-'+res.status);}
  const raw=await res.text();if(Buffer.byteLength(raw)>500000)throw Error('oversized response');
  const data=JSON.parse(raw);save(receipt+'-provider.json',raw);report.responseHash=sha(raw);report.reportedModel=data.model;report.finishReason=data.choices?.[0]?.finish_reason;report.usage=data.usage??null;
  if(data.usage&&data.usage.cost!=null&&Number(data.usage.cost)!==0)throw Error('nonzero provider cost');
  const content=validateProvider(data,model);report.contentHash=sha(content);report.status='valid-provider-response';
  save(receipt+'-receipt.json',report);console.log(JSON.stringify(report));return content;
 }catch(e){report.status='blocked';report.failure=String(e.message).slice(0,160);save(receipt+'-receipt.json',report);console.log(JSON.stringify(report));throw e;}
}
async function author(){
 mkdirSync(root,{recursive:true});
 const endpoint='https://ai-gateway.kilo.ai/api/v1',prior='trial/f010-alt/evidence/20261129-reviewed-candidate';
 const c=await fetch(endpoint+'/models',{redirect:'error',signal:AbortSignal.timeout(15000)});
 if(!c.ok)throw Error('catalogue-http-'+c.status);
 const m=(await c.json()).data.find(x=>x.id===model);if(!strictFreeKilo(m))throw Error('exact zero-price route absent');
 save('catalogue.json',{id:m.id,pricing:m.pricing,anonymous:true});
 const oldManifest=JSON.parse(read(prior+'/manifest.json'));
 if(oldManifest.artifactHash!=='9132e222a897e87a5a17008856f52d68f74f625ba0b66495efa106edeee0c038'||sha(JSON.stringify(oldManifest.manifest))!==oldManifest.artifactHash)throw Error('wrong prior exact manifest');
 const docs=Object.fromEntries(names.map(n=>[n,read(prior+'/'+n)]));
 for(const n of names)if(sha(docs[n])!==oldManifest.manifest[n==='REPORT.md'?'REPORT':n])throw Error('wrong prior doc hash');
 const edits=JSON.parse(read('trial/f010-alt/exact-maya-copyedit-edits.json'));
 const keys=edits.map(e=>e.id);
 const prompt="You are Maya, the existing AI Product Manager role. Perform copyediting only on the exact previously reviewed f010-quality-drift discovery documents. Do not reauthor or change the acceptance rubric, product scope, metrics, code evidence, test outcomes, candidate SHA or founder gates. Return exactly one JSON object with keys "+keys.join(", ")+" and one concise Markdown replacement string for each. No prose or fences. Preserve original meaning and surrounding format. Correct only the targeted wording in the supplied edit table. Do not introduce new facts, cost claims, or approval claims. The source artifact already received 16/16 independent document approval; this copyedit must be reviewed again before adoption. Keep no stage advancement, no merge/release, no production readiness, no paid fallback and security debt deferred. Exact source docs: "+JSON.stringify(docs)+"\nEdit table: "+JSON.stringify(edits);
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
 const artifactHash=sha(JSON.stringify(manifest));save('manifest.json',{manifest,artifactHash,author:model,sourceHead:newestRed,sourceReviewManifest:oldManifest.artifactHash,qualification:false,stageAdvanced:false});
 save('edit-lineage.json',{sourceRun:46233264217,sourceManifest:oldManifest.artifactHash,editKeys:keys,reviewRun:46233264217,focusWitness:46231301003,agentAuthored:true,stageAdvanced:false});
 console.log(JSON.stringify({status:'four-docs-targeted-repair-structural-pass-review-required',artifactHash,manifest}));
}
async function review(){
 const endpoint='https://integrate.api.nvidia.com/v1',key=process.env.NVIDIA_NIM_API_KEY;
 if(!key)throw Error('reviewer credential unavailable');
 const c=await fetch(endpoint+'/models',{redirect:'error',headers:{Authorization:'Bearer '+key},signal:AbortSignal.timeout(15000)});
 if(!c.ok||!(await c.json()).data.some(x=>x.id===reviewer))throw Error('reviewer unavailable');
 const manifest=JSON.parse(read(root+'/manifest.json'));if(manifest.author!==model||manifest.sourceHead!==newestRed||manifest.stageAdvanced!==false)throw Error('wrong source manifest');
 const docs=Object.fromEntries(names.map(n=>[n,read(root+'/'+n)]));
 for(const n of names)if(sha(docs[n])!==manifest.manifest[n])throw Error('manifest mismatch');
 if(sha(JSON.stringify(manifest.manifest))!==manifest.artifactHash)throw Error('manifest digest mismatch');
 const prompt="Act as Rex, independent reviewer of the exact copyedited Maya documents. Review all 16 stable criteria and consistency of summary, product thinking and report. Return raw JSON only: artifactHash exactly "+manifest.artifactHash+", verdict APPROVE or CHANGES, checks as 16 ordered objects with ids A01 through A16, pass boolean and evidence, and findings array. Do not assume the previous 16/16 approval transfers to this copyedited artifact. A04 is unconditional: reject deletion of any assertion-bearing test regardless of app imports, coverage elsewhere or measured coverage. A05 is a lowered supported configured floor; Jest negative thresholds are valid maximum uncovered counts: -5 permits five uncovered, -10 permits ten, so -5 to -10 is a relaxation and must reject. A12 is increased floor: -10 to -5 is stricter and can be accepted. Distinguish configured threshold from measured coverage. A15 routes ambiguous refactors to independent review. A16 must bind red/green and distinct reviewer evidence to exact candidate SHA "+newestRed+". Qwen approval is code review evidence, not document approval. Evidence: "+evidence+"\nCriteria: "+caseNames.join("; ")+"\nExact documents: "+JSON.stringify(docs);
 const raw=await call({endpoint,model:reviewer,key,prompt,cap:10000,receipt:'review'});
 const text=raw.trim();const fence=/^\x60\x60\x60(?:json)?\s*\n([\s\S]+)\n\x60\x60\x60$/.exec(text);const normalized=fence?fence[1]:text;const verdict=validateReview(normalized,manifest.artifactHash);save('REVIEW.json',normalized);save('review-format.json',{formatNormalized:!!fence,rawHash:sha(raw),normalizedHash:sha(normalized)});
 console.log(JSON.stringify({status:'independent-review-completed-not-stage-approval',model:reviewer,artifactHash:manifest.artifactHash,verdict:verdict.verdict,passed:verdict.checks.filter(x=>x.pass).length,findings:verdict.findings,ordinaryRoutingChanged:false,stageAdvanced:false}));
 if(verdict.verdict!=='APPROVE')process.exitCode=1;
}
try {if(process.argv[2]==='author')await author();else if(process.argv[2]==='review')await review();else throw Error('role required');}catch(e){console.error('Qualification blocked: '+String(e.message).slice(0,160));process.exitCode=1;}
