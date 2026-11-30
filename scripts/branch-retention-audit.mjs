// Read-only deterministic audit. Never calls GitHub, pushes, deletes or executes historical code.
import {spawnSync} from 'node:child_process';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {parse} from 'yaml';
const digest=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
function git(args,{allow=[0],binary=false}={}){
 const r=spawnSync('git',args,{encoding:binary?null:'utf8',maxBuffer:64*1024*1024});
 if(r.error||!allow.includes(r.status))throw Error('git '+args[0]+' failed: '+String(r.error??r.stderr).slice(0,200));
 return r.stdout;
}
const ancestor=(a,b)=>spawnSync('git',['merge-base','--is-ancestor',a,b],{stdio:'ignore'}).status===0;
const rev=x=>git(['rev-parse','--verify',x+'^{commit}']).trim();
function tree(ref){
 const rows=git(['ls-tree','-r','-z',ref]).split('\0').filter(Boolean);
 return new Map(rows.map(row=>{const i=row.indexOf('\t');return [row.slice(i+1),row.slice(0,i).split(' ')[2]]}));
}
function paths(a,b){
 return git(['diff','--name-status','--no-renames','-z',a,b]).split('\0').filter(Boolean).reduce((out,x,i,v)=>{
 if(i%2===0)out.push({change:x,path:v[i+1]});return out;
 },[]);
}
export const refClass=path=>{
 if(/^\.github\/(workflows|actions)\//.test(path))return 'execution';
 if(/^scripts\//.test(path)&&!/\.test\./.test(path))return 'execution';
 if(/^\.ai\//.test(path)||/^org\/agents\//.test(path)||/^governance\/.*\.(json|ya?ml)$/.test(path)||path==='package.json')return 'policy';
 if(/^tests\//.test(path)||/\.test\./.test(path))return 'test';
 return 'historical';
};
function references(ref,branch){
 const rows=git(['grep','-I','-l','-z','-F','-e',branch,ref,'--','.'],{allow:[0,1]}).split('\0').filter(Boolean).map(x=>x.slice(x.indexOf(':')+1));
 return rows.map(path=>({path,kind:refClass(path)}));
}
export function classify(row){
 if(!row.exactHead)return 'BLOCKED_HEAD_CHANGED';
 if(!row.integrationAncestor&&!row.mainAncestor)return 'BLOCKED_SOURCE_UNRETAINED';
 if(row.prs.length)return 'BLOCKED_OPEN_PR';
 if(row.liveRefs.length)return 'BLOCKED_BRANCH_REFERENCE';
 if(!row.mainAncestor)return 'RETAIN_INTEGRATION_ONLY';
 return 'SAFE_CANDIDATE_IN_REPO';
}
function workflowInfo(ref,t){
 const out=[];
 for(const [path,sha] of t){
  if(!/^\.github\/workflows\/[^/]+\.ya?ml$/.test(path))continue;
  const body=git(['show',ref+':'+path]);
  const y=parse(body);const on=typeof y.on==='string'?[y.on]:Array.isArray(y.on)?y.on:Object.keys(y.on??{});
  const secrets=[...new Set([...body.matchAll(/secrets\.([A-Za-z0-9_]+)/g)].map(m=>m[1]))].sort();
  const jobs=Object.keys(y.jobs??{});
  out.push({path,sha,name:y.name??path,triggers:on.sort(),jobs,secrets});
 }
 return out;
}
export function registryDisposition(row){
 if(row.mainPath&&row.candidatePath)return 'RETAIN_TRACKED';
 if(row.mainPath)return 'PENDING_CONSOLIDATION';
 if(row.candidatePath)return 'CANDIDATE_ONLY';
 if(row.state==='active'&&row.sourceBranches.length)return 'ACTIVE_HISTORICAL_BRANCH_ONLY';
 if(row.state==='active')return 'ACTIVE_ORPHAN_REGISTRATION';
 return 'DISABLED_HISTORICAL';
}
function main(manifestPath,prPath,registryPath,runPath,outPath){
 const m=JSON.parse(readFileSync(manifestPath,'utf8'));
 const prs=readFileSync(prPath,'utf8').trim().split('\n').filter(Boolean).map(JSON.parse);
 const registry=readFileSync(registryPath,'utf8').trim().split('\n').filter(Boolean).map(JSON.parse);
 const activeRuns=readFileSync(runPath,'utf8').trim().split('\n').filter(Boolean).map(JSON.parse);
 if(m.policy.deleteAllowed!==false||m.policy.mergeMainAllowed!==false||m.policy.providerCallsAllowed!==false)throw Error('invalid audit boundary');
 if(rev('refs/remotes/origin/main')!==m.main||rev('refs/remotes/origin/integration/all-branches-20261130')!==m.integration)throw Error('frozen main or integration moved; refresh manifest');
 const mainTree=tree(m.main),candidateTree=tree(m.integration),branchTrees=new Map();
 const rows=m.originals.map(entry=>{
  const actual=rev('refs/remotes/origin/'+entry.branch);
  const head=entry.head,base=entry.base??git(['merge-base',m.main,head]).trim(),src=tree(head);
  branchTrees.set(entry.branch,src);
  const deltas=paths(base,head).map(({path,change})=>{
   const blob=src.get(path),main=mainTree.get(path),candidate=candidateTree.get(path);
   let status=change==='D'?(candidate?'DELETION_NOT_CARRIED':'DELETED_IN_CANDIDATE'):!candidate?'ABSENT':candidate===blob?'EXACT':'EVOLVED';
   return {path,change,status,sourceBlob:blob??null,mainBlob:main??null,candidateBlob:candidate??null};
  });
  const changes=Object.fromEntries(['EXACT','EVOLVED','ABSENT','DELETION_NOT_CARRIED','DELETED_IN_CANDIDATE'].map(s=>[s,deltas.filter(d=>d.status===s).length]));
  const mainRefs=references(m.main,entry.branch),candidateRefs=references(m.integration,entry.branch);
  const liveRefs=[...new Set([...mainRefs,...candidateRefs].filter(r=>['execution','policy'].includes(r.kind)).map(r=>r.path))].sort();
  const pr=prs.filter(p=>p.head.ref===entry.branch||p.base.ref===entry.branch).map(p=>p.number);
  const row={branch:entry.branch,head,actual,base,exactHead:actual===head,mainAncestor:ancestor(head,m.main),integrationAncestor:ancestor(head,m.integration),prs:pr,changes,deltaCount:deltas.length,deltaDigest:digest(deltas),liveRefs,mainRefs,candidateRefs,deltas};
  row.disposition=classify(row);return row;
 });
 const mainWorkflows=workflowInfo(m.main,mainTree),candidateWorkflows=workflowInfo(m.integration,candidateTree);
 const registryRows=registry.map(w=>{
  const row={...w,mainPath:mainTree.has(w.path),candidatePath:candidateTree.has(w.path),sourceBranches:[...branchTrees].filter(([name,t])=>t.has(w.path)).map(([name])=>name),activeRuns:activeRuns.filter(r=>r.workflow_id===w.id).map(r=>({id:r.id,branch:r.head_branch,status:r.status,event:r.event}))};
  row.disposition=registryDisposition(row);return row;
 });
 const prRows=prs.map(p=>{
  const row=rows.find(x=>x.branch===p.head.ref);
  return {number:p.number,title:p.title,head:p.head.ref,base:p.base.ref,headSha:p.head.sha,baseSha:p.base.sha,headMatches:row?.exactHead===true&&row.head===p.head.sha,parentContainsHead:ancestor(p.head.sha,m.integration),mainContainsHead:ancestor(p.head.sha,m.main),changes:row?.changes??null,deltaDigest:row?.deltaDigest??null,hasNeverMerge:/never merge|do not merge|integration only|integration-only|temporary/i.test(p.title),draft:p.draft===true,activeRunIds:activeRuns.filter(r=>r.head_branch===p.head.ref).map(r=>r.id)};
 });
 const out={schema:m.schema,manifest:m,rows,prRows,mainWorkflows,candidateWorkflows,registryRows,currentRuns:activeRuns};
 writeFileSync(outPath,JSON.stringify(out,null,2)+'\n');
 const summary={source:m.integration,main:m.main,originalCount:rows.length,headMatches:rows.filter(r=>r.exactHead).length,mainAncestors:rows.filter(r=>r.mainAncestor).length,integrationAncestors:rows.filter(r=>r.integrationAncestor).length,dispositions:Object.fromEntries([...new Set(rows.map(r=>r.disposition))].map(d=>[d,rows.filter(r=>r.disposition===d).length])),openPRs:prRows.length,registeredWorkflows:registryRows.length,mainWorkflowFiles:mainWorkflows.length,candidateWorkflowFiles:candidateWorkflows.length,workflowStates:Object.fromEntries([...new Set(registryRows.map(r=>r.state))].map(s=>[s,registryRows.filter(r=>r.state===s).length])),workflowDispositions:Object.fromEntries([...new Set(registryRows.map(r=>r.disposition))].map(d=>[d,registryRows.filter(r=>r.disposition===d).length])),reportDigest:digest(out)};
 console.log('AUDIT_SUMMARY '+JSON.stringify(summary));
 for(const r of rows)console.log('AUDIT_BRANCH '+JSON.stringify({branch:r.branch,head:r.head,base:r.base,mainAncestor:r.mainAncestor,integrationAncestor:r.integrationAncestor,exactHead:r.exactHead,prs:r.prs,changes:r.changes,deltaCount:r.deltaCount,deltaDigest:r.deltaDigest,liveRefs:r.liveRefs,disposition:r.disposition}));
 for(const r of prRows)console.log('AUDIT_PR '+JSON.stringify(r));
 for(const r of registryRows) console.log('AUDIT_WORKFLOW '+JSON.stringify({id:r.id,path:r.path,name:r.name,state:r.state,mainPath:r.mainPath,candidatePath:r.candidatePath,sourceBranchCount:r.sourceBranches.length,activeRuns:r.activeRuns,disposition:r.disposition}));
 for(const r of candidateWorkflows)console.log('AUDIT_TRACKED '+JSON.stringify(r));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main(...process.argv.slice(2));
