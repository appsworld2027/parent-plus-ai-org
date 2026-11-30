// One-use copy of exact already-verified synthetic evidence into Git blob objects, and retention tag.
import {spawnSync} from 'node:child_process';import {readFileSync} from 'node:fs';import {createHash} from 'node:crypto';import {join} from 'node:path';import assert from 'node:assert/strict';
const [manifest,root]=process.argv.slice(2);const p=JSON.parse(readFileSync(manifest,'utf8')),repo=process.env.GITHUB_REPOSITORY;
assert.equal(repo,'appsworld2027/parent-plus-ai-org');assert.equal(p.schema,'historical-proof-retention/v1');assert.equal(p.noModelCalls,true);assert.equal(p.noBranchDeletion,true);assert.equal(p.tag,'retention/ai-org-precleanup-20261130');assert.equal(p.heads.length,53);assert.match(p.source,/^[0-9a-f]{40}$/);
function cmd(bin,args,input){const r=spawnSync(bin,args,{input,encoding:'utf8',maxBuffer:16*1024*1024});if(r.status!==0)throw Error(bin+' '+args[0]+' failed: '+String(r.stderr).slice(0,200));return r.stdout}
function api(path,body,method='GET'){return JSON.parse(cmd('gh',['api',path,'--method',method,...(body?['--input','-']:[])],body?JSON.stringify(body):undefined)||'{}')}
for(const h of p.heads){
 assert.match(h.head,/^[0-9a-f]{40}$/);assert.equal(spawnSync('git',['merge-base','--is-ancestor',h.head,p.source],{stdio:'ignore'}).status,0,'head not retained: '+h.branch);
}
cmd('node',['trial/issue150-lifecycle/replay-origins.mjs',join(root,'plan'),join(root,'build'),join(root,'review')]);
for(const [phase,files] of Object.entries(p.files))for(const filename of files){
 const b=readFileSync(join(root,phase,filename));assert.ok(b.length>0&&b.length<25600);
 const sha=createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');
 const s256=createHash('sha256').update(b).digest('hex');
 const saved=api('repos/'+repo+'/git/blobs',{content:b.toString('base64'),encoding:'base64'},'POST');assert.equal(saved.sha,sha);
 console.log('PRESERVED_BLOB '+JSON.stringify({phase,filename,sha,sha256:s256,bytes:b.length,artifactId:p.artifacts[phase]}));
}
const tagRef='refs/tags/'+p.tag;
const existing=spawnSync('gh',['api','repos/'+repo+'/git/ref/tags/'+p.tag],{encoding:'utf8'});
if(existing.status===0){const x=JSON.parse(existing.stdout);assert.equal(x.object.sha,p.source);}
else {assert.match(existing.stderr,/404|Not Found/i);const x=api('repos/'+repo+'/git/refs',{ref:tagRef,sha:p.source},'POST');assert.equal(x.object.sha,p.source);}
const verified=api('repos/'+repo+'/git/ref/tags/'+p.tag);
assert.equal(verified.object.sha,p.source);console.log('RETENTION_TAG '+JSON.stringify({tag:p.tag,sha:p.source,heads:p.heads.length,allAncestors:true,release:false}));
const run=api('repos/'+repo+'/actions/runs/'+process.env.GITHUB_RUN_ID),w=api('repos/'+repo+'/actions/workflows/'+run.workflow_id);
assert.equal(w.path,'.github/workflows/c2-historical-origin-preservation.yml');
cmd('gh',['api','repos/'+repo+'/actions/workflows/'+w.id+'/disable','--method','PUT']);
let state=api('repos/'+repo+'/actions/workflows/'+w.id).state;for(let i=0;i<5&&state!=='disabled_manually';i++){await new Promise(r=>setTimeout(r,800));state=api('repos/'+repo+'/actions/workflows/'+w.id).state}
assert.equal(state,'disabled_manually');console.log('PRESERVATION_WORKFLOW '+JSON.stringify({id:w.id,path:w.path,state}));
