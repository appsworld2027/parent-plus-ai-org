import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {validateDocument,validateReview} from './runner.mjs';
const root='trial-output/prior-per-doc';
const sha=s=>createHash('sha256').update(s).digest('hex');
const read=n=>readFileSync(root+'/'+n,'utf8');
const manifest=JSON.parse(read('manifest.json'));
if(manifest.artifactHash!=='d90308e76d623fab051edd1c6084286bfb592d4bd3566c7287397087c5512266'||sha(JSON.stringify(manifest.manifest))!==manifest.artifactHash)throw Error('exact manifest mismatch');
for(const [name,hash] of Object.entries(manifest.manifest)){
 const content=read(name);if(sha(content)!==hash)throw Error('doc hash mismatch '+name);
 validateDocument(content,name);
 console.log(JSON.stringify({doc:name,hash,words:content.trim().split(/\s+/).length,content}));
}
const raw=read('review-provider.json');
if(sha(raw)!=='336f6e4bb5336ba4771b898649134251d114c87d4a39259858ed358a8de37777')throw Error('review raw hash mismatch');
const data=JSON.parse(raw);if(data.model!=='z-ai/glm-5.3-flash'||data.choices?.[0]?.finish_reason!=='stop')throw Error('wrong reviewer receipt');
const content=data.choices[0].message.content.trim();
const fence=/^\x60\x60\x60(?:json)?\s*\n([\s\S]+)\n\x60\x60\x60$/.exec(content);
const json=fence?fence[1]:content;
try{const verdict=validateReview(json,manifest.artifactHash);console.log(JSON.stringify({type:'review-diagnostic',rawHash:sha(content),normalizedHash:sha(json),normalization:fence?'single exact fenced JSON object':'none',artifactHash:manifest.artifactHash,verdict,qualification:false}));}
catch(e){console.log(JSON.stringify({type:'review-diagnostic-failed',failure:String(e.message),raw:content}));process.exitCode=1;}
