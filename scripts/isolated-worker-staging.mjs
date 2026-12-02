// Trusted controller-only staging candidate. Intentionally local synthetic Git only:
// no remote URL, GitHub token, arbitrary argv, hooks, provider, product or release.
import {execFileSync} from 'node:child_process';
import {realpathSync,readFileSync,writeFileSync,lstatSync,mkdirSync,openSync,closeSync,fsyncSync,existsSync,readdirSync} from 'node:fs';
import {isAbsolute,join} from 'node:path';
import {createHash} from 'node:crypto';
import {parseSyntheticAuthorization} from './isolated-worker-authorization.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const hex40=x=>typeof x==='string'&&/^[a-f0-9]{40}$/.test(x);
const git=(root,...args)=>execFileSync('/usr/bin/git',['-C',root,'-c','core.hooksPath=/dev/null','-c','core.autocrlf=false','-c','core.fsmonitor=false','-c','core.attributesFile=/dev/null','-c','protocol.allow=never',...args],{
  encoding:'utf8',timeout:5000,maxBuffer:1024*1024,env:{PATH:'/usr/bin:/bin',HOME:'/nonexistent',GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',GIT_ATTR_NOSYSTEM:'1',GIT_TERMINAL_PROMPT:'0',GIT_AUTHOR_NAME:'Synthetic controller',GIT_AUTHOR_EMAIL:'synthetic-controller@example.invalid',GIT_COMMITTER_NAME:'Synthetic controller',GIT_COMMITTER_EMAIL:'synthetic-controller@example.invalid'},stdio:['ignore','pipe','pipe']});
const clean=root=>git(root,'status','--porcelain=v1','--untracked-files=all')==='';
const branch='candidate/isolated-worker-proof', path='answer.json';
function boundary(root){
  const denied='Only a standalone synthetic Git repository without a remote or non-default local config is permitted';
  if(typeof root!=='string'||!isAbsolute(root)||realpathSync(root)!==root)throw Error(denied);
  const gd=join(root,'.git'),config=join(gd,'config');
  if(!lstatSync(gd).isDirectory()||realpathSync(gd)!==gd||existsSync(join(gd,'commondir'))||existsSync(join(gd,'gitdir')))throw Error(denied);
  const stat=lstatSync(config);
  // Never invoke Git against an arbitrary local configuration. Git init
  // produces this exact core-only config in our fresh controller directory.
  // Include, filter, fsmonitor, remote, and executable command settings fail
  // before even git status or checkout could evaluate them.
  if(!stat.isFile()||stat.nlink!==1||realpathSync(config)!==config||!/^\[core\]\n\trepositoryformatversion = 0\n\tfilemode = (?:true|false)\n\tbare = false\n\tlogallrefupdates = true\n$/.test(readFileSync(config,'utf8')))throw Error(denied);
  if(git(root,'rev-parse','--show-toplevel').trim()!==root||git(root,'remote')!=='')throw Error(denied);
}
function validateStaging({root,baseSha,sourceSha,relativePath,baseline,candidate,submissionRaw,grade,authorizationRaw}){
  boundary(root);
  if(!hex40(baseSha)||!hex40(sourceSha)||relativePath!==path||typeof baseline!=='string'||typeof candidate!=='string'||Buffer.byteLength(candidate)>256*1024||baseline===candidate)throw Error('Task staging scope denied');
  const authorization=parseSyntheticAuthorization(authorizationRaw);
  if(authorization.sourceSha!==sourceSha||authorization.baseSha!==baseSha||authorization.path!==relativePath||authorization.baselineSha256!==sha(baseline))
    throw Error('Synthetic controller authorization binding invalid');
  const authorizationSha256=sha(authorizationRaw);
  // Grade is obtained directly by the trusted controller from the isolated judge.
  // A user/model-supplied grade is never an authorization; this offline mode cannot admit live writes.
  const submission=JSON.parse(submissionRaw);
  if(submission.schema!=='isolated-worker-replay/v1'||submission.mode!=='deterministic-no-provider'||submission.commit!==sourceSha||submission.authorizationSha256!==authorizationSha256||submission.workerArtifact!==candidate||submission.workerArtifactSha256!==sha(candidate)||
    grade?.ok!==true||grade.schema!=='isolated-worker-replay-grade/v1'||grade.mode!==submission.mode||grade.commit!==sourceSha||grade.authorizationSha256!==authorizationSha256||grade.submissionSha256!==sha(submissionRaw)||grade.workerArtifactSha256!==sha(candidate)||grade.positiveControls!==33||grade.negativeControls!==165||grade.trustedQualifications!==0||grade.liveModelCalls!==0)throw Error('Independent synthetic grade binding invalid');
  return {authorization, authorizationSha256, gradeSha256:sha(JSON.stringify(grade)), submissionSha256:sha(submissionRaw)};
}
function claimRecord(input, binding){
  const {baseSha,sourceSha,baseline,candidate}=input;
  const {authorization,authorizationSha256,gradeSha256,submissionSha256}=binding;
  return {schema:'isolated-controller-claim/v1',sourceSha,baseSha,branch,path,baselineSha256:sha(baseline),candidateSha256:sha(candidate),gradeSha256,submissionSha256,authorizationSha256,issueNumber:authorization.issueNumber,assignmentRevision:authorization.assignmentRevision,claimId:authorization.claimId,runId:authorization.runId,attempt:authorization.attempt};
}
function claimPath(root,id,create=false){
  const dir=join(root,'.git','ai-org-synthetic-claims');
  if(create){try{mkdirSync(dir,{mode:0o700});}catch(error){if(error.code!=='EEXIST')throw error;}}
  if(!existsSync(dir))throw Error('No durable synthetic controller claim to reconcile');
  const stat=lstatSync(dir);
  if(!stat.isDirectory()||realpathSync(dir)!==dir)throw Error('Unsafe synthetic claim journal');
  return join(dir,id+'.json');
}
function reserveClaim(root,record){
  const f=claimPath(root,record.claimId,true);
  let fd;
  try { fd=openSync(f,'wx',0o600); } catch(error){if(error.code==='EEXIST')throw Error('Synthetic controller claim already consumed or unresolved');throw error;}
  try{writeFileSync(fd,JSON.stringify(record));fsyncSync(fd);}finally{closeSync(fd);}
  const parent=openSync(join(root,'.git','ai-org-synthetic-claims'),'r');
  try{fsyncSync(parent);}finally{closeSync(parent);}
  const gitDir=openSync(join(root,'.git'),'r');
  try{fsyncSync(gitDir);}finally{closeSync(gitDir);}
}
function verifyClaim(root,record){
  const f=claimPath(root,record.claimId);
  if(!existsSync(f))throw Error('No durable synthetic controller claim to reconcile');
  const stat=lstatSync(f);
  if(!stat.isFile()||stat.nlink!==1||realpathSync(f)!==f||readFileSync(f,'utf8')!==JSON.stringify(record))throw Error('Claim journal binding invalid');
}
function verifiedReceipt(input,record){
  const {root,baseSha,baseline,candidate}=input;
  if(git(root,'symbolic-ref','HEAD').trim()!=='refs/heads/'+branch||!clean(root))throw Error('Incomplete or ambiguous synthetic staging; no replay authorized');
  const head=git(root,'rev-parse','HEAD').trim();
  if(!hex40(head)||git(root,'rev-list','--parents','-n','1',head).trim()!==head+' '+baseSha||git(root,'rev-parse','refs/heads/main').trim()!==baseSha||git(root,'diff','--name-only','-z',baseSha,head)!==path+'\0'||git(root,'ls-tree',baseSha,path).slice(0,11)!=='100644 blob'||git(root,'ls-tree',head,path).slice(0,11)!=='100644 blob'||git(root,'show',baseSha+':'+path)!==baseline||git(root,'show','HEAD:'+path)!==candidate||git(root,'log','-1','--format=%B').trim()!=='Controller staged synthetic verified artifact\n\nAI-Org-Synthetic-Claim: '+sha(JSON.stringify(record)))throw Error('Staged commit provenance mismatch');
  const {schema,...fields}=record;
  return {schema:'isolated-synthetic-stage/v1',...fields,headSha:head,liveWriteAuthorized:false};
}
export function stageSyntheticCommit(input){
  const {root,baseSha,baseline,candidate}=input;
  boundary(root);
  if(git(root,'symbolic-ref','HEAD').trim()!=='refs/heads/main'||git(root,'rev-parse','HEAD').trim()!==baseSha||!clean(root))throw Error('Base changed or working tree is not clean');
  const f=join(root,path),stat=lstatSync(f);
  if(!stat.isFile()||stat.nlink!==1||realpathSync(f)!==f||readFileSync(f,'utf8')!==baseline||git(root,'show','HEAD:'+path)!==baseline)throw Error('Baseline bytes mismatch');
  const binding=validateStaging(input);
  const record=claimRecord(input,binding);
  // The claim is durably consumed BEFORE the first candidate mutation. A crash
  // leaves an unresolved claim (not a reusable authorization).
  reserveClaim(root,record);
  git(root,'switch','-c',branch);
  writeFileSync(f,candidate);
  git(root,'add','--',path);
  if(git(root,'diff','--cached','--name-only','-z')!==path+'\0'||git(root,'show',':'+path)!==candidate)throw Error('Staged bytes or paths mismatch');
  git(root,'commit','-m','Controller staged synthetic verified artifact','-m','AI-Org-Synthetic-Claim: '+sha(JSON.stringify(record)));
  return verifiedReceipt(input,record);
}
// Explicit reconciliation is read-only: return the same verified commit
// after an interrupted receipt publication, never stage or commit again.
// Incomplete/dirty claims remain blocked for inspection rather than guessing.
export function reconcileSyntheticCommit(input){
  const binding=validateStaging(input);
  const record=claimRecord(input,binding);
  verifyClaim(input.root,record);
  return verifiedReceipt(input,record);
}
// Controller builds the throwaway repo; never clones or contacts a remote.
export function initSyntheticStage(root,baseline){
  if(typeof root!=='string'||!isAbsolute(root)||realpathSync(root)!==root||!lstatSync(root).isDirectory()||readdirSync(root).length!==0)throw Error('Fresh empty controller directory required');
  git(root,'init','--initial-branch=main','--template=');
  writeFileSync(join(root,path),baseline);
  git(root,'add','--',path);
  git(root,'commit','-m','Frozen synthetic baseline');
  return git(root,'rev-parse','HEAD').trim();
}
