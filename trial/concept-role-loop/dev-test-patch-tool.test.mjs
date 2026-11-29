import test from 'node:test';import assert from 'node:assert/strict';import {applyDevTestPatch,devTestSection,applyDevSectionPatch} from './dev-test-patch-tool.mjs';
test('precise patch preserves every unrelated assertion',()=>assert.equal(applyDevTestPatch('one\ntwo\nthree',{edits:[{old:'two',new:'corrected'}]}),'one\ncorrected\nthree'));
test('patch refuses missing/ambiguous spans, empty deletion and schema escape',()=>{
 assert.throws(()=>applyDevTestPatch('a a',{edits:[{old:'a',new:'b'}]}),/not unique/);
 assert.throws(()=>applyDevTestPatch('a',{edits:[{old:'x',new:'b'}]}),/not unique/);
 assert.throws(()=>applyDevTestPatch('a',{edits:[{old:'a',new:''}]}),/invalid bounded edit/);
 assert.throws(()=>applyDevTestPatch('a',{edits:[],other:true}),/invalid test patch/);
});
test('single-target test patch cannot touch unrelated tests or replace with no-op',()=>{
 const src="test('a',()=>{ assert.ok(false); });\n\ntest('b',()=>{ assert.ok(true); });";
 assert.equal(devTestSection(src,'a'),"test('a',()=>{ assert.ok(false); });");
 const changed=applyDevSectionPatch(src,'a',{replacement:"test('a',()=>{ assert.equal(1,1); });"});
 assert.equal(devTestSection(changed,'b'),devTestSection(src,'b'));
 assert.throws(()=>applyDevSectionPatch(src,'a',{replacement:devTestSection(src,'a')}),/invalid bounded edit/);
 assert.throws(()=>applyDevSectionPatch(src,'a',{replacement:"test('b',()=>{});"}),/crosses target/);
});
