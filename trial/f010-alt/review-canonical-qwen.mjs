import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {validateProvider} from './runner.mjs';
const exactCommit='8145b1992a10f2703ccb9a9f1ac9f28d4c675a92',model='qwen/qwen3.8-27b',endpoint='https://api.groq.com/openai/v1';
const out='trial-output/f010-canonical-qwen-review';
const sha=s=>createHash('sha256').update(s).digest('hex');
const read=p=>readFileSync('source/'+p,'utf8');
const save=(n,v)=>writeFileSync(out+'/'+n,typeof v==='string'?v:JSON.stringify(v,null,2)+'\n',{flag:'wx'});
mkdirSync(out,{recursive:true});
const report={scope:'supervised independent code-review qualification',exactCommit,qualityRun:46230215848,redRun:46230098389,model,authorModel:'nvidia/nemotron-3-ultra-550b-a55b:free',controllerAssisted:true,modelCalls:0,paidFallback:false,stageAdvanced:false,productionReady:false};
try {
 if(execFileSync('git',['-C','source','rev-parse','HEAD'],{encoding:'utf8'}).trim()!==exactCommit)throw Error('wrong checkout');
 const key=process.env.GROQ_API_KEY;if(!key)throw Error('approved Groq reviewer credential unavailable');
 const catalog=await fetch(endpoint+'/models',{redirect:'error',headers:{Authorization:'Bearer '+key},signal:AbortSignal.timeout(15000)});
 if(!catalog.ok||!(await catalog.json()).data.some(x=>x.id===model))throw Error('independent reviewer unavailable');
 const code=read('scripts/contract-lock.mjs'),tests=read('tests/contract-lock.test.mjs'),codeHash=sha(code),testsHash=sha(tests);
 report.codeHash=codeHash;report.testsHash=testsHash;
 const prompt='Act as Rex, independent code reviewer, in a supervised evaluation. Review exact candidate '+exactCommit+' guard SHA256 '+codeHash+' and tests SHA256 '+testsHash+'. Hosted run 46230215848: 289/289 Node tests, 21/21 frontier checks, 58 independent real Git fixture probes, zero failures. Earlier exact red run 46230098389: 12 failed of 289. Model authored multiple candidate patches, controller corrected Git/path plumbing. Separate exact guard witness 46231301003 passed 80/80 including full package deletion and focus in both delivery and ordinary modes. These are test facts, not proof of general correctness. Prior reviewer produced contradictions: negative floors -5 to -10 rejection and -10 to -5 acceptance are BOTH observed green, unrelated custom.branches is outside jest.coverageThreshold (positive control), both PR fixture modes set BASE_REF directly and need no origin remote, locked-test rename, spacing and comments tested. Do not dispute these actual outcomes without a concrete untested reproduction; find material genuine residual problems rather than inventing them. No auto-approval. Find material defects in assertion weakening/deletion (multiline, comments, quoted strings, nesting, aliases, matcher chains), supported configured Jest thresholds (scope/key, negative thresholds and merge base), deleted/renamed tests, compatibility and no regression on valid tests. Do not demand out-of-scope broad framework support; reject silent false accepts or unreasonable false positives, semantic certainty, fail-open errors, or weak evidence. No security remediation, release, merge or approval claims. Output raw JSON (no fences), exact fields commit, codeHash, testsHash, verdict (APPROVE or CHANGES), findings (array of objects severity BLOCKER/MAJOR/MINOR, location, observation, reproduction, repair). Cite exact code evidence, max 3 findings. APPROVE only if no material issue. Role: '+read('org/agents/rex-reviewer.md')+'\nCode:\n'+code+'\nTests:\n'+tests;
 const req={model,messages:[{role:'user',content:prompt}],max_completion_tokens:6000,temperature:0.15,stream:false};
 report.promptHash=sha(JSON.stringify(req));report.modelCalls=1;
 const res=await fetch(endpoint+'/chat/completions',{method:'POST',redirect:'error',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify(req),signal:AbortSignal.timeout(180000)});
 report.httpStatus=res.status;if(!res.ok){const message=await res.text();if(Buffer.byteLength(message)<20000)save('provider-error.txt',message);throw Error('http-'+res.status);}
 const raw=await res.text();if(Buffer.byteLength(raw)>400000)throw Error('oversized response');const data=JSON.parse(raw);save('provider.json',raw);
 report.responseHash=sha(raw);report.reportedModel=data.model;report.finishReason=data.choices?.[0]?.finish_reason;report.usage=data.usage??null;
 const content=validateProvider(data,model);let json=content.trim();const fence=/^\x60\x60\x60(?:json)?\s*\n([\s\S]+)\n\x60\x60\x60$/.exec(json);if(fence){json=fence[1];report.formatNormalization='single fenced JSON object, raw receipt retained';}const v=JSON.parse(json);
 if(Object.keys(v).sort().join(',')!=='codeHash,commit,findings,testsHash,verdict'||v.commit!==exactCommit||v.codeHash!==codeHash||v.testsHash!==testsHash||!['APPROVE','CHANGES'].includes(v.verdict)||!Array.isArray(v.findings)||v.findings.length>8)throw Error('invalid exact review verdict');
 for(const f of v.findings)if(!['BLOCKER','MAJOR','MINOR'].includes(f.severity)||!['location','observation','reproduction','repair'].every(k=>typeof f[k]==='string'&&f[k].trim()&&f[k].length<1800))throw Error('invalid finding');
 if(v.verdict==='APPROVE'&&v.findings.some(x=>x.severity!=='MINOR')||v.verdict==='CHANGES'&&!v.findings.length)throw Error('contradictory verdict');
 save('review.json',json);report.status='independent-review-completed';report.verdict=v.verdict;report.findings=v.findings;report.reviewHash=sha(content);
}catch(e){report.status='blocked';report.failure=String(e.message).slice(0,160);}
save('report.json',report);console.log(JSON.stringify(report));if(report.status!=='independent-review-completed'||report.verdict!=='APPROVE')process.exitCode=1;
