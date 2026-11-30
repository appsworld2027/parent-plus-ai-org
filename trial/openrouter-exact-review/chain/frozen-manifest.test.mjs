import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const manifest=JSON.parse(readFileSync(new URL('./frozen-manifest.json',import.meta.url),'utf8'));
test('historical casebook, role and raw evidence fixtures remain exact original Git blobs',()=>{
 assert.equal(manifest.sourceCommit,'54d81f24262bff24b0c9c58c3a3a2092f1ebfdf9');
 assert.equal(manifest.casebookSource,'cf041948862dd5523d55c527109a02c20169cdff');
 assert.equal(manifest.qualification,false);assert.equal(manifest.liveProvider,false);
 assert.equal(manifest.files.length,48);assert.equal(new Set(manifest.files.map(f=>f.path)).size,48);
 for(const f of manifest.files){
  const bytes=readFileSync(new URL(f.path,import.meta.url));
  const hash=createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
  assert.equal(hash,f.sha,f.originalPath);
 }
});
