#!/usr/bin/env node
// Reconcile complete paginated runtime history before any standard routing.
import {readFileSync} from "node:fs";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {pathToFileURL} from "node:url";
export const STAGES=new Set(["ai:discovery","ai:plan","ai:lane-a","ai:lane-b","ai:design","ai:tests","ai:tests-review","ai:tests-signoff","ai:build","ai:database","ai:integration","ai:qa","ai:review","ai:release-ops","ai:fix"]);
const bot=c=>c?.user?.login==="github-actions[bot]"&&c.user.type==="Bot";
export function parseReceipt(c){
 if(!bot(c)||!Number.isSafeInteger(c.id)||c.id<1||!Number.isFinite(Date.parse(c.created_at)))return null;
 const m=String(c.body??"").split(/\r?\n/)[0].match(/^<!-- ai-org:runtime:v1 state=(started|executing|paused|blocked|failed|completed|claimed|dispatch_failed) stage=(ai:[a-z-]+) run=([1-9]\d*) attempt=([1-9]\d*) mode=(standard|readonly)(?: source=([1-9]\d*))? -->$/);
 if(!m||!STAGES.has(m[2])||["claimed","dispatch_failed"].includes(m[1])!==Boolean(m[6])||!Number.isSafeInteger(Number(m[4])))return null;
 return {id:c.id,at:Date.parse(c.created_at),state:m[1],stage:m[2],run:m[3],attempt:Number(m[4]),mode:m[5],source:m[6],body:c.body};
}
export const validTarget=t=>/^(?:[a-f0-9]{40}:[a-f0-9]{40}|issue:[1-9]\d*:[a-f0-9]{64})$/.test(t);
const hash=v=>createHash("sha256").update(JSON.stringify(v)).digest("hex");
const targetOf=r=>{const marks=r.body.split(/\r?\n/).filter(l=>l.startsWith("<!-- ai-org:runtime-target "));const t=marks.length===1?marks[0].match(/^<!-- ai-org:runtime-target (\S+) -->$/)?.[1]:null;return validTarget(t)?t:null;};
// Only a controller-accepted direction can create a new same-stage issue assignment.
function issueRevision(item,comments,stage){
 if(!Number.isSafeInteger(item?.number)||item.number<1||!STAGES.has(stage)||!Array.isArray(comments))throw Error("Invalid issue assignment");
 const marks=comments.filter(c=>bot(c)&&String(c.body??"").startsWith("<!-- ai-org:issue-revision "));
 marks.sort((a,b)=>Date.parse(a.created_at)-Date.parse(b.created_at)||a.id-b.id);
 const latest=marks.at(-1);
 let revision="initial",sourceAt=null,acceptedAt=null;
 if(latest){
  const m=latest.body.split(/\r?\n/)[0].match(/^<!-- ai-org:issue-revision issue=([1-9]\d*) source=([1-9]\d*) digest=([a-f0-9]{64}) -->$/);
  const source=m&&comments.find(c=>String(c.id)===m[2]);
  if(!m||Number(m[1])!==item.number||!source||source.user?.type!=="User"||!/^\/changes\b/i.test(String(source.body??"").trim())||!Number.isFinite(Date.parse(source.created_at))||!Number.isFinite(Date.parse(latest.created_at))||Date.parse(source.created_at)>Date.parse(latest.created_at)||hash(source.body)!==m[3])throw Error("Invalid controller issue revision");
  revision=m[2]+":"+m[3];
  sourceAt=Date.parse(source.created_at);acceptedAt=Date.parse(latest.created_at);
 }
 return {target:"issue:"+item.number+":"+hash([stage,revision]),sourceAt,acceptedAt};
}
export function issueTarget(item,comments,stage){return issueRevision(item,comments,stage).target;}
export function distinctReviewerId(manifest){
 const policy=manifest?.loop?.aiVerdictReviewerIds??{};
 const reviewerId=policy.rex;
 return Number.isSafeInteger(reviewerId)&&Object.values(policy).filter(id=>id===reviewerId).length===1?reviewerId:null;
}
// A legacy successful completion has no assignment target. Only a later, controller-accepted
// founder command bound to this exact issue/stage target can authorize its replacement.
function legacyRevisionAuthorized(comments,last,{issue,stage,target}){
 if(!Number.isSafeInteger(issue)||issue<1||!target.startsWith("issue:"+issue+":")||last.body.split(/\r?\n/).some(l=>l.startsWith("<!-- ai-org:runtime-target")))return false;
 try{const r=issueRevision({number:issue},comments,stage);return r.target===target&&r.sourceAt!==null&&r.sourceAt>last.at&&r.acceptedAt>last.at;}catch{return false;}
}
export const reconciliationDigest=rs=>hash(rs.map(r=>[r.id,r.body]));
// A distinct configured reviewer must explicitly attest independently verified effects.
// Bind the whole historical group, current assignment and exact terminal run; never trust a bot or agent verdict.
function reconciled(comments,rs,{target,issue,reviewerId,authorId},terminal){
 if(!terminal||!validTarget(target)||!Number.isSafeInteger(issue)||issue<1||!Number.isSafeInteger(reviewerId)||reviewerId<1||reviewerId===authorId)return false;
 const last=rs.at(-1),digest=reconciliationDigest(rs);
 const prefix="<!-- ai-org:runtime-reconciled:v1 ";
 const candidates=comments.filter(c=>c.user?.type==="User"&&c.user.id===reviewerId&&String(c.body??"").startsWith(prefix)&&Date.parse(c.created_at)>last.at);
 const matching=candidates.filter(c=>c.body.split(/\r?\n/)[0]===prefix+"issue="+issue+" run="+last.run+" attempt="+last.attempt+" stage="+last.stage+" target="+target+" digest="+digest+" -->"&&/^Verified effects: \S.+/m.test(c.body));
 return matching.length===1;
}
export function selectPriorAttempt(comments,{stage,mode,run,attempt,target="",issue,reviewerId,authorId,recoveryClaim=""},getRun=()=>null){
 if(!Array.isArray(comments)||!STAGES.has(stage)||!["standard","readonly"].includes(mode)||!(/^[1-9]\d*$/.test(String(run)))||!(/^[1-9]\d*$/.test(String(attempt))))throw Error("Invalid prior-attempt inputs");
 const records=[], problems=[], groups=new Map();
 if(recoveryClaim&&!/^[1-9]\d*$/.test(String(recoveryClaim)))throw Error("Invalid recovery claim ID");
 for(const c of comments){
  if(!bot(c)||!String(c.body??"").startsWith("<!-- ai-org:runtime:v1"))continue;
  const r=parseReceipt(c);if(!r){problems.push("Malformed authenticated runtime receipt "+String(c.id));continue;}
  if(r.mode!==mode||(r.run===String(run)&&r.attempt===Number(attempt)))continue;
  records.push(r);
 }
 records.sort((a,b)=>a.at-b.at||a.id-b.id);
 for(const r of records){const key=r.run+":"+r.attempt+":"+r.stage; if(!groups.has(key))groups.set(key,[]);groups.get(key).push(r);}
 const claims=records.filter(r=>r.state==="claimed");
 const claimId=r=>{const marks=r.body.split(/\r?\n/).filter(l=>l.startsWith("<!-- ai-org:runtime-recovery-claim "));return marks.length===1?marks[0].match(/^<!-- ai-org:runtime-recovery-claim ([1-9]\d*) -->$/)?.[1]:null;};
 const exactTerminal=(r,conclusion)=>{try{const status=getRun(r.run,r.attempt);return status&&String(status.id)===r.run&&status.run_attempt===r.attempt&&status.status==="completed"&&status.conclusion===conclusion;}catch{return false;}};
 if(recoveryClaim&&records.some(r=>claimId(r)===String(recoveryClaim)))problems.push("Recovery claim already linked to a historical execution; cannot be reused");
 if(recoveryClaim&&!claims.some(r=>String(r.id)===String(recoveryClaim)&&r.stage===stage))problems.push("Recovery claim missing or wrong stage");
 for(const rs of groups.values()){
  const last=rs.at(-1),states=new Set(rs.map(r=>r.state));
  const prefix="Run "+last.run+" attempt "+last.attempt+" stage "+last.stage+": ";
  let status;try{status=getRun(last.run,last.attempt);}catch{status=null;}
  const terminal=status&&String(status.id)===last.run&&status.run_attempt===last.attempt&&status.status==="completed";
  const historicalTarget=targetOf(last)||targetOf(records.find(r=>String(r.id)===last.source)??{body:""})||target;
  const uncertain=states.has("claimed")||states.has("dispatch_failed")||states.has("failed")||states.has("executing")&&last.state!=="completed"||!terminal||last.state!=="completed"&&last.state!=="started"&&last.state!=="paused";
  if(uncertain&&reconciled(comments,rs,{target:historicalTarget,issue,reviewerId,authorId},terminal))continue;
  const reconciliationHint="; reconciliation issue="+issue+" target="+historicalTarget+" digest="+reconciliationDigest(rs);
  if(states.has("claimed")||states.has("dispatch_failed")){
   const source=records.find(r=>String(r.id)===last.source);
   const claim=rs.length===1&&last.state==="claimed"?last:null;
   if(claim&&source&&source.stage===claim.stage&&["started","paused"].includes(source.state)&&targetOf(source)&&source.at<=claim.at&&terminal&&status.conclusion==="success"){
    const linked=records.filter(r=>claimId(r)===String(claim.id)&&r.at>=claim.at);
    const linkedRuns=new Set(linked.map(r=>r.run+":"+r.attempt));
    const fulfilled=linkedRuns.size===1&&linked.every(r=>r.stage===claim.stage&&targetOf(r)===targetOf(source))&&linked.some(r=>r.state==="completed"&&exactTerminal(r,"success"))&&!linked.some(r=>r.state==="failed");
    if(fulfilled)continue;
    if(!linked.length&&String(recoveryClaim)===String(claim.id)&&source.stage===stage&&targetOf(source)===target)continue;
   }
   problems.push(prefix+"dispatch claim requires reconciliation; source "+(source?.id??"missing")+reconciliationHint);continue;
  }
  if(states.has("failed")||states.has("executing")&&last.state!=="completed"){
   problems.push(prefix+"possible writes require explicit reconciliation"+reconciliationHint);continue;
  }

  if(last.state==="completed"&&terminal&&status.conclusion==="success"&&!states.has("failed")){
   if(last.stage===stage){const prior=targetOf(last);
    if((!prior&&!legacyRevisionAuthorized(comments,last,{issue,stage,target}))||!target||prior===target){problems.push(prefix+"completed same-stage target requires a new verified revision");continue;}}
   continue;
  }
  if(!states.has("executing")&&last.state==="started"&&terminal&&["cancelled","timed_out"].includes(status.conclusion))continue;
  if(!states.has("executing")&&last.state==="paused"&&terminal&&status.conclusion==="failure")continue;
  if(!states.has("started")&&!states.has("executing")&&last.state==="blocked"&&terminal&&status.conclusion==="success")continue;
  problems.push(prefix+"unverified terminal state or effects"+reconciliationHint);
 }
 const evidence=records.map(r=>"Receipt "+r.id+" ("+r.stage+", run "+r.run+"/"+r.attempt+"): "+r.body).join("\n\n");
 return {disposition:problems.length?"HOLD":records.length?"RESUME":"FRESH",problems,evidence};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{
  const [file,stage,mode,run,attempt,target="",itemFile,recoveryClaim=""]=process.argv.slice(2),repo=process.env.GITHUB_REPOSITORY;
  if(!/^[\w.-]+\/[\w.-]+$/.test(repo??""))throw Error("Missing repository");
  const item=JSON.parse(readFileSync(itemFile,"utf8"));
  let manifest={};
  try{manifest=JSON.parse(readFileSync(".ai-org/manifest.json","utf8"));}catch(e){if(e.code!=="ENOENT")throw e;}
  const reviewerId=distinctReviewerId(manifest);
  const result=selectPriorAttempt(JSON.parse(readFileSync(file,"utf8")),{stage,mode,run,attempt,target,issue:item.number,authorId:item.user?.id,reviewerId,recoveryClaim},(id,n)=>JSON.parse(execFileSync("gh",["api",`repos/${repo}/actions/runs/${id}/attempts/${n}`],{encoding:"utf8",timeout:15000})));
  process.stdout.write(result.evidence);
  if(result.disposition==="HOLD"){console.error("Recovery HOLD: "+result.problems.join("; "));process.exitCode=2;}
 }catch(e){console.error(String(e.message));process.exitCode=1;}
}
