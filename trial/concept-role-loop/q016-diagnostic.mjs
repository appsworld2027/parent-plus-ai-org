// Exact report-only diagnosis; synthetic source and receipts are data, never executed.
import {readFileSync} from 'node:fs';import {join} from 'node:path';import {createHash} from 'node:crypto';import {devTestSection,applyDevSectionPatch} from './dev-test-patch-tool.mjs';
const root='trial-output/prior-q016-patch',read=f=>readFileSync(join(root,f),'utf8'),json=f=>JSON.parse(read(f)),sha=x=>createHash('sha256').update(x).digest('hex');
const req=JSON.parse(readFileSync('trial/concept-role-loop/q016-diagnostic-request.json','utf8'));
if(req.run!==46230062365||req.artifact!==15297543275||req.mode!=='report-only'||req.paidFallback!==false)throw Error('unexpected diagnostic request');
const original=read('prior/test.raw.txt'),candidate=read('artifact/model-patched-tests.mjs'),binding=json('artifact/test-patch-binding.json'),mutation=json('screen/mutation.json'),report=json('report.json');
const initial='43fc1b13a6680d06c900a32258405595703bbbcdf17fdfb94b0117f99e14061a',final='47fcfa1f18a2216960225606a99f46e17361c889505472053a4d81612f83e4a4';
if(sha(original)!==initial||sha(candidate)!==final||binding.originalHash!==initial||binding.resultHash!==final||mutation.clean.lockedTestHash!==final||mutation.clean.counts.pass!==10||report.newInferenceCalls!==3)throw Error('exact source/patch receipt mismatch');
const names=['list throws on invalid tenant','title trimmed to 1-80 chars','changed payload returns conflict'];let reconstructed=original;
for(let i=0;i<names.length;i++){
 const seq=String(i+1).padStart(2,'0'),raw=read('tests-author/'+seq+'.raw.txt'),receipt=json('tests-author/'+seq+'.receipt.json');
 if(receipt.status!=='accepted'||receipt.reportedModel!=='poolside/laguna-xs-2.1'||receipt.rawHash!==sha(raw)||binding.patches[i].hash!==sha(raw))throw Error('patch receipt invalid');
 reconstructed=applyDevSectionPatch(reconstructed,names[i],JSON.parse(raw));
 console.log(JSON.stringify({kind:'q016-test-section',name:names[i],receipt,section:devTestSection(candidate,names[i])}));
}
if(reconstructed!==candidate)throw Error('compiled candidate differs');
console.log(JSON.stringify({kind:'q016-current-diagnosis',testHash:sha(candidate),cleanCounts:mutation.clean.counts,diagnostic:mutation.clean.diagnostic.stdout,modelInferenceCalls:0,qualification:false}));
