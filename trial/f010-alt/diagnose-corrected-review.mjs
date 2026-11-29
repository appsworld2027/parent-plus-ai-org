import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const sha=s=>createHash('sha256').update(s).digest('hex');
const raw=readFileSync('trial-output/prior-poolside-corrected/provider.json','utf8');
if(sha(raw)!=='4239660e658b814f1f5a4f41568bcee111351ca1c56899a401215bff8ded0438')throw Error('wrong receipt');
const data=JSON.parse(raw);if(data.model!=='poolside/laguna-xs-2.1'||data.choices[0].finish_reason!=='stop')throw Error('wrong model/completion');
let content=data.choices[0].message.content.trim();
const fence=/^\x60\x60\x60(?:json)?\s*\n([\s\S]+)\n\x60\x60\x60$/.exec(content);if(fence)content=fence[1];
let normalized='',inString=false,changes=0;
for(let i=0;i<content.length;i++){
 const c=content[i];
 if(c==='"'){inString=!inString;normalized+=c;continue;}
 if(c==='\\'&&inString){
   const n=content[i+1];
   if(n!==undefined&&('"/\\bfnrt'.includes(n)||(n==='u'&&/^[0-9a-f]{4}$/i.test(content.slice(i+2,i+6))))){normalized+=c+n;i++;continue;}
   normalized+='\\\\';changes++;continue;
 }
 normalized+=c;
}
let v;
try{v=JSON.parse(normalized);}catch(e){console.log(JSON.stringify({type:'raw-unparsed-review',raw:content,failure:String(e.message)}));process.exit(1);}
const shape=Object.keys(v).sort().join(',')==='codeHash,commit,findings,testsHash,verdict'&&v.commit==='8145b1992a10f2703ccb9a9f1ac9f28d4c675a92'&&v.codeHash==='1cee3527f7ec398505f5d2f5c0bffed4e1151bee911b954cdcdabde89acb05d9'&&v.testsHash==='7ae3e3b15deed8afc8bbb165f3f98fc436179a883a74136a72b923420146db17'&&['APPROVE','CHANGES'].includes(v.verdict)&&Array.isArray(v.findings);
console.log(JSON.stringify({type:'diagnostic-only',rawHash:sha(content),normalizedHash:sha(normalized),literalEscapeRepairs:changes,exactBoundShape:shape,verdict:v.verdict,findings:v.findings,qualification:false}));
