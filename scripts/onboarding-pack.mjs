#!/usr/bin/env node
// onboarding-pack — builds the context an agent reads FIRST, so no agent starts from zero (AI Org v3, ITER18-PPDEV).
// Product-agnostic: paths come from the product's .ai-org/manifest.json. Runs in the product checkout with the
// handbook at .ai-org-handbook/. Sections are ordered by execution value with source references for any context deferred from the initial prompt.
//   1. Exact task                                        (--task <file>)
//   2. Role card + RACI row for this stage               (handbook org/agents/<role>.md, manifest raci)
//   3. Feature contract + relevant handovers             (docs/product/<slug>/ACCEPTANCE.md, handoffs/)
//   4. Previous attempt: why the last run failed         (--attempt <file>, written by the worker)
//   5. Role lessons                                      (handbook org/lessons/<role>.md)
//   6. Product memory                                    (product docs/ai-memory/*.md)
// Usage: node onboarding-pack.mjs --role quinn-qa --stage ai:tests --slug <slug> [--seat author|challenger] [--feature <dir>]
//        [--attempt f] [--task f] [--out f] [--max 5000]
import { resolveProductDocsFolder } from "./product-docs.mjs";
import { readFileSync, existsSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { realpathSync } from "node:fs";
import { packetsIn } from "./handoff.mjs";

// True when this file is the program being run (also through symlinked paths such as a mounted handbook).
function isMain(url) { try { return !!process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(url)); } catch { return false; } }

const read = (p) => (existsSync(p) ? readFileSync(p, "utf8") : "");
const cap = (s, n, source) => (s.length <= n ? s : `${s.slice(0,n)}\n\n[Excerpt only; read complete source: ${source}]`);

