import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync,spawnSync} from 'node:child_process';
import {validateProvider} from './runner.mjs';
const red='e01d7ace150c1069ef1e7403b579f5e8ed055290',model='nvidia/nemotron-3-ultra-550b-a55b:free',endpoint='https://ai-gateway.kilo.ai/api/v1',out='trial-output/f010-qwen-defect-kilo-repair',sha=s=>createHash('sha256').update(s).digest('hex');
const file='source/scripts/contract-lock.mjs',test='source/tests/contract-lock.test.mjs',line='    if (c === "/" && (!tokens.length || ["=", "(", "[", "{", ",", ":", ";", "return"].includes(tokens.at(-1).value))) {';
mkdirSync(out,{recursive:true});
const save=(n,v)=>writeFileSync(out+'/'+n,typeof v==='string'?v:JSON.stringify(v,null,2)+'\n',{flag:'wx'});
const report={mode:'supervised Kilo builder repair of verified independent Qwen defect',red,reviewRun:46232349610,redRun:46232449105,model,paidFallback:false,stageAdvanced:false,productionReady:false};
try {
 if(execFileSync('git',['-C','source','rev-parse','HEAD'],{encoding:'utf8'}).trim()!==red)throw Error('wrong red checkout');
 const source=readFileSync(file,'utf8'),tests=readFileSync(test,'utf8');report.oldCodeHash=sha(source);report.testsHash=sha(tests);
 if(report.oldCodeHash!=='1cee3527f7ec398505f5d2f5c0bffed4e1151bee911b954cdcdabde89acb05d9'||source.split(line).length!==2||!tests.includes('remove direct assertion containing logical-AND regex'))throw Error('unexpected exact source');
 const c=await fetch(endpoint+'/models',{redirect:'error',signal:AbortSignal.timeout(15000)});const m=(await c.json()).data.find(x=>x.id===model);
 if(!c.ok||!m||Number(m.pricing?.prompt)!==0||Number(m.pricing?.completion)!==0)throw Error('exact free route unavailable');
 const excerpt=source.split('\n').slice(34,78).join('\n');
 const request='Act as existing Dev role, supervised isolated qualification. Independent Qwen review 46232349610 found plausible regex tokenization defect. Verified red run 46232449105: FOUR failures in ordinary and delivery PRs; removed assertions containing `assert.ok(actual && /[)]/.test(actual));` and `assert.ok(!/[)]/.test(actual));` incorrectly PASS because regex is misparsed as punctuation. Division whitespace positive control, focus and package deletion all pass. Do NOT change Jest negative thresholds or existing tests. Transparent bounded heuristic, no unsupported semantic claims. Make exactly ONE line change to the regex-context condition, preserving all old allowed prefixes. Expand only safe regex expression-start punctuation !, &, |, ?, ~, ^ and optionally expression-leading keywords typeof, void, delete, throw, case, yield, await, in, instanceof. Avoid treating / following identifier, numeric literal, or closing grouping as regex. No + or - because postfix ++/-- ambiguity. Existing condition uses JSON-style quoted list; preserve exact surrounding code and output replacement in JSON field replacement and concise rationale. Existing line:\n'+line+'\nLexical context:\n'+excerpt;
 const req={model,messages:[{role:'user',content:request}],max_tokens:2500,temperature:0.1,response_format:{type:'json_schema',json_schema:{name:'regex_repair',strict:true,schema:{type:'object',properties:{replacement:{type:'string'},rationale:{type:'string'}},required:['replacement','rationale'],additionalProperties:false}}},stream:false};
 report.promptHash=sha(JSON.stringify(req));report.modelCalls=1;
 const res=await fetch(endpoint+'/chat/completions',{method:'POST',redirect:'error',headers:{'Content-Type':'application/json'},body:JSON.stringify(req),signal:AbortSignal.timeout(120000)});
 report.httpStatus=res.status;if(!res.ok){const error=await res.text();if(error.length<20000)save('provider-error.txt',error);throw Error('http-'+res.status);}
 const raw=await res.text();save('provider.json',raw);const data=JSON.parse(raw);report.responseHash=sha(raw);report.reportedModel=data.model;report.finishReason=data.choices?.[0]?.finish_reason;report.usage=data.usage??null;
 if(data.usage?.cost==null||Number(data.usage.cost)!==0)throw Error('zero-cost receipt missing');
 const content=validateProvider(data,model),p=JSON.parse(content);if(Object.keys(p).sort().join(',')!=='rationale,replacement'||typeof p.rationale!=='string'||typeof p.replacement!=='string'||p.replacement.includes('\n'))throw Error('invalid patch schema');
 const prefix='    if (c === "/" && (!tokens.length || ',suffix='.includes(tokens.at(-1).value))) {';
 if(!p.replacement.startsWith(prefix)||!p.replacement.endsWith(suffix))throw Error('patch exceeds precise permitted scope');
 const values=JSON.parse(p.replacement.slice(prefix.length,-suffix.length));
 const old=['=','(','[','{',',',':',';','return'],allowed=[...old,'!','&','|','?','~','^','typeof','void','delete','throw','case','yield','await','in','instanceof'];
 if(!Array.isArray(values)||!old.every(x=>values.includes(x))||!['!','&'].every(x=>values.includes(x))||values.some(x=>!allowed.includes(x))||new Set(values).size!==values.length)throw Error('invalid prefix scope');
 const patched=source.replace(line,p.replacement);writeFileSync(file,patched);save('patch.json',{...p,oldLine:line,newCodeHash:sha(patched),oldCodeHash:sha(source),testsHash:sha(tests)});report.newCodeHash=sha(patched);
 const result=spawnSync(process.execPath,['--test',test],{encoding:'utf8',timeout:120000});
 console.log(result.stdout);if(result.stderr)console.error(result.stderr);
 if(result.status!==0)throw Error('targeted contract-lock suite failed');
 if(readFileSync(test,'utf8')!==tests)throw Error('tests changed');
 report.status='agent-patch-targeted-suite-green';console.log('VERIFIED_AGENT_PATCH '+JSON.stringify({replacement:p.replacement,rationale:p.rationale,newCodeHash:report.newCodeHash,testsHash:report.testsHash}));
}catch(e){report.status='blocked';report.failure=String(e.message).slice(0,180);}
save('report.json',report);console.log(JSON.stringify(report));if(report.status!=='agent-patch-targeted-suite-green')process.exitCode=1;
