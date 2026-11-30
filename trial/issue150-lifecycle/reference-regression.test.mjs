// Execute the original locked tests only against the reviewed synthetic reference.
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,copyFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';
test('exact synthetic reference passes the twelve original locked behavior tests',t=>{
 const root=mkdtempSync(join(tmpdir(),'issue150-reference-'));t.after(()=>rmSync(root,{recursive:true,force:true}));
 copyFileSync(new URL('./reference.txt',import.meta.url),join(root,'board.mjs'));
 copyFileSync(new URL('./locked.test.txt',import.meta.url),join(root,'locked.test.mjs'));
 // Node's test worker context must not leak into an independent child test runner.
 const env={...process.env};delete env.NODE_TEST_CONTEXT;
 const r=spawnSync(process.execPath,['--test','--test-reporter=tap',join(root,'locked.test.mjs')],{encoding:'utf8',timeout:10000,env});
 assert.equal(r.status,0,r.stdout+r.stderr);assert.match(r.stdout,/# tests 12\b/);assert.match(r.stdout,/# pass 12\b/);assert.match(r.stdout,/# fail 0\b/);
});
