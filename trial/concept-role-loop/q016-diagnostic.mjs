// Exact report-only Kilo specification diagnosis, no candidate execution or inference.
import {readFileSync} from 'node:fs';import {join} from 'node:path';import {createHash} from 'node:crypto';import {compileDevTestSpec} from './dev-contract-test-tool.mjs';
const root='trial-output/prior-q016-patch',read=f=>readFileSync(join(root,f),'utf8'),json=f=>JSON.parse(read(f)),sha=x=>createHash('sha256').update(x).digest('hex');
const req=JSON.parse(readFileSync('trial/concept-role-loop/q016-diagnostic-request.json','utf8'));
if(req.run!==46230691010||req.artifact!==15298050943||req.mode!=='report-only'||req.paidFallback!==false)throw Error('unexpected diagnostic request');
const report=json('report.json'),best=read('prior/best-test.mjs'),catalog=json('prior/kilo-catalogue.json');
if(report.failure!=='invalid typed test spec'||report.newInferenceCalls!==2||sha(best)!=='47fcfa1f18a2216960225606a99f46e17361c889505472053a4d81612f83e4a4'||!Array.isArray(catalog)||catalog.length!==2)throw Error('prior diagnostic scope mismatch');
const expected=[['01','title trimmed to 1-80 chars','5c70fb1dac9037ef3daa7c9fcff1ccec356423137f7be18342c69ad67aa8f9fe'],['02','changed payload returns conflict','27f0faf9a236f598d2ecbea64c73ed3e7069121fd2cf76f3d0f4c63c73bc3142']];
for(const [seq,name,hash] of expected){
 const raw=read('tests-author/'+seq+'.raw.txt'),receipt=json('tests-author/'+seq+'.receipt.json'),spec=JSON.parse(raw);
 if(sha(raw)!==hash||receipt.rawHash!==hash||receipt.status!=='accepted'||receipt.reportedModel!=='nvidia/nemotron-3-ultra-550b-a55b:free'||receipt.finishReason!=='stop'||receipt.usage.cost!==0)throw Error('raw Kilo spec receipt mismatch');
 let compiled=null,error=null;try{compiled=compileDevTestSpec(spec,name)}catch(e){error=String(e.message)}
 console.log(JSON.stringify({kind:'q016-kilo-spec-diagnosis',name,receipt,keys:Object.keys(spec),spec,error,compiled,modelInferenceCalls:0}));
}