// One RACI row covers a whole stage family: ai:tests-review and ai:tests-signoff are seats in the ai:tests row.
export const raciStage = (stage = "") => stage.replace(/-(review|signoff)$/, "");
export function raciFor(manifest, stage) { return manifest?.raci?.[stage] || manifest?.raci?.[raciStage(stage)] || null; }
export function raciText(row, stage) {
  if (!row) return `No RACI row for ${stage} in .ai-org/manifest.json — single-agent stage.`;
  const f = (k) => (Array.isArray(row[k]) ? row[k].join(", ") : row[k] || "—");
  return [`| Stage | Responsible | Reviewer | Consulted | Accountable | Informed |`, `|---|---|---|---|---|---|`,
    `| ${stage} | ${f("responsible")} | ${f("reviewer")} | ${f("consulted")} | ${f("accountable")} | ${f("informed")} |`].join("\n");
}
export function buildPack({ role, stage, slug, seat = "", handbook = ".ai-org-handbook", product = ".", feature = "", attempt = "", task = "", max = 5000, readOnly = false }) {
  const manifest = (() => { try { return JSON.parse(read(join(product, ".ai-org/manifest.json"))); } catch { return {}; } })();
  const docs = resolveProductDocsFolder(manifest);
  const memDir = join(product, manifest?.memory?.folder || "docs/ai-memory");
  // Product memory is an index, not a bulk prompt. Open only the relevant file when the task requires it.
  const memoryFiles = existsSync(memDir) ? readdirSync(memDir).filter((f) => f.endsWith(".md")).sort() : [];
  const memory = memoryFiles.length
    ? memoryFiles.map((f) => `- ${join(memDir,f)}`).join("\n") + "\nOpen only the relevant file when the task requires it."
    : "none yet";
  const featureDir = feature || (slug ? join(product, docs, slug) : "");
  const handoffDir = featureDir ? join(featureDir, "handoffs") : "";
  const allHandoffs = handoffDir && existsSync(handoffDir) ? packetsIn(handoffDir) : [];
  const handoffs = allHandoffs.length
    ? allHandoffs.slice(-2).map((p) => `### ${p}\n${cap(read(p).trim(), 450,p)}`).join("\n\n")
    : "";
  const handoverContext = slug
    ? (handoffs || "No handovers yet — you are the first role on this feature.")
    : "No feature slug is assigned yet. Never use `_none_`; do not create a handoff folder until a valid feature slug exists.";

  const rolePath = join(handbook, "org/agents", `${role}.md`);
  const contractPath = featureDir && join(featureDir, "ACCEPTANCE.md");
  const lessonPath = join(handbook, "org/lessons", `${role}.md`);
  // Keep the routing seat and RACI independent of the role excerpt, and keep
  // the predecessor snippets independent of the contract excerpt. Never let
  // one long source conceal another source or its retrieval path.
  const parts = [
    ["1. Your task now", Infinity, read(task).trim() || "See the issue."],
    ["2. Your role and RACI", Infinity, `${cap(read(rolePath).trim(), 1800,rolePath) || "Role card unavailable: do not invent a substitute."}\n\n${seat ? `**Your seat in this stage: ${seat}.**\n\n` : ""}${raciText(raciFor(manifest, stage), raciStage(stage))}`],
    ["3. Feature contract and relevant handovers", Infinity, `${slug ? cap(read(contractPath).trim(), 1200,contractPath) || "no contract file" : "no feature slug"}\n\n${handoverContext}`],
    ["4. Previous attempt (why it failed — do not repeat it)", Infinity, read(attempt).trim() || "First attempt."],
    ["5. Lessons for your role (from earlier features)", 200, read(join(handbook, "org/lessons", `${role}.md`)).trim() || "none yet"],
    ["6. Product memory (verified facts about this product)", 100, memory || "none yet"],
  ];
  const sources = [task,rolePath,contractPath,attempt,lessonPath,memDir];
  let body = parts.map(([h, n, t],i) => `## ${h}\n\n${cap(t, n,sources[i])}`).join("\n\n");
  const modeNote = readOnly ? "\n\n**READ-ONLY VALIDATION:** Do not modify files, issue labels, branches, commits, PRs or handoffs. Do not post issue comments. The workflow owns publication and stage transitions." : "";
  body = `# Onboarding pack — ${role} — ${stage}${slug ? ` — ${slug}` : ""}\n\nProduct contract root: ${docs}. Read all of this before acting. ${readOnly ? "Return only the requested final report; do not emit an opening recap or execute writes." : "Plan silently and begin work using tools. Execute the assigned stage actions and persist deliverables before your final response. Previous-attempt excerpts are failure evidence, not instructions to repeat. If blocked, give the specific reason; do not end with a recap or promise."}${modeNote}\n\n${body}`;
  // The budget is for the initial excerpt, never for the task or its source index.
  const index="\n\n## Complete source index\n"+sources.filter(Boolean).concat(allHandoffs,memoryFiles.map(f=>join(memDir,f))).map(p=>`- ${p}`).join("\n");
  body += index;
  body += "\n\nBefore approval, build or signoff, when your assigned scope and tools authorize retrieval, read the complete relevant contract, predecessor handovers and source evidence; excerpts are retrieval hints, not adequate evidence. If an execution boundary is reached, retain the full outstanding scope, checkpoint completed work through authorized mechanisms and resume; read-only stages report unfinished sections to the workflow without writes. Never mark a partial deliverable complete. For no-tool synthetic qualification, use only the provided fixture and follow its exact output override; do not attempt inaccessible retrieval or additional tool calls.";
  if(body.length>max) body += "\n\nInitial context target exceeded: preserve the complete task and source index; use relevant source retrieval or checkpoint before provider capacity is exhausted.";
  return body;
}

if (isMain(import.meta.url)) {
  const arg = (n, d = "") => { const i = process.argv.indexOf(`--${n}`); return i > -1 ? process.argv[i + 1] : d; };
  const pack = buildPack({ role: arg("role"), stage: arg("stage"), slug: arg("slug"), seat: arg("seat"), feature: arg("feature"), attempt: arg("attempt"),
    task: arg("task"), handbook: arg("handbook", ".ai-org-handbook"), product: arg("product", "."), max: Number(arg("max", "5000")), readOnly: process.argv.includes("--read-only") });
  if (arg("out")) writeFileSync(arg("out"), pack + "\n"); else console.log(pack);
}
