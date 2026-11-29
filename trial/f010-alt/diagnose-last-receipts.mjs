import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const sha=s=>createHash('sha256').update(s).digest('hex');
const prev=readFileSync('trial-output/prior-poolside/provider.json','utf8');
// Correct exact declared receipt hash, no inference or code execution.
if(sha(prev)!=='f890b605e40033366b91400532a9a457e6dba66a9358c81f58f1a1671990cf1b')throw Error('prior review receipt mismatch');
const raw=JSON.parse(prev).choices[0].message.content;
const fence=/^\x60\x60\x60(?:json)?\s*\n([\s\S]+)\n\x60\x60\x60$/.exec(raw.trim());
try{const v=JSON.parse(fence?fence[1]:raw);console.log(JSON.stringify({type:'prior-review',verdict:v.verdict,commit:v.commit,codeHash:v.codeHash,testsHash:v.testsHash,keys:Object.keys(v),findings:v.findings}));}catch{console.log(JSON.stringify({type:'prior-review-format',raw:raw.slice(0,12000)}));}
const prior=readFileSync('trial-output/prior-maya-repair/author-provider.json','utf8');
if(sha(prior)!=='3144b4bdb05c947285cd68ee512241009b02c916e482bad5b70ff0a2a7854142')throw Error('prior Maya receipt mismatch');
const m=JSON.parse(prior);if(m.usage?.cost!==0)throw Error('prior cost mismatch');
const output=JSON.parse(m.choices[0].message.content);
console.log(JSON.stringify({type:'prior-maya-repair-shape',keys:Object.keys(output),values:Object.fromEntries(Object.entries(output).map(([k,v])=>[k,{type:typeof v,keys:typeof v==='object'&&v!==null?Object.keys(v):null,length:typeof v==='string'?v.length:null,preview:typeof v==='string'?v.slice(0,300):null}]))}));
