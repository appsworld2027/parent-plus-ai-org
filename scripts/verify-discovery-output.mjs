import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { readProductDocsFolder } from "./product-docs.mjs";

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const SHA = /^[0-9a-f]{40}$/;
const MARK = /(?:^|\n)<!-- ai-org:contract-candidate ([a-z0-9]+(?:-[a-z0-9]+)*) -->\s*$/;
const READY = /(?:^|\n)Verified remote contract commit: `([0-9a-f]{40})` \(candidate comment ([1-9][0-9]*)\)\.\n\n<!-- ai-org:contract-ready ([a-z0-9]+(?:-[a-z0-9]+)*) -->\s*$/;
const DOCS = ["SUMMARY.md", "ACCEPTANCE.md", "PRODUCT_THINKING.md"];
const fail = reason => ({ok:false, reason});
export const isWorkflowBot = c => c?.user?.login === "github-actions[bot]" && c.user.type === "Bot";
const positiveId = id => Number.isSafeInteger(Number(id)) && Number(id) > 0;
const content = text => typeof text === "string" ? text.replace(/\s+/g," ").trim() : "";

// The same assignment is consumed by both the worker and controller. The old
// controller-generated stage line is supported for already-open backlog issues.
export function discoveryFeatureSlug({body="",title=""}={}) {
  const fields=[...(body || "").matchAll(/^Feature slug:[ \t]*([^\r\n]*)\r?$/gm)].map(m=>m[1].trim());
  const legacy=(body || "").match(/^Stage: discovery — backlog item `([a-z0-9]+(?:-[a-z0-9]+)*)`(?: \([^\r\n]*\))?\r?$/m)?.[1];
  const titleSlug=(title || "").match(/^Discovery:.* \[([a-z0-9]+(?:-[a-z0-9]+)*)\]$/)?.[1];
  if (fields.length) {
    if (fields.length!==1 || !SLUG.test(fields[0]) || (legacy && legacy!==fields[0]) || (titleSlug && titleSlug!==fields[0])) return "";
    return fields[0];
  }
  return legacy && legacy===titleSlug ? legacy : "";
}

export function verifyDiscoveryOutput({before, after, expectedSlug="", baseline, resolveContract, isAncestor}) {
  if (!Array.isArray(before) || !Array.isArray(after)) return fail("comment evidence unavailable");
  if (!SLUG.test(expectedSlug)) return fail("invalid or missing assigned feature slug");
  if (baseline?.slug!==expectedSlug || (baseline.head!==null && !SHA.test(baseline.head)) ||
      !baseline.files || typeof baseline.files!=="object" || Array.isArray(baseline.files) ||
      (baseline.head===null && Object.keys(baseline.files).length!==0) ||
      (baseline.head!==null && DOCS.some(doc=>!Object.hasOwn(baseline.files,doc) || (baseline.files[doc]!==null && typeof baseline.files[doc]!=="string")))) return fail("pre-run exact contract evidence unavailable");
  const ids = new Set(before.map(c => String(c.id)));
  if (after.some(c => c?.id != null && !ids.has(String(c.id)) && typeof c.body === "string" && /<!-- ai-org:contract-ready [a-z0-9-]+ -->/.test(c.body))) return fail("premature contract-ready marker; only the workflow may publish it");
  const fresh = after.filter(c => positiveId(c?.id) && !ids.has(String(c.id)) && isWorkflowBot(c) && typeof c.body === "string" && MARK.test(c.body));
  if (fresh.length !== 1) return fail("expected exactly one new bot contract-candidate report");
  const report = fresh[0];
  const marker = report.body.match(MARK);
  const slug = marker[1];
  if (slug !== expectedSlug) return fail("report slug does not match the assigned feature");
  if (!report.body.slice(0, marker.index).trim()) return fail("contract report has no substantive body");
  let contract;
  try { contract = resolveContract(slug); } catch { return fail("remote contract branch or artifacts unavailable"); }
  if (!contract || !SHA.test(contract.head)) return fail("remote contract head unavailable");
  for (const doc of DOCS) {
    if (!content(contract.files?.[doc])) return fail("missing or empty " + doc);
  }
  if (baseline.head===contract.head) return fail("remote contract head has not advanced");
  if (baseline.head!==null) {
    try {
      if (typeof isAncestor!=="function" || !isAncestor(baseline.head,contract.head)) return fail("remote contract branch did not advance from its pre-run head");
    } catch { return fail("remote contract ancestry unavailable"); }
    if (!DOCS.some(doc=>content(baseline.files[doc])!==content(contract.files[doc]))) return fail("contract documents have no substantive delta");
  }
  return {ok:true, slug, head:contract.head, commentId:String(report.id)};
}

