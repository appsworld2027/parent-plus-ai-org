import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const root='trial-output/prior-f010';
const sha=s=>createHash('sha256').update(s).digest('hex');
const read=n=>readFileSync(root+'/'+n,'utf8');
const report=JSON.parse(read('report.json'));
if(report.requestId!=='F010-Maya-alternative-20261129-01'||report.sourceHead!=='1738fa8027e094c95aeb944916668588799123fe'||report.modelCalls!==2||report.author!=='mistralai/mistral-large-4-1t-a52b')throw Error('wrong evidence');
for(const a of report.attempts){
 const bytes=read(a.ordinal+'-provider.json');
 if(sha(bytes)!==a.responseHash)throw Error('receipt hash differs');
 const output=JSON.parse(bytes).choices[0].message.content;
 if(sha(output)!==a.rawContentHash||Buffer.byteLength(output)>20000)throw Error('wrong receipt content');
 console.log(JSON.stringify({name:a.name,accepted:a.accepted===true,hash:sha(output),words:output.trim().split(/\s+/).length,h1:(output.match(/^#\s+\S/gm)||[]).length,fenced:/^\s*~~~|^\s*\x60\x60\x60/.test(output),marker:/<!--\s*ai-org:/i.test(output),content:output}));
}
console.log('zero inference; exact synthetic evidence only');