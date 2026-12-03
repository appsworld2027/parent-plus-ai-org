// Read-only live inventory. Requires a complete Git checkout; never writes refs or changes Actions registrations.
import {spawnSync} from 'node:child_process';
import {readFileSync,readdirSync,existsSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
const git=(...args)=>{const r=spawnSync('git',args,{encoding:'utf8',maxBuffer:32*1024*1024});if(r.status!==0)throw Error('git '+args[0]+' failed: '+String(r.stderr).slice(0,160));return r.stdout.trimEnd();};
const ancestor=(a,b)=>{const r=spawnSync('git',['merge-base','--is-ancestor',a,b],{stdio:'ignore'});if(![0,1].includes(r.status))throw Error('ancestry unavailable');return r.status===0;};
export function pages(value,key){if(!Array.isArray(value))throw Error('invalid paginated inventory');return value.flatMap(p=>{const items=key?p[key]:p;if(!Array.isArray(items))throw Error('invalid inventory page');return items;});}
export function workflowDisposition({state,main,candidate,activeRuns=[],references=[]}){
 if(main&&candidate)return 'RETAIN_TRACKED';
 if(main)return 'MAIN_ONLY_PENDING_ADOPTION';
 if(candidate)return 'CANDIDATE_ONLY';
 if(state!=='active')return 'DISABLED_HISTORICAL';
 if(activeRuns.length||references.length)return 'ACTIVE_ORPHAN_BLOCKED_DEPENDENCY';
 return 'ACTIVE_ORPHAN_CANDIDATE';
}
function references(ref,path){
 const r=spawnSync('git',['grep','-I','-l','-F','-e',path,'-e',path.split('/').at(-1),ref,'--','.github/workflows','scripts','package.json','org','governance'],{encoding:'utf8',maxBuffer:4*1024*1024});
 if(![0,1].includes(r.status))throw Error('git grep failed');return r.stdout.split('\n').filter(Boolean).map(x=>x.slice(x.indexOf(':')+1)).filter(x=>x!==path&&(!x.startsWith('governance/')||x.endsWith('.json')||x.endsWith('.yml')));
}
export function resolveCanonicalRefs(refMap){
 const main=refMap.get('main');
 const integration=refMap.get('integration/all-branches-20261130')??null;
 if(!main)throw Error('canonical main ref missing');
 return {main,integration};
}
export function summarize({branches,actions}){return {branches:branches.length,mainAncestors:branches.filter(x=>x.mainAncestor).length,integrationAncestors:branches.filter(x=>x.integrationAncestor).length,candidateAncestors:branches.filter(x=>x.candidateAncestor).length,registered:actions.length,active:actions.filter(x=>x.state==='active').length,disabled:actions.filter(x=>x.state!=='active').length,dispositions:Object.fromEntries([...new Set(actions.map(x=>x.disposition))].map(d=>[d,actions.filter(a=>a.disposition===d).length]))};}

export function compareAddedLines(diff,candidate){
 const additions=diff.split('\n').filter(l=>l.startsWith('+')&&!l.startsWith('+++')).map(l=>l.slice(1).trim()).filter(Boolean);
 const lines=new Set(candidate.split('\n').map(l=>l.trim()));
 return {added:additions.length,present:additions.filter(l=>lines.has(l)).length};
}
function sourceReconciliation(){
 const dir='trial/branch-archive/current-audit';
 if(!existsSync(dir+'/branch-index.json'))return;
 const idx=JSON.parse(readFileSync(dir+'/branch-index.json','utf8'));
 const rows=readdirSync(dir).filter(p=>/^source-deltas-\d+\.tsv$/.test(p)).sort().flatMap(p=>readFileSync(dir+'/'+p,'utf8').trimEnd().split('\n').slice(1));
 const checked=[];
 for(const row of rows){
  const [id,path,kind,baseBlob,sourceBlob,mainBlob,candidateBlob,ms,cs]=row.split('\t');
  if(cs!=='EVOLVED'||!candidateBlob||candidateBlob==='-')continue;
  const b=idx.branches[Number(id)];
  const diff=git('diff','--no-ext-diff','--no-renames','--no-textconv','--unified=0',b.base,b.head,'--',path);
  const candidate=git('cat-file','blob',candidateBlob);
  const x={branch:b.name,path,kind,...compareAddedLines(diff,candidate)};
  checked.push(x);
 }
 console.log('REPO_EVOLVED_SUMMARY '+JSON.stringify({count:checked.length,allAddedLinesRetained:checked.filter(x=>x.added===x.present).length,evolvedAdditions:checked.reduce((a,x)=>a+x.added,0),literalAddedLinesRetained:checked.reduce((a,x)=>a+x.present,0),caveat:'Literal line evidence; not semantic equivalence'}));
 for(const x of checked)console.log('REPO_EVOLVED '+JSON.stringify(x));
}

function main(){
 const [wfFile,prFile,queuedFile,runningFile]=process.argv.slice(2);
 const read=p=>JSON.parse(readFileSync(p,'utf8'));
 const workflows=pages(read(wfFile),'workflows'),prs=pages(read(prFile)),runs=[...pages(read(queuedFile),'workflow_runs'),...pages(read(runningFile),'workflow_runs')];
 const refs=git('for-each-ref','--format=%(refname:strip=3)%09%(objectname)','refs/remotes/origin').split('\n').filter(Boolean).map(line=>line.split('\t')).filter(([name])=>name!=='HEAD');
 const refMap=new Map(refs),{main,integration}=resolveCanonicalRefs(refMap),candidate=git('rev-parse','HEAD');
 const tree=ref=>new Set(git('ls-tree','-r','--name-only',ref).split('\n'));
 const mt=tree(main),ct=tree(candidate);
 const branches=refs.map(([name,head])=>({name,head,mainAncestor:ancestor(head,main),integrationAncestor:integration?ancestor(head,integration):null,candidateAncestor:ancestor(head,candidate),openPRs:prs.filter(p=>p.head.ref===name||p.base.ref===name).map(p=>p.number)}));
 const actions=workflows.map(w=>{const row={id:w.id,path:w.path,name:w.name,state:w.state,main:mt.has(w.path),candidate:ct.has(w.path),activeRuns:runs.filter(r=>r.workflow_id===w.id).map(r=>r.id),references:[]};if(!row.main||!row.candidate)row.references=[...new Set([...references(main,w.path),...references(candidate,w.path)])];return {...row,disposition:workflowDisposition(row)};});
 const summary={...summarize({branches,actions}),main,integration,candidate,openPRs:prs.map(p=>p.number),mainFiles:[...mt].filter(p=>/^\.github\/workflows\/[^/]+\.ya?ml$/.test(p)).length,candidateFiles:[...ct].filter(p=>/^\.github\/workflows\/[^/]+\.ya?ml$/.test(p)).length};
 console.log('REPO_SUMMARY '+JSON.stringify(summary));
 for(const b of branches)console.log('REPO_BRANCH '+JSON.stringify(b));
 for(const a of actions)console.log('REPO_ACTION '+JSON.stringify(a));
 sourceReconciliation();
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main();
