// Exact report-only diagnosis; source is data, no code execution or model call.
import {readFileSync} from 'node:fs';import {join} from 'node:path';import {createHash} from 'node:crypto';
const root='trial-output/prior-q016-patch',read=f=>readFileSync(join(root,f),'utf8'),json=f=>JSON.parse(read(f)),sha=x=>createHash('sha256').update(x).digest('hex');
const req=JSON.parse(readFileSync('trial/concept-role-loop/q016-diagnostic-request.json','utf8'));
if(req.run!==46229860539||req.artifact!==15297676712||req.mode!=='report-only'||req.paidFallback!==false)throw Error('unexpected diagnostic request');
const original=read('prior/test.raw.txt'),patchRaw=read('tests-author/01.raw.txt'),receipt=json('tests-author/01.receipt.json'),report=json('report.json'),patch=JSON.parse(patchRaw);
if(sha(original)!=='43fc1b13a6680d06c900a32258405595703bbbcdf17fdfb94b0117f99e14061a'||sha(patchRaw)!=='c741bc62a678431522b2212e20f9be82f4d8de32ebbf4a231059e4def4582fdd'||sha(patchRaw)!==receipt.rawHash||receipt.status!=='accepted'||report.failure!=='invalid bounded edit')throw Error('exact source/patch receipt mismatch');
console.log(JSON.stringify({kind:'q016-patch-diagnosis',testHash:sha(original),patchHash:sha(patchRaw),receipt,edits:Array.isArray(patch.edits)?patch.edits.map(e=>({keys:Object.keys(e),oldLength:e.old?.length??null,newLength:e.new?.length??null,oldEqualsNew:e.old===e.new,oldUnique:typeof e.old==='string'&&original.split(e.old).length===2,old:e.old,new:e.new})):null,modelInferenceCalls:0}));
console.log(JSON.stringify({kind:'q016-original-tests',sha256:sha(original),source:original}));
