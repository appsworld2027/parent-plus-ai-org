import test from 'node:test';import assert from 'node:assert/strict';import {applyDevTestPatch} from './dev-test-patch-tool.mjs';
test('precise patch preserves every unrelated assertion',()=>assert.equal(applyDevTestPatch('one\ntwo\nthree',{edits:[{old:'two',new:'corrected'}]}),'one\ncorrected\nthree'));
test('patch refuses missing/ambiguous spans, empty deletion and schema escape',()=>{
 assert.throws(()=>applyDevTestPatch('a a',{edits:[{old:'a',new:'b'}]}),/not unique/);
 assert.throws(()=>applyDevTestPatch('a',{edits:[{old:'x',new:'b'}]}),/not unique/);
 assert.throws(()=>applyDevTestPatch('a',{edits:[{old:'a',new:''}]}),/invalid bounded edit/);
 assert.throws(()=>applyDevTestPatch('a',{edits:[],other:true}),/invalid test patch/);
});