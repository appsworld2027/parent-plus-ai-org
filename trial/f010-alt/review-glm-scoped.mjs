import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {validateProvider} from './runner.mjs';
const exactCommit='8145b1992a10f2703ccb9a9f1ac9f28d4c675a92', model='z-ai/glm-5.3-flash';
const section=process.argv[2],scopeMap={assertions:[[19,31],[33,165],[205,253]],thresholds:[[167,203],[205,253],[307,396]],git:[[14,31],[200,277],[307,397]]};
const out='trial-output/f010-glm-scoped-'+section,sha=s=>createHash('sha256').update(s).digest('hex');
const save=(name,data)=>writeFileSync(out+'/'+name,typeof data==='string'?data:JSON.stringify(data,null,2)+'\n',{flag:'wx'});
mkdirSync(out,{recursive:true});
const report={exactCommit,section,model,paidFallback:false,controllerAssisted:true,stageAdvanced:false,scope:'partial independent code review; not lifecycle or production approval',sourceRun:46230215848,focusWitness:46231301003};
try {
 if(!Object.hasOwn(scopeMap,section)||execFileSync('git',['-C','source','rev-parse','HEAD'],{encoding:'utf8'}).trim()!==exactCommit)throw Error('incorrect scope or checkout');
 const code=readFileSync('source/scripts/contract-lock.mjs','utf8'),tests=readFileSync('source/tests/contract-lock.test.mjs','utf8');
 report.codeHash=sha(code);report.testsHash=sha(tests);
 if(report.codeHash!=='1cee3527f7ec398505f5d2f5c0bffed4e1151bee911b954cdcdabde89acb05d9'||report.testsHash!=='7ae3e3b15deed8afc8bbb165f3f98fc436179a883a74136a72b923420146db17')throw Error('hash mismatch');
 const lines=code.split('\n'), excerpt=scopeMap[section].map(([a,b])=>lines.slice(a-1,b).map((s,i)=>(a+i)+': '+s).join('\n')).join('\n---\n');
 report.excerptHash=sha(excerpt);
 const requirements={assertions:'Detect weakened or removed recognized direct assert and expect assertions, whitespace/comments/multiline, matcher chains, ordinary non-test code unaffected. This is a bounded lexical heuristic, not semantic or universal AST analysis; report concrete false negatives or false positives inside declared scope.',thresholds:'Detect lowered or deleted explicit package.json jest.coverageThreshold metrics globally or scoped, negative maximum uncovered counts, unit switches, package deletion. Unrelated custom properties are outside scope. Report concrete in-scope regressions.',git:'Exact NUL-delimited paths. Detect locked test moves/deletion in delivery and normal PRs; ordinary app code passes; merge base and contract drift are checked; no skipped/focused tests. Report concrete material defects in Git plumbing or fail-open paths.'};
 const prompt='Independent Rex reviewer. Review only '+section+' for commit '+exactCommit+'; excerpt SHA '+report.excerptHash+'. '+requirements[section]+' Actual hosted evidence: exact guard has 289/289 Node tests, 58/58 real Git probes; distinct witness 80/80 contract-lock tests including full package deletion and focus both PR modes. Negative floors -5 to -10 reject, -10 to -5 accept. BASE_REF set directly by fixture; no origin remote needed. Do not contradict observed cases without a new concrete reproduction. Do not assume all behavior is correct just because tests pass. Identify at most TWO highest-impact material in-scope issues with exact line and smallest reproducible mutation. Use no tools. Return ONLY JSON {"section":"'+section+'","excerptHash":"'+report.excerptHash+'","verdict":"APPROVE or CHANGES","findings":[{"severity":"BLOCKER or MAJOR or MINOR","line":123,"observation":"...","reproduction":"...","repair":"..."}]}. APPROVE if and only if no material issue in excerpt. Concise findings, no general advice. Selected exact source lines:\n'+excerpt;
 const key=process.env.NVIDIA_NIM_API_KEY;if(!key)throw Error('developer credential unavailable');
 const req={model,messages:[{role:'user',content:prompt}],temperature:0.1,max_tokens:6500,reasoning_effort:'low',stream:false};report.promptHash=sha(JSON.stringify(req));report.modelCalls=1;
 const res=await fetch('https://integrate.api.nvidia.com/v1/chat/completions',{method:'POST',redirect:'error',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify(req),signal:AbortSignal.timeout(210000)});
 report.httpStatus=res.status;if(!res.ok){const err=await res.text();if(err.length<20000)save('provider-error.txt',err);throw Error('http-'+res.status);}
 const raw=await res.text();if(raw.length>400000)throw Error('oversized response');save('provider.json',raw);const data=JSON.parse(raw);
 report.responseHash=sha(raw);report.reportedModel=data.model;report.finishReason=data.choices?.[0]?.finish_reason;report.usage=data.usage??null;
 const content=validateProvider(data,model);let json=content.trim();const fence=/^\x60\x60\x60(?:json)?\s*\n([\s\S]+)\n\x60\x60\x60$/.exec(json);if(fence){json=fence[1];report.formatNormalization='single JSON fence';}
 const v=JSON.parse(json);if(Object.keys(v).sort().join(',')!=='excerptHash,findings,section,verdict'||v.section!==section||v.excerptHash!==report.excerptHash||!['APPROVE','CHANGES'].includes(v.verdict)||!Array.isArray(v.findings)||v.findings.length>2)throw Error('invalid review schema');
 for(const f of v.findings)if(!['BLOCKER','MAJOR','MINOR'].includes(f.severity)||!Number.isInteger(f.line)||!scopeMap[section].some(([a,b])=>f.line>=a&&f.line<=b)||!['observation','reproduction','repair'].every(k=>typeof f[k]==='string'&&f[k].trim()&&f[k].length<2000))throw Error('invalid finding');
 if(v.verdict==='APPROVE'&&v.findings.some(f=>f.severity!=='MINOR')||v.verdict==='CHANGES'&&!v.findings.length)throw Error('contradictory verdict');
 save('review.json',json);report.status='partial-review-completed';report.verdict=v.verdict;report.findings=v.findings;
}catch(e){report.status='blocked';report.failure=String(e.message).slice(0,180);}
save('report.json',report);console.log(JSON.stringify(report));if(report.status!=='partial-review-completed'||report.verdict!=='APPROVE')process.exitCode=1;
