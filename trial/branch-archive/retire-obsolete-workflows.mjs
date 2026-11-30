// One-use, scoped retirement of previously audited obsolete registrations only.
import {spawnSync} from 'node:child_process';import {readFileSync} from 'node:fs';import {basename} from 'node:path';import {parse} from 'yaml';
const p=JSON.parse(readFileSync(process.argv[2],'utf8'));const repo=process.env.GITHUB_REPOSITORY;
if(repo!=='appsworld2027/parent-plus-ai-org'||p.schema!=='obsolete-workflow-retirement/v1'||p.disableOnly!==true||p.deleteBranches!==false||p.deleteWorkflowHistory!==false||p.entries.length!==41||new Set(p.entries.map(e=>e.id)).size!==41)throw Error('retirement scope mismatch');
function cmd(bin,args,allowed=[0]){const r=spawnSync(bin,args,{encoding:'utf8',maxBuffer:64*1024*1024});if(r.error||!allowed.includes(r.status))throw Error(bin+' '+args[0]+' failed: '+String(r.error??r.stderr).slice(0,250));return r.stdout}
const git=(args,allowed)=>cmd('git',args,allowed);
const api=(path,args=[])=>cmd('gh',['api',path,...args]);
const rev=x=>git(['rev-parse','--verify',x+'^{commit}']).trim();
if(rev('refs/remotes/origin/main')!==p.main||rev('refs/remotes/origin/integration/all-branches-20261130')!==p.integration)throw Error('frozen source moved');
const states=['in_progress','queued','requested','waiting','pending'];
function running(){return states.flatMap(s=>api('repos/'+repo+'/actions/runs?status='+s+'&per_page=100',['--paginate','--jq','.workflow_runs[] | {id,workflow_id,head_branch,status}']).trim().split('\n').filter(Boolean).map(JSON.parse))}
const refs=git(['for-each-ref','--format=%(objectname)','refs/remotes/origin/']).trim().split('\n').filter(x=>/^[0-9a-f]{40}$/.test(x));
const trees=new Map([...new Set([...refs,p.main,p.integration])].map(ref=>[ref,new Map(git(['ls-tree','-r','-z',ref]).split('\0').filter(Boolean).map(row=>{const i=row.indexOf('\t');return [row.slice(i+1),row.slice(0,i).split(' ')[2]]}))]));
const livePath=path=>/^\.github\/(workflows|actions)\//.test(path)||(/^scripts\//.test(path)&&!/\.test\./.test(path))||/^\.ai\//.test(path)||/^org\/agents\//.test(path)||/^governance\/.*\.(json|ya?ml)$/.test(path)||path==='package.json';
const reusableCache=new Map();
function refsFor(e){
 const findings=new Set();
 for(const ref of [p.main,p.integration]){
  for(const needle of [e.path,basename(e.path),String(e.id)]){
   for(const x of git(['grep','-I','-l','-z','-F','-e',needle,ref,'--','.'],[0,1]).split('\0').filter(Boolean)){const path=x.slice(x.indexOf(':')+1);if(livePath(path))findings.add(path)}
  }
 }
 return [...findings].sort();
}
function reusable(e){
 for(const [ref,t] of trees){
  const sha=t.get(e.path);if(!sha)continue;
  if(!reusableCache.has(sha)){const y=parse(git(['show',ref+':'+e.path]));const triggers=typeof y.on==='string'?[y.on]:Array.isArray(y.on)?y.on:Object.keys(y.on??{});reusableCache.set(sha,triggers.includes('workflow_call'))}
  if(reusableCache.get(sha))return true;
 }
 return false;
}
const active=running(),rows=[];
function inspect(e){
 if(!Number.isSafeInteger(e.id)||!/^\.github\/workflows\/[^/]+\.ya?ml$/.test(e.path))throw Error('invalid audited identity');
 const meta=JSON.parse(api('repos/'+repo+'/actions/workflows/'+e.id));
 if(meta.id!==e.id||meta.path!==e.path)throw Error('workflow identity drift '+e.id);
 const refs=refsFor(e),isReusable=reusable(e);
 const tracked=trees.get(p.main).has(e.path)||trees.get(p.integration).has(e.path);
 const live=active.filter(x=>x.workflow_id===e.id&&!(e.temporary&&String(x.id)===process.env.GITHUB_RUN_ID));
 const reasons=[...(tracked?['tracked-main-or-integration']:[]),...(refs.length?['active-reference']:[]),...(isReusable?['reusable-workflow']:[]),...(live.length?['current-run']:[])];
 return {id:e.id,path:e.path,temporary:e.temporary,prior:meta.state,liveRefs:refs,reusable:isReusable,activeRuns:live.map(x=>x.id),reasons};
}
for(const e of p.entries){const r=inspect(e);rows.push(r);console.log('RETIRE_PLAN '+JSON.stringify(r))}
if(rows.some(r=>r.prior!=='active'&&r.prior!=='disabled_manually'))throw Error('unexpected registry state');
const permitted=rows.filter(r=>!r.reasons.length);
console.log('RETIRE_SCOPE '+JSON.stringify({reviewed:rows.length,permitted:permitted.length,retained:rows.filter(r=>r.reasons.length).length,noBranchDelete:true}));
for(const r of permitted.sort((a,b)=>Number(a.temporary)-Number(b.temporary))){
 const before=JSON.parse(api('repos/'+repo+'/actions/workflows/'+r.id));
 if(before.path!==r.path)throw Error('identity changed');
 if(before.state==='active'){
  const now=running().filter(x=>x.workflow_id===r.id&&!(r.temporary&&String(x.id)===process.env.GITHUB_RUN_ID));
  if(now.length){console.log('RETIRE_RESULT '+JSON.stringify({...r,state:'active',result:'held-new-running-job'}));continue}
  api('repos/'+repo+'/actions/workflows/'+r.id+'/disable',['--method','PUT']);
 }
 let after=JSON.parse(api('repos/'+repo+'/actions/workflows/'+r.id));
 for(let attempt=0;attempt<5&&after.state!=='disabled_manually';attempt++){await new Promise(resolve=>setTimeout(resolve,800));after=JSON.parse(api('repos/'+repo+'/actions/workflows/'+r.id))}
 if(after.state!=='disabled_manually'){console.log('RETIRE_RESULT '+JSON.stringify({...r,state:after.state,result:'held-verification-not-confirmed'}));continue}
 console.log('RETIRE_RESULT '+JSON.stringify({...r,state:after.state,result:'disabled-preserving-history'}));
}
for(const r of rows.filter(x=>x.reasons.length))console.log('RETIRE_RESULT '+JSON.stringify({...r,state:r.prior,result:'held-dependency'}));
const end=api('repos/'+repo+'/actions/workflows?per_page=100',['--paginate','--jq','.workflows[] | {id,path,state}']).trim().split('\n').filter(Boolean).map(JSON.parse);
console.log('RETIRE_SUMMARY '+JSON.stringify({registered:end.length,active:end.filter(x=>x.state==='active').length,disabled:end.filter(x=>x.state==='disabled_manually').length,trackedActive:end.filter(x=>x.state==='active'&&(trees.get(p.main).has(x.path)||trees.get(p.integration).has(x.path))).length,untrackedActive:end.filter(x=>x.state==='active'&&!trees.get(p.main).has(x.path)&&!trees.get(p.integration).has(x.path)).map(x=>({id:x.id,path:x.path})),noBranchDelete:true}));
