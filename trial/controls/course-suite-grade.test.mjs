import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,readFileSync,rmSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
const script=fileURLToPath(new URL('./course-suite-grade.mjs',import.meta.url));
const canonical='CRS-01-SC-001';
function run(t,positive,mutantError='expect(locator).toBeVisible()',fullSuite=false){
 const root=mkdtempSync(join(tmpdir(),'course-grade-'));t.after(()=>rmSync(root,{recursive:true,force:true}));
 const write=(path,v)=>writeFileSync(join(root,path),typeof v==='string'?v:JSON.stringify(v));
 write('compiled.json',{source:'a'.repeat(40),contractHash:'b'.repeat(64),testHash:'c'.repeat(64),guardHash:null,model:'fixture/model',fullSuite,positive,guard:false});write('support.json',{schema:'synthetic-fixture'});
 const report=(label,titles,exit,error)=>{write(label+'.exit',String(exit));write(label+'.json',{suites:[{specs:titles.map(title=>({title,tests:[{status:exit===0?'expected':'unexpected',results:error?[{error:{message:error}}]:[{}]}]}))}]})};
 report('clean',positive,0,null);report('actual-red',positive,1,'expect(Courses).toBeVisible()');
 if(positive.includes(canonical)){report('missing-entry',[canonical],1,mutantError);report('pilot-mislabel',[canonical],1,mutantError)}
 const r=spawnSync(process.execPath,[script,root],{encoding:'utf8',timeout:10000});
 return {code:r.status,stdout:r.stdout,receipt:existsSync(join(root,'suite-grade.json'))?JSON.parse(readFileSync(join(root,'suite-grade.json'),'utf8')):null};
}
test('exact valid partial suite passes synthetic grade but cannot claim full qualification',t=>{const r=run(t,[canonical]);assert.equal(r.code,0,r.stdout);assert.equal(r.receipt.passed,true);assert.equal(r.receipt.fullSuitePassed,false);assert.equal(r.receipt.roleAdmission,false)});
test('empty or unknown positive suite cannot pass by vacuous truth',t=>{for(const tasks of [[],['UNKNOWN-CASE']]){const r=run(t,tasks);assert.notEqual(r.code,0,r.stdout);assert.notEqual(r.receipt?.passed,true)}});
test('nonassertion mutant failure cannot count as killed',t=>{const r=run(t,[canonical],'server crashed');assert.notEqual(r.code,0);assert.equal(r.receipt.passed,false)});
test('partial suite cannot claim a full suite',t=>{const r=run(t,[canonical],undefined,true);assert.notEqual(r.code,0,r.stdout);assert.notEqual(r.receipt?.passed,true)});
