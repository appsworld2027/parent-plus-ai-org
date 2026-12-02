import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { validatePacket, template, SECTIONS } from "../scripts/handoff.mjs";
import { buildPack, raciText, raciFor } from "../scripts/onboarding-pack.mjs";

const good = `# Handover — ai:tests — quinn-qa
## Understanding
Goal: 18 locked tests for overdue fees
Constraints: change nothing outside e2e/acceptance/
Traps: fixture student needs feedback by default
Must not touch: app code
Proof: gate PASS on the head commit
## Done
Spec written, gate PASS on 1a2b3c4
## Decisions
Neutralised the default student with a recorded note
## Assumptions
- VERIFIED: fees fixture serves invoices (read feesBackend.ts)
## Traps
Client retries failed reads for ~7 s
## Next must
Challenger: check AC-09 totals
## Next must not
Do not edit the spec
## Open questions
none
## Memory proposals
none
## Session lifecycle
CONTINUE — no measured context telemetry; progress verified from PR head.
## Persistence
VERIFIED — checkpoint commit 1a2b3c4 on refs/heads/ai/contract-fees.
## Resources and next action
Model/token metrics unavailable. Next action: run independent review against commit 1a2b3c4.
`;
test("a complete packet validates", () => assert.equal(validatePacket(good).ok, true, validatePacket(good).problems.join("; ")));
test("missing, empty and evidence-free sections are rejected", () => {
  const r = validatePacket(good.replace(/## Traps\n.*\n/, "").replace("none\n## Memory", "TBD\n## Memory").replace("gate PASS on 1a2b3c4", "did the work"));
  assert.equal(r.ok, false);
  assert.ok(r.problems.some((p) => /missing section '## Traps'/.test(p)));
  assert.ok(r.problems.some((p) => /'## Open questions' is empty/.test(p)));
  assert.ok(r.problems.some((p) => /no evidence/.test(p)));
});
test("understanding must have 5 lines and assumptions must be marked", () => {
  const r = validatePacket(good.replace("Proof: gate PASS on the head commit\n", "").replace("- VERIFIED:", "-"));
  assert.ok(r.problems.some((p) => /needs 5 lines/.test(p))); assert.ok(r.problems.some((p) => /VERIFIED or UNVERIFIED/.test(p)));
});
test("lifecycle and persistence sections require a supported action and durable evidence or portable handover", () => {
  const bad = good.replace("CONTINUE — no measured context telemetry; progress verified from PR head.", "session is fine").replace("VERIFIED — checkpoint commit 1a2b3c4 on refs/heads/ai/contract-fees.", "saved locally").replace("Next action: run independent review", "maybe review later");
  const r = validatePacket(bad);
  assert.ok(r.problems.some((p) => /Session lifecycle.*must record/.test(p)));
  assert.ok(r.problems.some((p) => /Persistence.*durable checkpoint/.test(p)));
  assert.ok(r.problems.some((p) => /Resources and next action.*exact/.test(p)));
  const portable = good.replace("VERIFIED — checkpoint commit 1a2b3c4 on refs/heads/ai/contract-fees.", "UNAVAILABLE — persistence failed; portable handover follows in this packet.");
  assert.equal(validatePacket(portable).ok, true, validatePacket(portable).problems.join("; "));
});
test("template lists every section", () => { const t = template("ai:tests", "quinn-qa"); for (const [n] of SECTIONS) assert.match(t, new RegExp(`## ${n}`)); });
test("onboarding pack: task, role/RACI, contract/handovers, attempt, lessons, memory — in that order", () => {
  const d = mkdtempSync(join(tmpdir(), "pack-")), hb = join(d, "hb"), p = join(d, "p");
  mkdirSync(join(hb, "org/agents"), { recursive: true }); mkdirSync(join(hb, "org/lessons"), { recursive: true });
  mkdirSync(join(p, ".ai-org"), { recursive: true }); mkdirSync(join(p, "docs/ai-memory"), { recursive: true }); mkdirSync(join(p, "docs/product/fees/handoffs"), { recursive: true });
  writeFileSync(join(hb, "org/agents/quinn-qa.md"), "ROLE-CARD"); writeFileSync(join(hb, "org/lessons/quinn-qa.md"), "LESSON-ONE");
  writeFileSync(join(p, ".ai-org/manifest.json"), JSON.stringify({ raci: { "ai:tests": { responsible: "quinn-qa@author", reviewer: "quinn-qa@challenger", accountable: "arjun-cpto" } } }));
  writeFileSync(join(p, "docs/ai-memory/TEST_KNOWLEDGE.md"), "FIXTURE-TRAP"); writeFileSync(join(p, "docs/product/fees/ACCEPTANCE.md"), "CONTRACT-ACS");
  writeFileSync(join(p, "docs/product/fees/handoffs/01-ai-tests-quinn-qa-author.md"), "HANDOVER-ONE");
  writeFileSync(join(d, "attempt.md"), "LAST-RUN-TIMED-OUT"); writeFileSync(join(d, "task.md"), "DO-THE-REVIEW");
  const pack = buildPack({ role: "quinn-qa", stage: "ai:tests", slug: "fees", seat: "challenger", handbook: hb, product: p, attempt: join(d, "attempt.md"), task: join(d, "task.md") });
  const order = ["DO-THE-REVIEW", "ROLE-CARD", "challenger", "quinn-qa@challenger", "CONTRACT-ACS", "HANDOVER-ONE", "LAST-RUN-TIMED-OUT", "LESSON-ONE", "TEST_KNOWLEDGE.md"];
  let at = -1; for (const s of order) { const i = pack.indexOf(s); assert.ok(i > at, `${s} missing or out of order`); at = i; }
  assert.ok(!pack.includes("FIXTURE-TRAP"), "memory contents are not bulk-loaded into the prompt");
  assert.match(pack, /Plan silently and begin work using tools/);
  assert.doesNotMatch(pack, /first output must be|5-line Understanding/);
  const readOnly = buildPack({ role: "quinn-qa", stage: "ai:tests", slug: "fees", handbook: hb, product: p, readOnly: true });
  assert.match(readOnly, /Return only the requested final report/);
  assert.doesNotMatch(readOnly, /first output must be|5-line Understanding/);
  const smallTarget=buildPack({role:"quinn-qa",stage:"ai:tests",slug:"fees",handbook:hb,product:p,max:300,task:join(d,"task.md")});
  assert.match(smallTarget,/DO-THE-REVIEW/);
  assert.match(smallTarget,/Complete source index/);
  assert.match(smallTarget,/Initial context target exceeded/);
});
test("RACI text without a row says single-agent", () => assert.match(raciText(null, "ai:build"), /single-agent/));
test("review and sign-off seats find the ai:tests RACI row", () => {
  const m = { raci: { "ai:tests": { reviewer: "quinn-qa@challenger" } } };
  assert.equal(raciFor(m, "ai:tests-review").reviewer, "quinn-qa@challenger");
  assert.equal(raciFor(m, "ai:tests-signoff").reviewer, "quinn-qa@challenger");
  assert.equal(raciFor(m, "ai:build"), null);
});

test("comment-only handoff cannot manufacture evidence or satisfy sections", () => {
 const commented = "# Handover — ai:tests — quinn-qa\n" + SECTIONS.map(([name]) => "## " + name + "\n" +
  (name==="Understanding" ? "<!-- goal -->\n<!-- constraints -->\n<!-- traps -->\n<!-- boundaries -->\n<!-- proof -->" :
   name==="Done" ? "<!-- PASS on 1a2b3c4 -->" : name==="Assumptions" ? "<!-- VERIFIED -->" :
   name==="Session lifecycle" ? "<!-- CONTINUE -->" : name==="Persistence" ? "<!-- VERIFIED 1a2b3c4 -->" :
   name==="Resources and next action" ? "<!-- unavailable. Next action: test -->" : "<!-- placeholder -->")).join("\n");
 assert.equal(validatePacket(commented).ok,false);
 assert.ok(validatePacket(commented).problems.some(p=>p.includes("section '## Done' is empty")));
 const fake=good.replace("gate PASS on 1a2b3c4","implemented changes <!-- gate PASS on 1a2b3c4 -->");
 assert.ok(validatePacket(fake).problems.some(p=>p.includes("no evidence")));
 assert.ok(validatePacket(good.replace("gate PASS on 1a2b3c4","bypass for now")).problems.some(p=>p.includes("no evidence")));
});
test("duplicate headings and headings hidden inside fences cannot replace a predecessor section",()=>{
 const duplicate=good+"\n## dOnE\nGate PASS on 2a3b4c5.\n";
 assert.ok(validatePacket(duplicate).problems.some(p=>p.includes("duplicate section '## Done'")));
 const fenced=good.replace("Spec written, gate PASS on 1a2b3c4", "Command log:\n```text\n## Traps\nGate PASS on 1a2b3c4\n```");
 assert.equal(validatePacket(fenced).ok,true,validatePacket(fenced).problems.join("; "));
 assert.match(validatePacket(fenced).packet.Done,/Gate PASS on 1a2b3c4/);
 assert.match(validatePacket(fenced).packet.Traps,/Client retries/);
 assert.ok(validatePacket("Unrelated preface\n"+good).problems.some(p=>p.includes("first heading")));
 const hidden=good.replace("## Traps\nClient retries failed reads for ~7 s","<!--\n## Traps\nClient retries failed reads for ~7 s\n-->");
 assert.ok(validatePacket(hidden).problems.some(p=>p.includes("missing section '## Traps'")));
});


test("empty fences cannot satisfy required sections or understanding",()=>{
 const empty=good.replace(/(## Traps\n)[^\n]*/,"$1```text\n```" );
 assert.ok(validatePacket(empty).problems.some(p=>p.includes("section '## Traps' is empty")));
});

test("fence language labels are not evidence",()=>{
 const fake=good.replace("gate PASS on 1a2b3c4", "changes made\n```PASS\nimplemented without evidence\n```");
 assert.ok(validatePacket(fake).problems.some(p=>p.includes("no evidence")));
});
