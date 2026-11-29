import test from 'node:test';import assert from 'node:assert/strict';import {applyDevTestPatch,devTestSection,applyDevSectionPatch,devSaveSection,applyDevSavePatch} from './dev-test-patch-tool.mjs';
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

test('exact save method replacement retains surrounding implementation',()=>{
 const source="return {\n    list(tenant) { return []; },\n    save(input) { return false; }\n  };";
 assert.equal(devSaveSection(source),'save(input) { return false; }');
 const next=applyDevSavePatch(source,{replacement:'save(input) { return true; }'});
 assert.equal(next,"return {\n    list(tenant) { return []; },\n    save(input) { return true; }\n  };");
 assert.throws(()=>applyDevSavePatch(source,{replacement:'list(input) { return true; }'}),/method boundary/);
});
