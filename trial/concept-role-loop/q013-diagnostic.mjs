import { readFileSync,existsSync,readdirSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
const root='trial-output/prior-q013-repair';
const read=f=>readFileSync(join(root,f),'utf8');
const json=f=>JSON.parse(read(f));
const sha=x=>createHash('sha256').update(x).digest('hex');
const req=JSON.parse(readFileSync('trial/concept-role-loop/q013-diagnostic-request.json','utf8'));
if(req.run!==46228150436||req.artifact!==15296553002||req.mode!=='report-only'||req.paidFallback!==false)throw Error('unexpected diagnostic request');
const original=json('browser/original-report.json'),final=json('browser/browser-report.json');
const board=read('author/board.html'), prior=read('prior/board.html');
if(sha(board)!==final.candidateHash||sha(prior)!==original.candidateHash)throw Error('candidate/report digest mismatch');
console.log(JSON.stringify({kind:'q013-diagnostic',original,final,originalLength:prior.length,finalLength:board.length,modelInferenceCalls:0,qualification:false}));
for(const d of readdirSync(root).filter(x=>x.startsWith('patch-')||x==='repair-failures')){
  const folder=join(root,d);
  for(const f of readdirSync(folder).filter(x=>x.endsWith('.receipt.json')||d==='repair-failures')){
    const receipt=json(join(d,f));console.log(JSON.stringify({kind:'patch-receipt',directory:d,file:f,receipt}));
  }
}
if(final.candidateHash!=='5c1c19f9c5d4570cbb811ebec2946f5c277d0c5046d5ab1cfead6f7e896b7a70'||final.passed!==5)throw Error('unexpected accepted partial improvement hash or score');
// The model-authored fictional prototype is treated as literal source, never executed here.
console.log(JSON.stringify({kind:'q013-original-html',sha256:sha(prior),html:prior}));
console.log(JSON.stringify({kind:'q013-repaired-html',sha256:sha(board),html:board}));
