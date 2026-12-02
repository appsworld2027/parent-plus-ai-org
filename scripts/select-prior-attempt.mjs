#!/usr/bin/env node
// Reconcile complete paginated runtime history before any standard routing.
import {readFileSync} from "node:fs";
import {execFileSync} from "node:child_process";
import {pathToFileURL} from "node:url";
export const STAGES=new Set(["ai:discovery","ai:plan","ai:lane-a","ai:lane-b","ai:design","ai:tests","ai:tests-review","ai:tests-signoff","ai:build","ai:database","ai:integration","ai:qa","ai:review","ai:release-ops","ai:fix"]);
const bot=c=>c?.user?.login==="github-actions[bot]"&&c.user.type==="Bot";
export function parseReceipt(c){
 if(!bot(c)||!Number.isSafeInteger(c.id)||c.id<1||!Number.isFinite(Date.parse(c.created_at)))return null;
 const m=String(c.body??"").split(/\r?\n/)[0].match(/^<!-- ai-org:runtime:v1 state=(started|executing|paused|blocked|failed|completed|claimed|dispatch_failed) stage=(ai:[a-z-]+) run=([1-9]\d*) attempt=([1-9]\d*) mode=(standard|readonly)(?: source=([1-9]\d*))? -->$/);
 if(!m||!STAGES.has(m[2])||["claimed","dispatch_failed"].includes(m[1])!==Boolean(m[6])||!Number.isSafeInteger(Number(m[4])))return null;
 return {id:c.id,at:Date.parse(c.created_at),state:m[1],stage:m[2],run:m[3],attempt:Number(m[4]),mode:m[5],source:m[6],body:c.body};
}
export function selectPriorAttempt(comments,{stage,mode,run,attempt,target=""},getRun=()=>null){
 if(!Array.isArray(comments)||!STAGES.has(stage)||!["standard","readonly"].includes(mode)||!(/^[1-9]\d*$/.test(String(run)))||!(/^[1-9]\d*$/.test(String(attempt))))throw Error("Invalid prior-attempt inputs");
 const records=[], problems=[], groups=new Map();
 for(const c of comments){
  if(!bot(c)||!String(c.body??"").startsWith("<!-- ai-org:runtime:v1"))continue;
  const r=parseReceipt(c);if(!r){problems.push("Malformed authenticated runtime receipt "+String(c.id));continue;}
  if(r.mode!==mode||(r.run===String(run)&&r.attempt===Number(attempt)))continue;
  records.push(r);
 }
 records.sort((a,b)=>a.at-b.at||a.id-b.id);
 for(const r of records){const key=r.run+":"+r.attempt+":"+r.stage; if(!groups.has(key))groups.set(key,[]);groups.get(key).push(r);}
 for(const rs of groups.values()){
  const last=rs.at(-1),states=new Set(rs.map(r=>r.state));
  const prefix="Run "+last.run+" attempt "+last.attempt+" stage "+last.stage+": ";
  if(states.has("claimed")||states.has("dispatch_failed")){
   const source=records.find(r=>String(r.id)===last.source);
   problems.push(prefix+"dispatch claim requires reconciliation; source "+(source?.id??"missing"));continue;
  }
  if(states.has("failed")||states.has("executing")&&last.state!=="completed"){
   problems.push(prefix+"possible writes require explicit reconciliation");continue;
  }
  let status;try{status=getRun(last.run,last.attempt);}catch{status=null;}
  const terminal=status&&String(status.id)===last.run&&status.run_attempt===last.attempt&&status.status==="completed";
  if(last.state==="completed"&&terminal&&status.conclusion==="success"&&!states.has("failed")){
   if(last.stage===stage){const marks=last.body.split(/\r?\n/).filter(l=>l.startsWith("<!-- ai-org:runtime-target "));const prior=marks.length===1?marks[0].match(/^<!-- ai-org:runtime-target ([a-f0-9]{40}:[a-f0-9]{40}) -->$/)?.[1]:null;
    if(!prior||!target||prior===target){problems.push(prefix+"completed same-stage target requires a new verified revision");continue;}}
   continue;
  }
  if(!states.has("executing")&&last.state==="started"&&terminal&&["cancelled","timed_out"].includes(status.conclusion))continue;
  if(!states.has("executing")&&last.state==="paused"&&terminal&&status.conclusion==="failure")continue;
  if(!states.has("started")&&!states.has("executing")&&last.state==="blocked"&&terminal&&status.conclusion==="success")continue;
  problems.push(prefix+"unverified terminal state or effects");
 }
 const evidence=records.map(r=>"Receipt "+r.id+" ("+r.stage+", run "+r.run+"/"+r.attempt+"): "+r.body).join("\n\n");
 return {disposition:problems.length?"HOLD":records.length?"RESUME":"FRESH",problems,evidence};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{
  const [file,stage,mode,run,attempt,target=""]=process.argv.slice(2),repo=process.env.GITHUB_REPOSITORY;
  if(!/^[\w.-]+\/[\w.-]+$/.test(repo??""))throw Error("Missing repository");
  const result=selectPriorAttempt(JSON.parse(readFileSync(file,"utf8")),{stage,mode,run,attempt,target},(id,n)=>JSON.parse(execFileSync("gh",["api",`repos/${repo}/actions/runs/${id}/attempts/${n}`],{encoding:"utf8",timeout:15000})));
  process.stdout.write(result.evidence);
  if(result.disposition==="HOLD"){console.error("Recovery HOLD: "+result.problems.join("; "));process.exitCode=2;}
 }catch(e){console.error(String(e.message));process.exitCode=1;}
}
