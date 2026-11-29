import test from 'node:test';import assert from 'node:assert/strict';import {compileDevTestSpec} from './dev-contract-test-tool.mjs';
const input={tenant:'t',id:'i',title:{repeat:{character:'a',count:81}},expectedVersion:0,requestId:'r'};
test('compiles model-authored complete structured results without answering the scenario',()=>{
 const spec={name:'boundary',steps:[{op:'save',input,expect:{ok:false,code:'invalid'}},{op:'list',tenant:'t',expect:[]}]};
 const out=compileDevTestSpec(spec,'boundary');assert.match(out,/assert.deepStrictEqual\(board.save/);assert.ok(out.includes('a'.repeat(81)));assert.ok(out.includes('"ok":false,"code":"invalid"'));assert.match(out,/board.list\("t"\)/);
});
test('rejects incomplete success, arbitrary JS, extra fields or invented result codes',()=>{
 const base={name:'boundary',steps:[{op:'save',input,expect:{ok:true}},{op:'list',tenant:'t',expect:[]}]};
 assert.throws(()=>compileDevTestSpec(base,'boundary'),/complete save outcome/);
 assert.throws(()=>compileDevTestSpec({...base,steps:[{op:'eval',code:'x'},{op:'list',tenant:'t',expect:[]}]},'boundary'),/unsupported test step/);
 assert.throws(()=>compileDevTestSpec({...base,extra:true},'boundary'),/invalid typed/);
});

test('receipt-scoped controller label can differ without changing model-authored input or expectations',()=>{
 const spec={name:'descriptive_model_name',steps:[{op:'save',input,expect:{ok:false,code:'invalid'}},{op:'list',tenant:'t',expect:[]}]};const before=JSON.stringify(spec);
 assert.throws(()=>compileDevTestSpec(spec,'boundary'),/invalid typed/);
 const code=compileDevTestSpec(spec,'boundary',{controllerBoundName:true});
 assert.ok(code.startsWith("test('boundary',"));assert.equal(JSON.stringify(spec),before);assert.ok(code.includes('"ok":false,"code":"invalid"'));
 assert.throws(()=>compileDevTestSpec({...spec,steps:[{op:'save',input,expect:{ok:true}},spec.steps[1]]},'boundary',{controllerBoundName:true}),/complete save outcome/);
});
