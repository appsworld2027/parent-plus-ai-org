#!/usr/bin/env node
// contract-lock — enforces AGENTS.md §7A rule 4 ("locked goalposts").
// A build/fix PR may not touch locked acceptance tests; a contract PR (label ai:contract)
// may contain only the contract docs and its tests; a delivery PR (label ai:delivery = contract + merged build,
// the final stacked PR) may contain app code, but its locked tests must be exactly those of its contract commit
// and no build commit may have touched them; no PR may skip or focus tests.
import { DEFAULT_PRODUCT_DOCS_FOLDER, normalizeProductDocsFolder, resolveProductDocsFolder } from "./product-docs.mjs";
import { execFileSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { realpathSync } from "node:fs";

// True when this file is the program being run (also through symlinked paths such as a mounted handbook).
function isMain(url) { try { return !!process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(url)); } catch { return false; } }

export const DEFAULT_LOCKED_PATHS = ["tests/acceptance/"];
export const CONTRACT_DOC_PATHS = ["docs/product/", "docs/ai-memory/"];
const contractDocPaths = docsFolder => [`${normalizeProductDocsFolder(docsFolder)}/`, "docs/ai-memory/"]; // contract docs, handovers, CPTO-approved memory
const SKIP_PATTERNS = [
  /\b(?:it|test|describe)\.(?:skip|only|fixme|todo)\s*\(/,
  /\bx(?:it|test|describe)\s*\(/,
];
const TEST_FILE = /(\.(test|spec)\.[cm]?[jt]sx?$)|(^|\/)(e2e|tests?|__tests__)\//;

const under = (path, prefixes) => prefixes.some((p) => path.startsWith(p));

// changes: [{ status, path }]; addedLines: { [path]: string[] }; removedLines: { [path]: string[] }; labels: string[]
// commits: [{ sha, files: string[] }] non-merge commits base..HEAD, newest first (delivery PRs only).
// lockedDrift: locked files that differ between the newest contract commit and HEAD (delivery PRs only).
export const isContractCommit = (files, lockedPaths, docsFolder = DEFAULT_PRODUCT_DOCS_FOLDER) =>
  files.length > 0 && files.some((f) => under(f, lockedPaths)) && files.every((f) => under(f, lockedPaths) || under(f, contractDocPaths(docsFolder)));

// Bounded lexical heuristic for direct Node assert and expect matcher calls.
// This deliberately does not attempt to prove test semantics or evaluate code.
// A changed/disappeared recognized assertion requires independent review.
function lexicalTokens(source) {
  const tokens = [];
  for (let i = 0; i < source.length;) {
    const c = source[i], next = source[i + 1];
    if (/\s/.test(c)) { i++; continue; }
    if (c === "/" && next === "/") {
      i += 2; while (i < source.length && source[i] !== "\n" && source[i] !== "\r") i++;
      continue;
    }
    if (c === "/" && next === "*") {
      const end = source.indexOf("*/", i + 2);
      i = end === -1 ? source.length : end + 2; continue;
    }
    if (c === "'" || c === '"' || c === "\x60") {
      const from = i++;
      while (i < source.length) {
        if (source[i] === "\\") { i += 2; continue; }
        if (source[i++] === c) break;
      }
      tokens.push({ kind: "literal", value: source.slice(from, i) }); continue;
    }
    // Treat conventional regex literals in expression-start positions as opaque.
    // Division and dynamic templates are not fully parsed by this heuristic.
    if (c === "/" && (!tokens.length || ["=", "(", "[", "{", ",", ":", ";", "return", "!", "&", "|", "?", "~", "^", "<", ">", "typeof", "void", "delete", "throw", "case", "yield", "await", "in", "instanceof"].includes(tokens.at(-1).value) && tokens.at(-2)?.value !== ".")) {
      const from = i++; let inClass = false;
      while (i < source.length && source[i] !== "\n" && source[i] !== "\r") {
        if (source[i] === "\\") { i += 2; continue; }
        if (source[i] === "[") inClass = true;
        if (source[i] === "]") inClass = false;
        if (source[i++] === "/" && !inClass) { while (/[a-z]/i.test(source[i] || "")) i++; break; }
      }
      tokens.push({ kind: "literal", value: source.slice(from, i) }); continue;
    }
    const identifier = /^[A-Za-z_$][\w$]*/.exec(source.slice(i));
    if (identifier) { tokens.push({kind:"id",value:identifier[0]}); i += identifier[0].length; continue; }
    const number = /^\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/.exec(source.slice(i));
    if (number) { tokens.push({kind:"literal",value:number[0]}); i += number[0].length; continue; }
    tokens.push({kind:"punct",value:c}); i++;
  }
  return tokens;
}

const canonical = tokens => JSON.stringify(tokens.map(t => [t.kind,t.value]));
function matchingEnd(t, start) {
  if (t[start]?.value !== "(") return -1;
  const stack = [")"], close = {"(":")","[":"]","{":"}"};
  for (let i = start+1; i < t.length; i++) {
    if (t[i].kind !== "punct") continue;
    const v = t[i].value;
    if (Object.hasOwn(close,v)) stack.push(close[v]);
    else if ([")","]","}"].includes(v)) {
      if (stack.pop() !== v) return -1;
      if (!stack.length) return i;
    }
  }
  return -1;
}
function argsOf(tokens) {
  const out = [[]]; let depth = 0;
  for (const t of tokens) {
    if (t.kind === "punct") {
      if (["(","[","{"].includes(t.value)) depth++;
      if ([")","]","}"].includes(t.value)) depth--;
      if (t.value === "," && depth === 0) { out.push([]); continue; }
    }
    out.at(-1).push(t);
  }
  return out;
}
function unwrapParentheses(tokens) {
  let t=tokens || [];
  while(t.length>2 && t[0]?.value==="(" && matchingEnd(t,0)===t.length-1) t=t.slice(1,-1);
  return t;
}
function simpleSame(a,b) {
  a=unwrapParentheses(a); b=unwrapParentheses(b);
  return a?.length === 1 && b?.length === 1 &&
    (a[0].kind === "id" || a[0].kind === "literal") && canonical(a) === canonical(b);
}
const directBoolean = t => {
  const tokens=unwrapParentheses(t);
  return tokens.length===1 && tokens[0].kind==="id" && ["true","false"].includes(tokens[0].value) ? tokens[0].value==="true" : null;
};
const directTrue=t=>directBoolean(t)===true;
function extractAssertions(source) {
  const t = lexicalTokens(source), result = [], parseErrors=[];
  const simpleEquality = new Set(["equal","strictEqual","deepEqual","deepStrictEqual","toBe","toEqual","toStrictEqual"]);
  for (let i = 0; i < t.length; i++) {
    if (t[i].kind !== "id" || !["assert","expect"].includes(t[i].value) ||
      [".","function","class"].includes(t[i-1]?.value)) continue;
    const api = t[i].value;
    let j=i+1, method=null, modifiers=[], matcherArgs=null;
    if (api === "assert" && t[j]?.value === "." && t[j+1]?.kind === "id") {
      method=t[j+1].value; j+=2;
    }
    const callEnd=matchingEnd(t,j);
    if (callEnd===-1) { if(t[j]?.value==="(") parseErrors.push("unbalanced "+api+" call"); continue; }
    const args=argsOf(t.slice(j+1,callEnd));
    let last=callEnd;
    if (api === "expect") {
      j=callEnd+1;
      while (t[j]?.value==="." && t[j+1]?.kind==="id") {
        const name=t[j+1].value; j+=2;
        if (t[j]?.value==="(") {
          const end=matchingEnd(t,j); if(end===-1){parseErrors.push("unbalanced expect matcher "+name);break;}
          method=name; matcherArgs=argsOf(t.slice(j+1,end)); last=end; break;
        }
        modifiers.push(name);
      }
      if (!method || !matcherArgs) continue;
    }
    const bool=directBoolean(args[0]);
    const constMatcher=bool!==null && ["toBeTruthy","toBeFalsy"].includes(method) && (modifiers.includes("not") ? (method==="toBeTruthy"?!bool:bool) : (method==="toBeTruthy"?bool:!bool));
    const trivial = api==="assert"
      ? ((!method || method==="ok") && directTrue(args[0])) ||
        (simpleEquality.has(method) && simpleSame(args[0],args[1]))
      : constMatcher || (!modifiers.includes("not") && simpleEquality.has(method) && simpleSame(args[0],matcherArgs[0]));
    result.push({ signature:canonical(t.slice(i,last+1)), trivial });
  }
  return { assertions:result, parseErrors };
}
function counts(assertions) {
  const map=new Map();
  for(const a of assertions)map.set(a.signature,(map.get(a.signature)||0)+1);
  return map;
}
function checkAssertionIntegrity(addedLines,removedLines,path,lockedPaths,baseRef,headRef,git,status,independentReviewApproved=false,requireIndependentReview=true,reviewedAssertionChanges=[],developmentAssertionChanges=[]) {
  if (!TEST_FILE.test(path) && !under(path,lockedPaths)) return [];
  let before=(removedLines[path]||[]).join("\n"), after=(addedLines[path]||[]).join("\n");
  // Git failures other than known absence are not silently treated as empty files.
  if (git && baseRef && headRef) {
    before=status==="A"?"":git("show",baseRef+":"+path);
    after=status==="D"?"":git("show",headRef+":"+path);
  }
  const oldParsed=extractAssertions(before), newParsed=extractAssertions(after);
  const oldAssertions=oldParsed.assertions, newAssertions=newParsed.assertions;
  const oldCounts=counts(oldAssertions), newCounts=counts(newAssertions), violations=[];
  if(git && baseRef && headRef) {
    for(const error of [...new Set([...oldParsed.parseErrors,...newParsed.parseErrors])])
      violations.push("Assertion parse-error in "+path+": "+error+" (independent review needed)");
  }
  if (newAssertions.some(a=>a.trivial && (newCounts.get(a.signature)||0)>(oldCounts.get(a.signature)||0)))
    violations.push("Trivial assertion added in "+path+" (independent review needed)");
  if ([...oldCounts].some(([signature,count])=>(newCounts.get(signature)||0)<count)) {
    if (independentReviewApproved) reviewedAssertionChanges.push(path);
    else if (requireIndependentReview) violations.push("Recognized assertion changed or removed in "+path+" (independent review needed)");
    else developmentAssertionChanges.push(path);
  }
  return violations;
}

const metrics=["branches","lines","functions","statements"];
function parseJestThresholds(text) {
  if (!text) return new Map();
  const config=JSON.parse(text)?.jest?.coverageThreshold;
  const values=new Map();
  if(!config || typeof config!=="object" || Array.isArray(config))return values;
  for (const [scope,limits] of Object.entries(config)) {
    if (!limits || typeof limits!=="object" || Array.isArray(limits)) continue;
    for (const metric of metrics) {
      const value=limits[metric];
      if(typeof value==="number" && Number.isFinite(value))
        values.set(JSON.stringify([scope,metric]),{scope,metric,value});
    }
  }
  return values;
}
function checkPackageJsonThresholds(path,baseRef,headRef,git,status) {
  if(path!=="package.json" || !git || !baseRef || !headRef)return [];
  const before=parseJestThresholds(status==="A"?"":git("show",baseRef+":package.json"));
  const after=parseJestThresholds(status==="D"?"":git("show",headRef+":package.json"));
  const violations=[];
  for(const [key,old] of before){
    const current=after.get(key);
    const name="Jest coverage threshold "+old.scope+"."+old.metric+" in package.json";
    if(!current)violations.push(name+" removed (independent review needed)");
    else if((old.value<0)!==(current.value<0))
      violations.push(name+" changed threshold units (independent review needed)");
    else if(current.value<old.value)
      // Percent minimum and a negative maximum-uncovered-count both weaken as the number decreases.
      violations.push(name+" lowered/relaxed from "+old.value+" to "+current.value+" (independent review needed)");
  }
  return violations;
}
function checkTestFileDeletion(changes, lockedPaths) {
  return changes.filter(({status,path})=>status==="D"&&(TEST_FILE.test(path)||under(path,lockedPaths)))
    .map(({path})=>"Test file deleted or moved out of its prior path: "+path+" (independent review needed)");
}

export function checkContractLock({ changes, addedLines = {}, removedLines = {}, labels = [], lockedPaths = DEFAULT_LOCKED_PATHS, commits = [], lockedDrift = [], docsFolder = DEFAULT_PRODUCT_DOCS_FOLDER, baseRef, headRef, git, independentReviewApproved = false, requireIndependentReview = true }) {
  docsFolder = normalizeProductDocsFolder(docsFolder);
  const isDeliveryPR = labels.includes("ai:delivery");
  const isContractPR = labels.includes("ai:contract") && !isDeliveryPR;
  const violations = [];

  if (isDeliveryPR) {
    const contract = commits.find((c) => isContractCommit(c.files, lockedPaths, docsFolder));
    if (!contract) violations.push(`Delivery PR has no contract commit (only ${docsFolder}/ + locked tests) in its history`);
    for (const c of commits) {
      if (isContractCommit(c.files, lockedPaths, docsFolder)) continue;
      for (const f of c.files) if (under(f, lockedPaths)) violations.push(`Build commit ${c.sha.slice(0, 7)} changed locked test: ${f}`);
    }
    // Check lockedDrift for modifications, deletions, and renames away from locked paths
    for (const f of lockedDrift) violations.push(`Locked test differs from the approved contract commit: ${f}`);
  }

  for (const { status, path } of changes) {
    if (isDeliveryPR) continue;
    if (!isContractPR && under(path, lockedPaths)) {
      violations.push(`Locked acceptance test ${status === "D" ? "deleted" : "changed"} in a non-contract PR: ${path}`);
    }
    if (isContractPR && !under(path, lockedPaths) && !under(path, contractDocPaths(docsFolder))) {
      violations.push(`Contract PR may only contain the contract (${docsFolder}/) and its tests: ${path}`);
    }
  }

  // Skip/focus detection (existing)
  for (const [path, lines] of Object.entries(addedLines)) {
    if (!TEST_FILE.test(path) && !under(path, lockedPaths)) continue;
    for (const line of lines) {
      if (SKIP_PATTERNS.some((re) => re.test(line))) {
        violations.push(`Test skipped or focused in ${path}: ${line.trim()}`);
      }
    }
  }

  // Assertion integrity checks. Development callers may defer independent
  // approval for recognized assertion corrections; parse errors, trivial
  // assertions, skip/focus detection, coverage floors and test deletion remain enforced.
  const reviewedAssertionChanges = [];
  const developmentAssertionChanges = [];
  const statusByPath = new Map(changes.map(c=>[c.path,c.status]));
  for (const path of new Set([...Object.keys(addedLines), ...Object.keys(removedLines)])) {
    const status=statusByPath.get(path);
    violations.push(...checkAssertionIntegrity(addedLines, removedLines, path, lockedPaths, baseRef, headRef, git,status,independentReviewApproved,requireIndependentReview,reviewedAssertionChanges,developmentAssertionChanges));
    try { violations.push(...checkPackageJsonThresholds(path,baseRef,headRef,git,status)); }
    catch(e) { if(e instanceof SyntaxError) violations.push("Coverage configuration parse-error in "+path+" (independent review needed)"); else throw e; }
  }

  // Test file deletion check
  violations.push(...checkTestFileDeletion(changes, lockedPaths));

  return { ok: violations.length === 0, isContractPR, isDeliveryPR, violations, reviewedAssertionChanges, developmentAssertionChanges };
}

export function parseNameStatus(text) {
  const changes = [];
  for (const raw of text.split("\n")) {
    if (!raw.trim()) continue;
    const [status, ...paths] = raw.split("\t");
    for (const path of paths) changes.push({ status: status[0], path });
  }
  return changes;
}

// CLI output uses NUL delimiters and --no-renames: each record has one path.
function parseNameStatusZ(text) {
  if (!text) return [];
  const parts = text.split("\0");
  if (parts.pop() !== "" || parts.length % 2 !== 0) throw Error("Unexpected git name-status format");
  const changes = [];
  for (let i = 0; i < parts.length; i += 2) {
    if (!/^[AMDUTX]$/.test(parts[i]) || !parts[i+1]) throw Error("Unexpected git status record");
    changes.push({ status: parts[i], path: parts[i+1] });
  }
  return changes;
}

export function parseAddedLines(diffText) {
  const added = {};
  let current = null;
  for (const line of diffText.split("\n")) {
    if (line.startsWith("+++ ")) {
      current = line === "+++ /dev/null" ? null : line.slice(6);
      if (current) added[current] ??= [];
    } else if (current && line.startsWith("+")) {
      added[current].push(line.slice(1));
    }
  }
  return added;
}

export function parseRemovedLines(diffText) {
  const removed = {};
  let current = null;
  for (const line of diffText.split("\n")) {
    if (line.startsWith("--- ")) {
      current = line === "--- /dev/null" ? null : line.slice(6);
      if (current) removed[current] ??= [];
    } else if (current && line.startsWith("-")) {
      removed[current].push(line.slice(1));
    }
  }
  return removed;
}

function getChangedTestPaths(changes, lockedPaths) {
  const testPaths = new Set();
  for (const { status, path } of changes) {
    if (path === 'package.json' || TEST_FILE.test(path) || under(path, lockedPaths)) {
      testPaths.add(path);
    }
  }
  return testPaths;
}

function buildDiffMapsForPaths(paths, baseRef, headRef, git) {
  const addedLines = Object.create(null);
  const removedLines = Object.create(null);
  for (const path of paths) {
    // Use the exact NUL-delimited name, not the quoted or tab-terminated diff header.
    const diffText = git("--literal-pathspecs", "diff", "--no-renames", "--no-ext-diff", "--no-color", "-U0", baseRef, headRef, "--", path);
    const added = [], removed = [];
    let inHunk = false;
    for (const line of diffText.split("\n")) {
      if (line.startsWith("@@ ")) { inHunk = true; continue; }
      if (!inHunk) continue;
      if (line.startsWith("+")) added.push(line.slice(1));
      else if (line.startsWith("-")) removed.push(line.slice(1));
    }
    addedLines[path] = added;
    removedLines[path] = removed;
  }
  return { addedLines, removedLines };
}

function main() {
  const base = process.env.BASE_REF || "origin/main";
  const head = process.env.CONTRACT_LOCK_HEAD || "HEAD";
  const labels = (process.env.PR_LABELS || "").split(",").map((s) => s.trim()).filter(Boolean);
  const reviewHeadSha = (process.env.INDEPENDENT_REVIEW_COMMIT_SHA || "").toLowerCase();
  const prHeadSha = (process.env.PR_HEAD_SHA || "").toLowerCase();
  const reviewLogin = (process.env.INDEPENDENT_REVIEWER || "").toLowerCase();
  const prAuthor = (process.env.PR_AUTHOR || "").toLowerCase();
  const independentReviewApproved = process.env.INDEPENDENT_REVIEW_APPROVED === "true"
    && /^[a-f0-9]{40}$/.test(prHeadSha)
    && reviewHeadSha === prHeadSha
    && Boolean(reviewLogin)
    && reviewLogin !== prAuthor;
  const requireIndependentReview = process.env.REQUIRE_INDEPENDENT_REVIEW !== "false";
  const lockedPaths = (process.env.CONTRACT_LOCK_PATHS || DEFAULT_LOCKED_PATHS.join(","))
    .split(",").map((s) => s.trim()).filter(Boolean)
    .map((p) => (p.endsWith("/") ? p : p + "/"));
  const git = (...args) => execFileSync("git", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  const manifestPath = ".ai-org/manifest.json";
  const manifest = git("ls-tree", "--name-only", base, "--", manifestPath).trim()
    ? JSON.parse(git("show", `${base}:${manifestPath}`)) : {};
  const docsFolder = resolveProductDocsFolder(manifest);

  // Get merge base for accurate diffs
  const mergeBase = git("merge-base", base, head).trim();

  // Use -z --no-renames for reliable path parsing (renames become D+A)
  const nameStatusText = git("diff", "--name-status", "-z", "--no-renames", `${mergeBase}...${head}`);
  const changes = parseNameStatusZ(nameStatusText);

  // Build diff maps only for test/locked paths using per-path diffs
  const testPaths = getChangedTestPaths(changes, lockedPaths);
  const { addedLines, removedLines } = buildDiffMapsForPaths(testPaths, mergeBase, head, git);

  let commits = [], lockedDrift = [];
  if (labels.includes("ai:delivery")) {
    const shas = git("log", "--no-merges", "--format=%H", `${mergeBase}..${head}`).split("\n").filter(Boolean);
    commits = shas.map((sha) => ({ sha, files: git("diff-tree", "--no-commit-id", "--name-only", "-z", "--no-renames", "-r", sha).split("\0").filter(Boolean) }));
    const contract = commits.find((c) => isContractCommit(c.files, lockedPaths, docsFolder));
    if (contract) {
      lockedDrift = git("diff", "--name-only", "-z", "--no-renames", contract.sha, head, "--", ...lockedPaths).split("\0").filter(Boolean);
    }
  }

  const result = checkContractLock({
    changes,
    addedLines,
    removedLines,
    labels,
    lockedPaths,
    commits,
    lockedDrift,
    docsFolder,
    baseRef: mergeBase,
    headRef: head,
    git,
    independentReviewApproved,
    requireIndependentReview
  });

  const kind = result.isDeliveryPR ? "delivery PR" : result.isContractPR ? "contract PR" : "build/fix PR";
  const header = `contract-lock: ${result.ok ? "PASS" : "FAIL"} (${kind}; ` +
    `base ${base}; locked: ${lockedPaths.join(", ")}; ${changes.length} changed files; ` +
    `independent review ${independentReviewApproved ? "approved" : requireIndependentReview ? "required but not approved" : "deferred for development"})`;
  let configurationNote="";
  if(!git("ls-tree","--name-only",head,"--","package.json").trim()) configurationNote="Jest package.json coverage thresholds: not configured";
  else {
    try { if(!parseJestThresholds(git("show",head+":package.json")).size) configurationNote="Jest package.json coverage thresholds: not configured"; }
    catch(e) { if(!(e instanceof SyntaxError)) throw e; configurationNote="Jest package.json coverage thresholds: parse-error"; }
  }
  const reviewedNote = result.reviewedAssertionChanges.length
    ? "Independently reviewed assertion corrections accepted: " + result.reviewedAssertionChanges.join(", ")
    : "";
  const developmentNote = result.developmentAssertionChanges.length
    ? "Recognized assertion corrections accepted under development policy; independent evaluation remains launch debt: " + result.developmentAssertionChanges.join(", ")
    : "";
  const body = [...result.violations.map((v) => `- ${v}`),reviewedNote,developmentNote,configurationNote].filter(Boolean).join("\n");
  console.log(header + (body ? "\n" + body : ""));
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### ${header}\n${body || "No violations."}\n` +
      (result.ok ? "" : "\nFix: never edit locked tests in a build PR. See AGENTS.md §7A rule 4.\n"));
  }
  process.exit(result.ok ? 0 : 1);
}

if (isMain(import.meta.url)) main();
