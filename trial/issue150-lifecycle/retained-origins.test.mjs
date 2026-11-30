import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {createHash} from 'node:crypto';import {spawnSync} from 'node:child_process';import {fileURLToPath} from 'node:url';
const root=new URL('./evidence/historical-origins/',import.meta.url),manifest=JSON.parse(readFileSync(new URL('manifest.json',root),'utf8'));
test('eight retained historical origin fixtures match original Git blob and SHA-256 identities',()=>{
 assert.equal(manifest.files.length,8);assert.equal(manifest.qualification,false);assert.equal(manifest.modelCodeExecuted,false);
 for(const f of manifest.files){const b=readFileSync(new URL(f.path,root));assert.equal(b.length,f.bytes);assert.equal(createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex'),f.sha);assert.equal(createHash('sha256').update(b).digest('hex'),f.sha256)}
});
test('original plan-build-review chain and seven tamper controls stay reproducible after artifact expiry without model execution',()=>{
 const r=spawnSync(process.execPath,[fileURLToPath(new URL('./replay-origins.mjs',import.meta.url)),...['plan','build','review'].map(p=>fileURLToPath(new URL(p,root)))],{env:{},encoding:'utf8',timeout:10000});
 assert.equal(r.status,0,r.stderr);const v=JSON.parse(r.stdout);assert.equal(v.exactPlanBuildReviewChain,true);assert.equal(v.tamperRejections,7);assert.equal(v.newInferenceCalls,0);assert.equal(v.modelCodeExecuted,false);assert.equal(v.qualification,false);
});
