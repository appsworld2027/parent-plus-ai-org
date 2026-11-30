// One-time verify after exact Git blob retention; no further tag creation or repository writes except self-disable.
import {spawnSync} from 'node:child_process';import {readFileSync} from 'node:fs';import assert from 'node:assert/strict';
const repo=process.env.GITHUB_REPOSITORY,p=JSON.parse(readFileSync('trial/branch-archive/historical-origin-retention-plan.json','utf8'));
function cmd(bin,args,allow=[0]){const r=spawnSync(bin,args,{encoding:'utf8',maxBuffer:32*1024*1024});if(!allow.includes(r.status))throw Error(bin+' '+args[0]+': '+String(r.stderr).slice(0,200));return r.stdout}
const api=(path,args=[])=>JSON.parse(cmd('gh',['api',path,...args])||'{}');
assert.equal(repo,'appsworld2027/parent-plus-ai-org');
assert.equal(p.heads.length,53);
for(const h of p.heads){assert.equal(cmd('git',['rev-parse','--verify','refs/remotes/origin/'+h.branch+'^{commit}']).trim(),h.head);assert.equal(spawnSync('git',['merge-base','--is-ancestor',h.head,'HEAD'],{stdio:'ignore'}).status,0)}
const scope=['.github','scripts','governance','org','.ai','package.json'];
for(const h of p.heads.slice(50)){
 let refs=[];for(const rev of ['refs/remotes/origin/main','HEAD']){
 const x=cmd('git',['grep','-I','-l','-z','-F','-e',h.branch,rev,'--',...scope],[0,1]).split('\0').filter(Boolean).map(x=>x.slice(x.indexOf(':')+1));
 refs.push(...x.filter(x=>/^\.github\/(workflows|actions)\//.test(x)||(/^scripts\//.test(x)&&!/\.test\./.test(x))||/^\.ai\//.test(x)||/^org\/agents\//.test(x)||/^governance\/.*\.(json|ya?ml)$/.test(x)||x==='package.json'));
 }
 console.log('EXTRA_SOURCE_REFERENCE '+JSON.stringify({branch:h.branch,head:h.head,liveRefs:[...new Set(refs)]}));
}
console.log('RETAINED_HEADS '+JSON.stringify({heads:p.heads.length,exactAll:true,allAncestors:true,tagCreated:false,modelCalls:0}));
const run=api('repos/'+repo+'/actions/runs/'+process.env.GITHUB_RUN_ID),w=api('repos/'+repo+'/actions/workflows/'+run.workflow_id);assert.equal(w.path,'.github/workflows/c2-historical-origin-preservation.yml');
cmd('gh',['api','repos/'+repo+'/actions/workflows/'+w.id+'/disable','--method','PUT']);
let state=api('repos/'+repo+'/actions/workflows/'+w.id).state;for(let i=0;i<5&&state!=='disabled_manually';i++){await new Promise(r=>setTimeout(r,800));state=api('repos/'+repo+'/actions/workflows/'+w.id).state}
assert.equal(state,'disabled_manually');console.log('PRESERVATION_WORKFLOW '+JSON.stringify({id:w.id,path:w.path,state}));
const registry=cmd('gh',['api','repos/'+repo+'/actions/workflows?per_page=100','--paginate','--jq','.workflows[] | {id,path,state}']).trim().split('\n').filter(Boolean).map(JSON.parse);
console.log('FINAL_REGISTRY '+JSON.stringify({registered:registry.length,active:registry.filter(r=>r.state==='active').length,disabled:registry.filter(r=>r.state==='disabled_manually').length,activePaths:registry.filter(r=>r.state==='active').map(r=>r.path)}));