export function renderVerifiedReport(result, after) {
  if (!result.ok || !SHA.test(result.head) || !SLUG.test(result.slug) || !positiveId(result.commentId)) throw new Error("cannot publish an unverified contract");
  const report=after.find(c=>String(c.id)===result.commentId);
  const marker=report?.body?.match(MARK);
  if (!isWorkflowBot(report) || !marker || marker[1]!==result.slug || !report.body.slice(0,marker.index).trim()) throw new Error("report evidence changed");
  return report.body.slice(0,marker.index).trim()+"\n\nVerified remote contract commit: `"+result.head+"` (candidate comment "+result.commentId+").\n\n<!-- ai-org:contract-ready "+result.slug+" -->\n";
}

// A mere mention, candidate marker, forged user footer, or report for another
// issue is not a workflow verification. Require the precise published format
// and the preceding same-issue candidate that the workflow copied.
export function verifiedContractReady(comment, comments, expectedSlug) {
  if (!SLUG.test(expectedSlug || "") || !isWorkflowBot(comment) || !positiveId(comment.id)) return null;
  const match=typeof comment.body==="string" && comment.body.match(READY);
  if (!match || match[3]!==expectedSlug || Number(match[2])>=Number(comment.id)) return null;
  const result={ok:true,head:match[1],commentId:match[2],slug:match[3]};
  try {
    if (renderVerifiedReport(result,comments).trimEnd()!==comment.body.trimEnd()) return null;
  } catch { return null; }
  return {slug:result.slug,head:result.head,commentId:result.commentId};
}

const runGit=(cwd,args)=>execFileSync("git",args,{cwd,encoding:"utf8",stdio:["ignore","pipe","pipe"],maxBuffer:1024*1024}).trim();
function readRemoteContract(slug,cwd,docsFolder,allowAbsent=false) {
  if (!SLUG.test(slug)) throw new Error("invalid slug");
  const git=args=>runGit(cwd,args);
  const ref="refs/heads/ai/contract-"+slug;
  let remote;
  try { remote=git(["ls-remote","--exit-code","--heads","origin",ref]); }
  catch(e) {
    // ls-remote status 2 specifically means no matching ref. An outage or
    // auth error must not be mistaken for a new branch.
    if (allowAbsent && e.status===2) return {head:null,files:{}};
    throw e;
  }
  const [remoteHead,remoteRef]=remote.split("\t");
  if (!SHA.test(remoteHead) || remoteRef!==ref) throw Error("exact remote ref unavailable");
  git(["fetch","--no-tags","origin",ref]);
  const head=git(["rev-parse","--verify","FETCH_HEAD^{commit}"]);
  if (head!==remoteHead) throw Error("remote ref changed during verification");
  const files=Object.fromEntries(DOCS.map(doc=>{
    const path=docsFolder+"/"+slug+"/"+doc;
    const entry=git(["ls-tree",head,"--",path]);
    if (!entry && allowAbsent) return [doc,null];
    if (!/^100(?:644|755) blob [0-9a-f]{40}\t/.test(entry)) throw Error("contract document is not a regular file: "+path);
    return [doc,git(["show",head+":"+path])];
  }));
  return {head,files};
}
export function snapshotRemoteContract(slug,cwd=process.cwd()) {
  const docsFolder=readProductDocsFolder(cwd);
  return {slug,docsFolder,...readRemoteContract(slug,cwd,docsFolder,true)};
}
export function resolveRemoteContract(slug,cwd=process.cwd(),docsFolder=readProductDocsFolder(cwd)) {
  return readRemoteContract(slug,cwd,docsFolder);
}
export function isRemoteAncestor(before,after,cwd=process.cwd()) {
  if (!SHA.test(before) || !SHA.test(after)) throw Error("invalid commit");
  try { runGit(cwd,["merge-base","--is-ancestor",before,after]); return true; }
  catch(e) { if(e.status===1) return false; throw e; }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const json=path=>JSON.parse(readFileSync(path,"utf8"));
  const [command,...args]=process.argv.slice(2);
  if (command==="slug") {
    const slug=discoveryFeatureSlug(json(args[0]));
    if (slug) console.log(slug); else process.exitCode=1;
  } else if (command==="snapshot") {
    try { console.log(JSON.stringify(snapshotRemoteContract(args[0]))); }
    catch { console.error("could not capture authoritative pre-run branch evidence"); process.exitCode=1; }
  } else {
    const [afterPath,expectedSlug="",reportPath,baselinePath]=args;
    let result;
    try {
      const baseline=json(baselinePath);
      if (baseline.docsFolder!==readProductDocsFolder()) throw Error("contract docs root changed");
      const after=json(afterPath);
      result=verifyDiscoveryOutput({before:json(command),after,expectedSlug,baseline,
        resolveContract:slug=>resolveRemoteContract(slug,process.cwd(),baseline.docsFolder),isAncestor:isRemoteAncestor});
      if (result.ok && reportPath) writeFileSync(reportPath,renderVerifiedReport(result,after));
    } catch { result=fail("could not read authoritative comment or baseline evidence"); }
    console.log(JSON.stringify(result));
    process.exitCode=result.ok?0:1;
  }
}
