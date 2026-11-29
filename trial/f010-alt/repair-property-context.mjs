import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync,spawnSync} from 'node:child_process';
import {validateProvider} from './runner.mjs';
const red='39b4b431fe38780251f2f88ac94c6771b9f68b78',model='nvidia/nemotron-3-ultra-550b-a55b:free',endpoint='https://ai-gateway.kilo.ai/api/v1',out='trial-output/f010-property-context-kilo-repair',sha=s=>createHash('sha256').update(s).digest('hex');
const file='source/scripts/contract-lock.mjs',test='source/tests/contract-lock.test.mjs',line="    if (c === \"/\" && (!tokens.length || [\"=\", \"(\", \"[\", \"{\", \",\", \":\", \";\", \"return\", \"!\", \"&\", \"|\", \"?\", \"~\", \"^\", \"typeof\", \"void\", \"delete\", \"throw\", \"case\", \"yield\", \"await\", \"in\", \"instanceof\"].includes(tokens.at(-1).value))) {";
mkdirSync(out,{recursive:true});
const save=(n,v)=>writeFileSync(out+'/'+n,typeof v==='string'?v:JSON.stringify(v,null,2)+'\n',{flag:'wx'});
const report={mode:'supervised Kilo follow-up regression repair',red,reviewRun:46232349610,redRun:46232751962,model,paidFallback:false,stageAdvanced:false,productionReady:false};
try {
 if(execFileSync('git',['-C','source','rev-parse','HEAD'],{encoding:'utf8'}).trim()!==red)throw Error('wrong red checkout');
 const source=readFileSync(file,'utf8'),tests=readFileSync(test,'utf8');report.oldCodeHash=sha(source);report.testsHash=sha(tests);
 if(report.oldCodeHash!=='1d2e4b6f10f56871721e87883d853f5f8907a3870ef11c563757f066f1e405ce'||source.split(line).length!==2||!tests.includes('remove assertion with keyword-property division in'))throw Error('unexpected exact source');
 const c=await fetch(endpoint+'/models',{redirect:'error',signal:AbortSignal.timeout(15000)});const m=(await c.json()).data.find(x=>x.id===model);
 if(!c.ok||!m||Number(m.pricing?.prompt)!==0||Number(m.pricing?.completion)!==0)throw Error('exact free route unavailable');
 const excerpt=source.split('\n').slice(34,78).join('\n');
 const request='Act as Dev in supervised isolated quality repair. Red run 46232751962: 4 actual false accepts (ordinary and delivery), removing assert.equal(obj.in / 2, 1) or assert.equal(obj.return / 2, 1). The lexer treats keyword-shaped property names as regex-start words even after member access dot, causing division to swallow the assertion closing tokens. Logical-OR, ternary regex, division whitespace, all earlier probes worked. Keep all permitted prefixes and do not expand scope. Make exactly one line change: append ` && tokens.at(-2)?.value !== "."` immediately after .includes(tokens.at(-1).value) inside the regex-start condition. JavaScript && precedence makes this apply to prefix matching but not empty stream. Preserve exact indentation and parentheses. No new changes or test modifications. Return JSON replacement and rationale. Existing line:\n'+line;
 const req={model,messages:[{role:'user',content:request}],max_tokens:2500,temperature:0.1,response_format:{type:'json_schema',json_schema:{name:'regex_repair',strict:true,schema:{type:'object',properties:{replacement:{type:'string'},rationale:{type:'string'}},required:['replacement','rationale'],additionalProperties:false}}},stream:false};
 report.promptHash=sha(JSON.stringify(req));report.modelCalls=1;
 const res=await fetch(endpoint+'/chat/completions',{method:'POST',redirect:'error',headers:{'Content-Type':'application/json'},body:JSON.stringify(req),signal:AbortSignal.timeout(120000)});
 report.httpStatus=res.status;if(!res.ok){const error=await res.text();if(error.length<20000)save('provider-error.txt',error);throw Error('http-'+res.status);}
 const raw=await res.text();save('provider.json',raw);const data=JSON.parse(raw);report.responseHash=sha(raw);report.reportedModel=data.model;report.finishReason=data.choices?.[0]?.finish_reason;report.usage=data.usage??null;
 if(data.usage?.cost==null||Number(data.usage.cost)!==0)throw Error('zero-cost receipt missing');
 const content=validateProvider(data,model),p=JSON.parse(content);if(Object.keys(p).sort().join(',')!=='rationale,replacement'||typeof p.rationale!=='string'||typeof p.replacement!=='string'||p.replacement.includes('\n'))throw Error('invalid patch schema');
 const expected=line.replace('.includes(tokens.at(-1).value)', '.includes(tokens.at(-1).value) && tokens.at(-2)?.value !== "."');
 if(p.replacement!==expected)throw Error('replacement differs from narrowly authorized context repair');
 const patched=source.replace(line,p.replacement);writeFileSync(file,patched);save('patch.json',{...p,oldLine:line,newCodeHash:sha(patched),oldCodeHash:sha(source),testsHash:sha(tests)});report.newCodeHash=sha(patched);
 const result=spawnSync(process.execPath,['--test',test],{encoding:'utf8',timeout:120000});
 console.log(result.stdout);if(result.stderr)console.error(result.stderr);
 if(result.status!==0)throw Error('targeted contract-lock suite failed');
 if(readFileSync(test,'utf8')!==tests)throw Error('tests changed');
 report.status='agent-patch-targeted-suite-green';console.log('VERIFIED_AGENT_PATCH '+JSON.stringify({replacement:p.replacement,rationale:p.rationale,newCodeHash:report.newCodeHash,testsHash:report.testsHash}));
}catch(e){report.status='blocked';report.failure=String(e.message).slice(0,180);}
save('report.json',report);console.log(JSON.stringify(report));if(report.status!=='agent-patch-targeted-suite-green')process.exitCode=1;
