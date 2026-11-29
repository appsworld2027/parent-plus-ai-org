import {readFileSync,existsSync,readdirSync} from 'node:fs';
import {join} from 'node:path';import {createHash} from 'node:crypto';
const root='trial-output/prior-q013-repair', read=f=>readFileSync(join(root,f),'utf8'),json=f=>JSON.parse(read(f)),sha=x=>createHash('sha256').update(x).digest('hex');
const req=JSON.parse(readFileSync('trial/concept-role-loop/q013-diagnostic-request.json','utf8'));
if(req.run!==46231823332||req.artifact!==15298645875||req.mode!=='report-only'||req.paidFallback!==false)throw Error('unexpected diagnostic request');
const base=read('prior/partial-board.html'), board=read('author/board.html'),original=json('browser/original-report.json'),final=json('browser/browser-report.json');
if(sha(board)!==final.candidateHash||sha(base)!==original.candidateHash||original.passed!==5||final.passed!==5||sha(base)!=='5c1c19f9c5d4570cbb811ebec2946f5c277d0c5046d5ab1cfead6f7e896b7a70')throw Error('candidate provenance mismatch');
console.log(JSON.stringify({kind:'q013-diagnostic',original,final,modelInferenceCalls:0,qualification:false}));
for(const d of readdirSync(root).filter(x=>x.startsWith('patch-')||x==='repair-failures')){
 for(const f of readdirSync(join(root,d)).filter(x=>x.endsWith('.receipt.json')||d==='repair-failures')){
   console.log(JSON.stringify({kind:'patch-receipt',directory:d,file:f,receipt:json(join(d,f))}));
 }
}
for(const f of readdirSync(join(root,'browser')).filter(x=>x.startsWith('patch-')&&x.endsWith('.json'))){
 const report=json(join('browser',f)),name=f.slice(0,-5),html=read(join('author',name+'.html'));
 if(sha(html)!==report.candidateHash)throw Error('patch candidate digest mismatch');
 console.log(JSON.stringify({kind:'patch-candidate-report',name,report}));
 console.log(JSON.stringify({kind:'patch-candidate-html',name,hash:sha(html),html}));
}

for(const d of readdirSync(root).filter(x=>x.startsWith('patch-'))){
 for(const f of readdirSync(join(root,d)).filter(x=>x.endsWith('.receipt.json'))){
   const receipt=json(join(d,f)),rawPath=f.replace('.receipt.json','.raw.txt');
   if(!existsSync(join(root,d,rawPath)))continue;
   const raw=read(join(d,rawPath));if(sha(raw)!==receipt.rawHash)throw Error('raw receipt digest mismatch');
   console.log(JSON.stringify({kind:'exact-model-patch',directory:d,file:f,status:receipt.status,hash:receipt.rawHash,raw:raw.slice(0,8000)}));
 }
}
