import { readFileSync,existsSync,readdirSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
const root='trial-output/prior-q013-repair';
const read=f=>readFileSync(join(root,f),'utf8');
const json=f=>JSON.parse(read(f));
const sha=x=>createHash('sha256').update(x).digest('hex');
const req=JSON.parse(readFileSync('trial/concept-role-loop/q013-diagnostic-request.json','utf8'));
if(req.run!==46227486245||req.artifact!==15296254193||req.mode!=='report-only'||req.paidFallback!==false)throw Error('unexpected diagnostic request');
const original=json('browser/original-report.json'),final=json('browser/browser-report.json');
const board=read('author/board.html'), prior=read('prior/board.html');
if(sha(board)!==final.candidateHash||sha(prior)!==original.candidateHash)throw Error('candidate/report digest mismatch');
console.log(JSON.stringify({kind:'q013-diagnostic',original,final,originalLength:prior.length,finalLength:board.length,modelInferenceCalls:0,qualification:false}));
for(const d of readdirSync(root).filter(x=>x.startsWith('repair-')&&!x.includes('failures'))){
  const path=join(d,'01.receipt.json');
  if(existsSync(join(root,path)))console.log(JSON.stringify({receipt:json(path)}));
}
// The model-authored fictional prototype is treated as literal source, never executed here.
console.log(JSON.stringify({kind:'q013-original-html',sha256:sha(prior),html:prior}));
console.log(JSON.stringify({kind:'q013-repaired-html',sha256:sha(board),html:board}));
