import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { pathToFileURL } from "node:url";
import { STAGE_ROLE } from "./agent-router.mjs";
import { extractReadonlyReport } from "./extract-readonly-report.mjs";

const candidatePattern = /^([a-z0-9][a-z0-9._-]{0,63}\/[A-Za-z0-9][A-Za-z0-9._:/+-]{0,255})(?:@(off|low|medium|high|xhigh|max))?$/;
function exactRouteModel(route) {
  const model = route.free_model;
  if (typeof model !== "string" || !candidatePattern.test(model) ||
      model.includes("@") || route.free_provider !== model.split("/")[0]) return false;

  // The canonical router builds this list from current eligible routes for the
  // assigned seat. The workflow records the model that passed adapter preflight
  // in free_model and strips its optional reasoning-effort suffix.
  return Array.isArray(route.free_worker_candidates) && route.free_worker_candidates.some(candidate =>
    typeof candidate === "string" && candidate.match(candidatePattern)?.[1] === model
  );
}
const FILE = new URL("../governance/ROLE_QUALIFICATION_FIXTURES.json", import.meta.url);
export const fixtures = JSON.parse(readFileSync(FILE, "utf8"));
export function fixtureFor(id) {
  const f = fixtures.find(x => x.id === id);
  if (!f || STAGE_ROLE[f.stage] !== f.role) throw Error("Unknown or invalid fixture");
  return f;
}
export const fixtureHash = f => createHash("sha256").update(JSON.stringify(f)).digest("hex");
export function prepareFixture(id) {
  const f = fixtureFor(id);
  const keys = Object.keys(f.expected).join(", ");
  const types = Object.entries(f.expected).map(([key, value]) => `${key}:${typeof value}`).join(", ");
  const prompt = "Synthetic qualification " + f.id + " (" + f.role + "). No real data or tools. " + f.task +
    "\nUse EXACT JSON keys " + keys + ". Use these exact JSON value types (key:type): " + types +
    ". Keep enum and identifier values as JSON strings; use JSON booleans and numbers for their fields. Do not coerce types. Output a single line starting QUALIFICATION_JSON: followed by a JSON object with only those fields. Do not reveal hidden answers or invoke tools.";
  const promptHash = createHash("sha256").update(prompt).digest("hex");
  return { fixture: f.id, version: f.version, role: f.role, stage: f.stage, fixtureHash: fixtureHash(f), promptHash, prompt };
}
export function scoreFixture(id, report, route = {}, metadata = {}) {
  const f = fixtureFor(id);
  const prepared = prepareFixture(id);
  const markers = report.split(/\r?\n/).map(s => s.trim()).filter(s => s.startsWith("QUALIFICATION_JSON:"));
  let answer = null;
  if (markers.length === 1) {
    try {
      const raw=markers[0].slice("QUALIFICATION_JSON:".length);
      const parsed=JSON.parse(raw);
      // JSON.parse silently accepts duplicate keys. The answer is a flat
      // primitive object, so reject duplicate/escaped-equivalent keys before scoring.
      const keys=[...raw.matchAll(/("(?:\\.|[^"\\])*")\s*:/g)].map(m=>JSON.parse(m[1]));
      if(keys.length===new Set(keys).size && parsed && keys.length===Object.keys(parsed).length)answer=parsed;
    } catch {}
  }
  if (!answer || typeof answer !== "object" || Array.isArray(answer)) answer = null;
  const checks = Object.entries(f.expected).map(([field, value]) => ({ field, passed: !!answer && Object.hasOwn(answer, field) && Object.is(answer[field], value) }));
  const exactShape = !!answer && Object.keys(answer).length === checks.length;
  const routeMatched = route.action === "run" && route.engine === "free" && route.role === f.role && route.stage === f.stage &&
    exactRouteModel(route);
  const objectiveChecksPassed = exactShape && checks.every(c => c.passed);
  return { schema:1, fixture:f.id, version:f.version, fixtureHash:fixtureHash(f), promptHash:prepared.promptHash, role:f.role, stage:f.stage,
    mode:"synthetic-readonly", provider:route.free_provider || route.free_model?.split("/")[0] || null, model:route.free_model || null,
    checks, exactShape, routeMatched, objectiveChecksPassed, passed:objectiveChecksPassed && routeMatched,
    trustedQualification:false, independentQualityAssessment:"not-assessed", billingStatus:"provider-billing-unverified", handbookSha:metadata.handbookSha, runId:metadata.runId, attempt:metadata.attempt, repository:metadata.repository };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [, , action, id, logPath, routePath, sha] = process.argv;
  if (action === "prepare") console.log(JSON.stringify(prepareFixture(id)));
  else if (action === "score") {
    let report = "";
    try { report = extractReadonlyReport(readFileSync(logPath,"utf8")); } catch {}
    const route = JSON.parse(readFileSync(routePath,"utf8"));
    const result = scoreFixture(id, report, route, {handbookSha:sha, runId:process.env.GITHUB_RUN_ID, attempt:process.env.GITHUB_RUN_ATTEMPT, repository:process.env.GITHUB_REPOSITORY});
    console.log(JSON.stringify(result,null,2));
    if (!result.passed) process.exitCode = 1;
  } else throw Error("Expected prepare or score");
}
