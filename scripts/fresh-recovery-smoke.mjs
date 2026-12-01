#!/usr/bin/env node
// Read-only current programme recovery; no clone, CLI subprocess, model call or remote write.
import { latestProgrammeCheckpoint, validateProgrammeRecovery } from './recovery-validation.mjs'
const root='https://api.github.com/repos/appsworld2027/parent-plus-ai-org'
const headers={Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'}
async function get(path){
  const response=await fetch(root+path,{headers,redirect:'error',signal:AbortSignal.timeout(15000)})
  if(!response.ok)throw Error('GitHub read unavailable: HTTP '+response.status+' '+path)
  return response.json()
}
async function file(path,ref){
  const r=await get('/contents/'+path+'?ref='+encodeURIComponent(ref))
  if(r.encoding!=='base64'||typeof r.content!=='string'||!r.sha)throw Error('Source file unavailable: '+path)
  return {sha:r.sha,text:Buffer.from(r.content,'base64').toString('utf8')}
}
try{
  const issue=await get('/issues/82')
  if(issue.number!==82||issue.state!=='open'||!Number.isSafeInteger(issue.comments))throw Error('Programme issue unavailable')
  // Bounded newest comments: do not replay the whole conversation. A missing pointer needs refresh.
  const last=Math.max(1,Math.ceil(issue.comments/20)), pages=last===1?[1]:[last-1,last]
  const comments=(await Promise.all(pages.map(page=>get('/issues/82/comments?per_page=20&page='+page)))).flat()
  const checkpoint=latestProgrammeCheckpoint(comments),p=checkpoint.pointer
  const [main,pr,run]=await Promise.all([get('/branches/main'),get('/pulls/'+p.pr),get('/actions/runs/'+p.run.id)])
  const [ledger,agents,charter,standard,decisions]=await Promise.all([
    file(p.ledgerPath,p.schema===2?main.commit.sha:pr.head.sha),file('AGENTS.md',main.commit.sha),file('FOUNDER_OPERATING_CHARTER.md',main.commit.sha),
    file('governance/PERSONAL_OPERATING_STANDARD.md',main.commit.sha),file('governance/decisions/LOG.md',main.commit.sha)
  ])
  if([agents,charter,standard,decisions].some(x=>!x.text.trim()))throw Error('Authoritative source empty')
  const [fixtures,jobs]=p.schema===2?await Promise.all([
    file('governance/ROLE_QUALIFICATION_FIXTURES.json',main.commit.sha),
    get('/actions/runs/'+p.run.id+'/jobs?per_page=100')
  ]):[null,null]
  const result=validateProgrammeRecovery({checkpoint,issue,mainSha:main.commit.sha,pr,run,ledger:ledger.text,fixtures:fixtures?.text,jobs:jobs?.jobs})
  console.log(JSON.stringify({...result,authoritySources:[agents.sha,charter.sha,standard.sha,decisions.sha],newerComments:false,writes:'none',ownerAuthority:'retrieve live Parent Plus owner sources before Parent Plus work'},null,2))
}catch(e){console.error('RECOVERY HOLD: '+String(e.message).slice(0,300));process.exitCode=1}
