import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {validateDocument} from './runner.mjs';
const sha=s=>createHash('sha256').update(s).digest('hex');
const raw=readFileSync('trial-output/prior-schema/author-provider.json','utf8');
if(sha(raw)!=='cfb87dcb33bf85e8303b63b85d2ce31e5c4beaa29dfbf6237abc1641c3a788b9')throw Error('wrong exact source receipt');
const v=JSON.parse(raw);if(v.model!=='nvidia/nemotron-3-ultra-550b-a55b:free'||v.usage?.cost!==0||v.choices[0].finish_reason!=='stop')throw Error('invalid prior receipt');
const docs=JSON.parse(v.choices[0].message.content);
for(const [name,content] of Object.entries(docs)){
 let failure=null;try{validateDocument(content,name);}catch(e){failure=e.message;}
 console.log(JSON.stringify({name,hash:sha(content),wordCount:content.trim().split(/\s+/).length,h1:(content.match(/^#\s+\S/gm)||[]).length,bytes:Buffer.byteLength(content),failure,content}));
}
console.log('zero inference; exact rejected schema receipt diagnosis');
