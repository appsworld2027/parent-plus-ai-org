import test from 'node:test';
import assert from 'node:assert/strict';
import {validateDocument,validateProvider,validateReview,strictFreeKilo,selectKiloModels} from './runner.mjs';
const content='# Acceptance\n'+Array.from({length:16},(_,i)=>'A'+String(i+1).padStart(2,'0')+' fixture expectation evidence').join('\n');
const model='synthetic-author';
test('complete document passes structural screen, missing criterion fails',()=>{
 assert.equal(validateDocument(content,'ACCEPTANCE.md'),content);
 assert.throws(()=>validateDocument(content.replace('A07','missing'),'ACCEPTANCE.md'),/missing acceptance identifier/);
 assert.throws(()=>validateDocument(content+'\n<!-- ai-org:contract-ready -->','ACCEPTANCE.md'));
});
test('provider identity, completed response, no tool use required',()=>{
 const good={model,choices:[{finish_reason:'stop',message:{content}}]};
 assert.equal(validateProvider(good,model),content);
 assert.throws(()=>validateProvider({...good,model:'other'},model));
 assert.throws(()=>validateProvider({model,choices:[{finish_reason:'length',message:{content}}]},model));
 assert.throws(()=>validateProvider({model,choices:[{finish_reason:'stop',message:{content,tool_calls:[{}]}}]},model));
});
test('independent verdict must bind exact artifact and reject contradictions',()=>{
 const hash='a'.repeat(64);
 const checks=Array.from({length:16},(_,i)=>({id:'A'+String(i+1).padStart(2,'0'),pass:true,evidence:'actual text observation'}));
 const good={artifactHash:hash,checks,findings:[],verdict:'APPROVE'};
 assert.equal(validateReview(JSON.stringify(good),hash).verdict,'APPROVE');
 assert.throws(()=>validateReview(JSON.stringify(good),'b'.repeat(64)));
 assert.throws(()=>validateReview(JSON.stringify({...good,checks:checks.map((c,i)=>({...c,pass:i!==0}))}),hash),/contradictory/);
 assert.throws(()=>validateReview(JSON.stringify({...good,checks:checks.slice(1)}),hash));
});

test('Kilo anonymous route requires an exact free ID and every price to be numeric zero',()=>{
 const zero={id:'z-ai/glm-5:free',pricing:{prompt:'0',completion:'0',request:'0'},context_length:100000};
 assert.equal(strictFreeKilo(zero),true);
 assert.equal(strictFreeKilo({...zero,id:'z-ai/glm-5'}),false);
 assert.equal(strictFreeKilo({...zero,pricing:{prompt:0,completion:1}}),false);
 assert.equal(strictFreeKilo({...zero,pricing:{prompt:0,completion:0,request:null}}),false);
 assert.equal(strictFreeKilo({...zero,pricing:{prompt:0}}),false);
 const rows=[zero,{id:'deepseek/deepseek-x:free',pricing:{prompt:0,completion:0}},{id:'google/gemma:free',pricing:{prompt:0,completion:0}},{id:'z-ai/glm-other:free',pricing:{prompt:0,completion:0}}];
 const r=selectKiloModels(rows);
 assert.deepEqual(r.authors,['deepseek/deepseek-x:free','z-ai/glm-5:free']);
 assert.equal(new Set(r.reviewers.map(x=>x.split('/')[0])).size,r.reviewers.length);
});

test('summary retains its original 450-word bound',()=>{
 const title=lineCount=> '# Summary\n'+Array(lineCount).fill('word').join(' ');
 assert.doesNotThrow(()=>validateDocument(title(448),'SUMMARY.md'));
 assert.throws(()=>validateDocument(title(449),'SUMMARY.md'),/invalid document format/);
});
