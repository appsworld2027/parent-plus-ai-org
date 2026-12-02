// Trusted controller-only staging candidate. Intentionally local synthetic Git only:
// no remote URL, GitHub token, arbitrary argv, hooks, provider, product or release.
import {execFileSync} from 'node:child_process';
import {realpathSync,readFileSync,writeFileSync,lstatSync} from 'node:fs';
import {isAbsolute,join} from 'node:path';
import {createHash} from 'node:crypto';
import {parseSyntheticAuthorization} from './isolated-worker-authorization.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const hex40=x=>typeof x==='string'&&/^[a-f0-9]{40}$/.test(x);
const git=(root,...args)=>execFileSync('/usr/bin/git',['-C',root,'-c','core.hooksPath=/dev/null','-c','core.autocrlf=false',...args],{
  encoding:'utf8',timeout:5000,maxBuffer:1024*1024,env:{PATH:'/usr/bin:/bin',HOME:'/nonexistent',GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',GIT_TERMINAL_PROMPT:'0',GIT_AUTHOR_NAME:'Synthetic controller',GIT_AUTHOR_EMAIL:'synthetic-controller@example.invalid',GIT_COMMITTER_NAME:'Synthetic controller',GIT_COMMITTER_EMAIL:'synthetic-controller@example.invalid'},stdio:['ignore','pipe','pipe']});
const clean=root=>git(root,'status','--porcelain=v1','--untracked-files=all')==='';
const branch='candidate/isolated-worker-proof', path='answer.json';
function boundary(root){
  if(typeof root!=='string'||!isAbsolute(root)||realpathSync(root)!==root||git(root,'rev-parse','--show-toplevel').trim()!==root||!lstatSync(join(root,'.git')).isDirectory()||git(root,'remote')!=='')throw Error('Only a standalone synthetic Git repository without a remote is permitted');
}
export function stageSyntheticCommit({root,baseSha,sourceSha,relativePath,baseline,candidate,submissionRaw,grade,authorizationRaw}){
  boundary(root);
  if(!hex40(baseSha)||!hex40(sourceSha)||relativePath!==path||typeof baseline!=='string'||typeof candidate!=='string'||Buffer.byteLength(candidate)>256*1024||baseline===candidate)throw Error('Task staging scope denied');
  if(git(root,'symbolic-ref','HEAD').trim()!=='refs/heads/main'||git(root,'rev-parse','HEAD').trim()!==baseSha||!clean(root))throw Error('Base changed or working tree is not clean');
  const f=join(root,path),stat=lstatSync(f);
  if(!stat.isFile()||stat.nlink!==1||realpathSync(f)!==f||readFileSync(f,'utf8')!==baseline||git(root,'show','HEAD:'+path)!==baseline)throw Error('Baseline bytes mismatch');
  const authorization=parseSyntheticAuthorization(authorizationRaw);
  if(authorization.sourceSha!==sourceSha||authorization.baseSha!==baseSha||authorization.path!==relativePath||authorization.baselineSha256!==sha(baseline))
    throw Error('Synthetic controller authorization binding invalid');
  const authorizationSha256=sha(authorizationRaw);
  // Grade is obtained directly by the trusted controller from the isolated judge.
  // A user/model-supplied grade is never an authorization; this offline mode cannot admit live writes.
  const submission=JSON.parse(submissionRaw);
  if(submission.schema!=='isolated-worker-replay/v1'||submission.mode!=='deterministic-no-provider'||submission.commit!==sourceSha||submission.authorizationSha256!==authorizationSha256||submission.workerArtifact!==candidate||submission.workerArtifactSha256!==sha(candidate)||
    grade?.ok!==true||grade.schema!=='isolated-worker-replay-grade/v1'||grade.mode!==submission.mode||grade.commit!==sourceSha||grade.authorizationSha256!==authorizationSha256||grade.submissionSha256!==sha(submissionRaw)||grade.workerArtifactSha256!==sha(candidate)||grade.positiveControls!==33||grade.negativeControls!==165||grade.trustedQualifications!==0||grade.liveModelCalls!==0)throw Error('Independent synthetic grade binding invalid');
  git(root,'switch','-c',branch);
  writeFileSync(f,candidate);
  git(root,'add','--',path);
  if(git(root,'diff','--cached','--name-only','-z')!==path+'\0'||git(root,'show',':'+path)!==candidate)throw Error('Staged bytes or paths mismatch');
  git(root,'commit','-m','Controller staged synthetic verified artifact');
  const head=git(root,'rev-parse','HEAD').trim();
  if(git(root,'rev-parse','HEAD^').trim()!==baseSha||git(root,'rev-parse','refs/heads/main').trim()!==baseSha||git(root,'diff','--name-only','-z',baseSha,head)!==path+'\0'||git(root,'show','HEAD:'+path)!==candidate||!clean(root))throw Error('Staged commit provenance mismatch');
  return {schema:'isolated-synthetic-stage/v1',sourceSha,baseSha,headSha:head,branch,path,baselineSha256:sha(baseline),candidateSha256:sha(candidate),gradeSha256:sha(JSON.stringify(grade)),submissionSha256:sha(submissionRaw),authorizationSha256,issueNumber:authorization.issueNumber,assignmentRevision:authorization.assignmentRevision,claimId:authorization.claimId,runId:authorization.runId,attempt:authorization.attempt,liveWriteAuthorized:false};
}
// Controller builds the throwaway repo; never clones or contacts a remote.
export function initSyntheticStage(root,baseline){
  git(root,'init','--initial-branch=main');
  writeFileSync(join(root,path),baseline);
  git(root,'add','--',path);
  git(root,'commit','-m','Frozen synthetic baseline');
  return git(root,'rev-parse','HEAD').trim();
}
