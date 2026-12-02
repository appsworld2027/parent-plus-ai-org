#!/usr/bin/env node
// Builds the founder dashboard (site/index.html) from GitHub issues, PRs, workflow runs
// and orchestration/task-events.jsonl. Read-only: it never changes GitHub.
// Env: GH_TOKEN (optional for public repos), AI_ORG_REPO, ENGINE_FREE ("true"/"false").
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { currentAdmissionState, latestProgrammeCheckpoint, validateProgrammeRecovery } from "./recovery-validation.mjs";

const TOKEN = process.env.GH_TOKEN || process.env.GITHUB_TOKEN || "";
const ORG_REPO = process.env.AI_ORG_REPO || "appsworld2027/parent-plus-ai-org";
const engines = { "Qualified free model routing (via FCC, owner receipt)": process.env.ENGINE_FREE === "true" };
const projects = JSON.parse(readFileSync("org/projects.json", "utf8")).projects;

const CANONICAL = "appsworld2027/parent-plus-ai-org";
const sha40 = value => typeof value === "string" && /^[a-f0-9]{40}$/.test(value);
const repoName = value => typeof value === "string" && /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(value);
const itemLink = (repo, kind, id) => repoName(repo) && Number.isSafeInteger(id) && id > 0 ? `https://github.com/${repo}/${kind}/${id}` : null;

const STAGES = [
  ["ai:founder-decision", "Decision requested (label)", "Founder"],
  ["ai:founder-test", "Founder test requested (label)", "Founder"],
  ["ai:discovery", "Discovery", "Maya"],
  ["ai:plan", "Planning", "Arjun"],
  ["ai:tests", "Acceptance tests", "Quinn"],
  ["ai:tests-review", "Test challenge", "Rex"],
  ["ai:tests-signoff", "Test sign-off", "Arjun"],
  ["ai:contract", "Contract lock", "Arjun"],
  ["ai:build", "Building", "Dev / Tara / Ravi"],
  ["ai:qa", "QA", "Quinn"],
  ["ai:review", "Review", "Rex"],
  ["ai:delivery", "Delivery", "Sam"],
  ["ai:release", "Release checks", "Sam"],
  ["ai:fix", "Fixing", "Dev"],
  ["ai:blocked", "Blocked", "Kiran / Leela"],
];

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const ago = (iso) => {
  if (typeof iso !== "string" || !iso.trim()) return "unknown time";
  const m = Math.round((Date.now() - new Date(iso)) / 60000);
  if (!Number.isFinite(m) || m < 0) return "unknown time";
  return m < 60 ? `${m}m ago` : m < 2880 ? `${Math.round(m / 60)}h ago` : `${Math.round(m / 1440)}d ago`;
};

async function gh(path) {
  const r = await fetch(`https://api.github.com/${path}`, {
    headers: { Accept: "application/vnd.github+json", "User-Agent": "appsworld-dashboard", ...(TOKEN ? { Authorization: `Bearer ${TOKEN}` } : {}) },
    signal: AbortSignal.timeout(15000), redirect: "error",
  });
  if (!r.ok) throw new Error(`GET ${path} -> HTTP ${r.status}`);
  return r.json();
}

function events() {
  const f = "orchestration/task-events.jsonl";
  if (!existsSync(f)) return [];
  return readFileSync(f, "utf8").trim().split("\n").filter(Boolean).slice(-15).reverse().map((l) => {
    try { const value = JSON.parse(l); return value && typeof value === "object" ? value : { message: "Invalid event record" }; } catch { return { message: "Invalid event record" }; }
  });
}

// Bounded pagination. A failed or truncated inventory never means "zero".
async function openItems(repo) {
  const items = [];
  const seen = new Set();
  for (let page = 1; page <= 10; page++) {
    let batch;
    try { batch = await gh(`repos/${repo}/issues?state=open&per_page=100&page=${page}`); }
    catch { return { items, complete: false, reason: "Open items unavailable or partially read" }; }
    if (!Array.isArray(batch) || batch.length > 100) return { items, complete: false, reason: "Invalid open-item inventory" };
    for (const it of batch) {
      if (!Number.isSafeInteger(it?.number) || it.number < 1 || seen.has(it.number)) return { items, complete: false, reason: "Open-item inventory changed during paging" };
      seen.add(it.number);
      items.push(it);
    }
    if (batch.length < 100) return { items, complete: true };
  }
  return { items, complete: false, reason: "Open-item inventory truncated at 1,000" };
}

async function load(repo) {
  const [inventory, runs] = await Promise.allSettled([
    openItems(repo),
    gh(`repos/${repo}/actions/runs?per_page=10`),
  ]);
  const items = inventory.status === "fulfilled" ? inventory.value.items : [];
  const errors = [];
  if (inventory.status !== "fulfilled") errors.push("Open items unavailable");
  else if (!inventory.value.complete) errors.push(inventory.value.reason || "Open-item inventory incomplete");
  if (runs.status !== "fulfilled" || !Array.isArray(runs.value?.workflow_runs)) errors.push("Recent runs unavailable");
  const issueComplete = inventory.status === "fulfilled" && inventory.value.complete;
  const rawRuns = runs.status === "fulfilled" && Array.isArray(runs.value?.workflow_runs) ? runs.value.workflow_runs : [];
  // A malformed run row must not erase valid founder labels or all run evidence.
  const seenRunIds = new Set();
  const runList = [];
  let malformedRuns = 0;
  for (const run of rawRuns) {
    if (!Number.isSafeInteger(run?.id) || run.id < 1 || seenRunIds.has(run.id) ||
        typeof run.name !== "string" || typeof run.status !== "string") { malformedRuns++; continue; }
    seenRunIds.add(run.id);
    if (!sha40(run.head_sha) || typeof run.head_branch !== "string" ||
        !Number.isFinite(Date.parse(run.updated_at)) ||
        (run.status === "completed" && typeof run.conclusion !== "string")) malformedRuns++;
    runList.push({ ...run,
      head_sha: sha40(run.head_sha) ? run.head_sha : null,
      head_branch: typeof run.head_branch === "string" ? run.head_branch : null,
      updated_at: typeof run.updated_at === "string" ? run.updated_at : null,
      conclusion: typeof run.conclusion === "string" ? run.conclusion : null,
    });
  }
  if (malformedRuns) errors.push(`${malformedRuns} invalid or incomplete recent run row(s); observations partial`);
  const cards = [];
  let conflicts = 0, malformed = 0;
  for (const it of items) {
    if (typeof it.title !== "string" || !Array.isArray(it.labels) || it.labels.some(l => typeof l?.name !== "string" || !l.name.trim())) { malformed++; continue; }
    const names = it.labels.map((l) => l.name);
    const stages = STAGES.filter(([l]) => names.includes(l));
    if (!stages.length) continue;
    if (stages.length > 1) conflicts++;
    const stage = stages.length > 1 ? ["conflict", "Conflicting labels", "Reconcile evidence"] : stages[0];
    cards.push({
      repo, stage: stage[0], owner: stage[2], number: it.number, title: it.title,
      url: itemLink(repo, it.pull_request ? "pull" : "issues", it.number),
      stageLabels: stages.map(s => s[0]),
      kind: it.pull_request ? "PR" : "Issue", updated: it.updated_at,
      lane: names.includes("lane:a") ? "Lane A · Kiran" : names.includes("lane:b") ? "Lane B · Leela" : "",
      engine: names.includes("engine:free") ? "Free route label (unverified)" : "",
    });
  }
  if (conflicts) errors.push(`${conflicts} item(s) have conflicting stage labels; reconcile before routing or requesting founder action`);
  if (malformed) errors.push(`${malformed} item(s) have invalid title or labels; inventory incomplete`);
  return { repo, cards, runs: runList, issueComplete: issueComplete && !malformed, conflicts, errors };
}

const repos = [...new Set([ORG_REPO, ...projects.map((p) => p.repo)])];
const results = await Promise.all(repos.map((r) => load(r).catch(() => ({ repo: r, errors: ["Inventory unavailable"], issueComplete: false, cards: [], runs: [] }))));
const complete = results.every(r => r.issueComplete);
const knownRepos = results.filter(r => r.issueComplete).length;
let admission;
try {
  admission = currentAdmissionState(readFileSync("governance/ROLE_QUALIFICATION_ADMISSION.json", "utf8"),
    readFileSync("governance/ROLE_QUALIFICATION_FIXTURES.json", "utf8"));
} catch { /* missing or invalid ledger remains unknown; no launch claim */ }

// The canonical programme pointer is evidence, not authority or a release permission.
// Read only the newest two bounded pages; if coverage/coherence is uncertain, report HOLD.
async function programmeEvidence(ledger, fixtures) {
  const out = { status: "Unavailable — exact-main recovery evidence not verified", mainSha: null };
  try {
    if (ORG_REPO !== CANONICAL) return out;
    const base = `repos/${CANONICAL}`;
    const [main, issue] = await Promise.all([gh(`${base}/branches/main`), gh(`${base}/issues/82`)]);
    if (!sha40(main?.commit?.sha)) return out;
    out.mainSha = main.commit.sha;
    if (process.env.GITHUB_SHA !== out.mainSha) return { ...out, status: "HOLD — local checkout does not match verified current main" };
    if (issue?.number !== 82 || issue.state !== "open" || !Number.isSafeInteger(issue.comments) || issue.comments < 1)
      return { ...out, status: "HOLD — programme issue or comments unavailable" };
    const last = Math.ceil(issue.comments / 20), pages = last === 1 ? [1] : [last - 1, last];
    const batches = await Promise.all(pages.map(page => gh(`${base}/issues/82/comments?per_page=20&page=${page}`)));
    if (batches.some((b, i) => !Array.isArray(b) || b.length !== (pages[i] === last ? issue.comments - (last - 1) * 20 : 20)))
      return { ...out, status: "HOLD — newest comment inventory changed or incomplete" };
    const comments = batches.flat();
    if (new Set(comments.map(c => c?.id)).size !== comments.length || comments.some(c => !Number.isSafeInteger(c?.id) || c.id < 1))
      return { ...out, status: "HOLD — inconsistent comment inventory" };
    const checkpoint = latestProgrammeCheckpoint(comments);
    const p = checkpoint.pointer;
    if (p.schema !== 2 || p.mainSha !== out.mainSha) return { ...out, status: "HOLD — programme pointer is not on current main" };
    const [pr, run, jobs, newestIssue, newestMain] = await Promise.all([
      gh(`${base}/pulls/${p.pr}`), gh(`${base}/actions/runs/${p.run.id}`),
      gh(`${base}/actions/runs/${p.run.id}/jobs?per_page=100`), gh(`${base}/issues/82`), gh(`${base}/branches/main`),
    ]);
    if (newestIssue?.comments !== issue.comments || newestIssue?.updated_at !== issue.updated_at || newestMain?.commit?.sha !== out.mainSha)
      return { ...out, status: "HOLD — programme changed during verification" };
    const proof = validateProgrammeRecovery({ checkpoint, issue, mainSha: out.mainSha, pr, run, ledger, fixtures, jobs: jobs?.jobs });
    return { ...out, status: "Verified current-main continuity (not release approval)", proof, commentId: checkpoint.commentId };
  } catch { return { ...out, status: "HOLD — recovery pointer missing, stale or unavailable" }; }
}
let programme;
try {
  programme = await programmeEvidence(readFileSync("governance/ROLE_QUALIFICATION_ADMISSION.json", "utf8"),
    readFileSync("governance/ROLE_QUALIFICATION_FIXTURES.json", "utf8"));
} catch { programme = { status: "Unavailable — local qualification sources missing", mainSha: null }; }

const all = results.flatMap((r) => r.cards);
const card = (c) => `<${c.url ? `a class="card" href="${esc(c.url)}"` : 'div class="card"'}><b>${c.kind} #${c.number}</b> ${esc(c.title)}
  <small>${esc(c.repo.split("/")[1])} · ${esc(c.owner)}${c.lane ? " · " + esc(c.lane) : ""}${c.engine ? " · " + c.engine : ""} · ${ago(c.updated)}${c.stage === "conflict" ? " · " + esc(c.stageLabels.join(", ")) : ""}</small></${c.url ? "a" : "div"}>`;
const needsYou = all.filter((c) => c.stage === "ai:founder-decision" || c.stage === "ai:founder-test");
const conflicts = all.filter(c => c.stage === "conflict");
const board = STAGES.filter(([l]) => !l.startsWith("ai:founder")).map(([l, title, owner]) => {
  const cs = all.filter((c) => c.stage === l);
  return `<div class="col"><h3>${esc(title)} <span>${esc(owner)} · ${complete ? cs.length : cs.length + "+ observed"}</span></h3>${cs.map(card).join("") || `<p class="empty">${complete ? "—" : "No observed items; coverage incomplete"}</p>`}</div>`;
}).join("");
const runRows = results.flatMap((r) => r.runs.map((x) => ({ ...x, repo: r.repo })))
  .sort((a, b) => (Number.isFinite(Date.parse(b.updated_at)) ? Date.parse(b.updated_at) : 0) - (Number.isFinite(Date.parse(a.updated_at)) ? Date.parse(a.updated_at) : 0)).slice(0, 15)
  .map((x) => {
    const st = x.status === "completed" ? (x.conclusion || "unknown") : (x.status || "unknown");
    const link = itemLink(x.repo, "actions/runs", x.id);
    return `<tr><td class="st ${esc(st)}">${esc(st)}</td><td>${esc(x.name)}</td><td>${esc(x.repo.split("/")[1])}</td><td>${esc(x.head_branch || "unknown")} · ${esc((x.head_sha || "").slice(0, 12) || "unknown")}</td><td>${link ? `<a href="${link}">run</a>` : "Unavailable"}</td><td>${ago(x.updated_at)}</td></tr>`;
  }).join("");
const evRows = events().map((e) => `<tr><td>${esc(e.timestamp || e.ts || e.time || e.createdAt || "")}</td><td>${esc(e.agent || e.role || "")}</td><td>${esc(e.event || e.type || e.status || "")}</td><td>${esc(e.summary || e.message || e.title || [e.ideaId || e.issue, e.state].filter(Boolean).join(" · ") || "Event details not available")}</td></tr>`).join("");
const errors = results.flatMap(r => r.errors.map(error => `<p class="err">${esc(r.repo)}: ${esc(error)}</p>`)).join("");
const qualification = admission ? `${admission.passed}/${admission.total} admitted in validated register · next ${esc(admission.nextCase || "none")}` : "Unknown — admission register unavailable or invalid";
const readiness = admission && admission.passed < admission.total ? "NO-GO — trusted qualification incomplete" : "UNVERIFIED — launch requires independent integrated evidence";
const attentionCount = complete ? String(needsYou.length) : `${needsYou.length}+ observed (incomplete coverage)`;
const attentionEmpty = complete ? "No unambiguous founder attention labels observed; actual decision count and test readiness are not independently verified here." : "No attention items observed; complete founder decision count is unknown.";
const proof = programme.proof;
const continuity = proof ? `<small>Current main <code>${esc(proof.currentMain)}</code> · exact-main <a href="${itemLink(CANONICAL, "actions/runs", proof.run.id)}">quality run #${proof.run.id}</a> · <a href="https://github.com/${CANONICAL}/issues/82#issuecomment-${programme.commentId}">checkpoint #${programme.commentId}</a></small><small>Reported next action (not authority): ${esc(proof.reportedNextAction)}</small>` : `<small>Current main: ${esc(programme.mainSha || "Unavailable")} · <a href="https://github.com/${CANONICAL}/issues/82">programme checkpoint</a> · next action requires evidence reconciliation.</small>`;
const engineChips = Object.entries(engines).map(([n, on]) => `<span class="chip ${on ? "on" : "off"}">${n} engine: ${on ? "owner receipt validated; standard worker held" : "not verified / paused"}</span>`).join(" ");
const testLinks = projects.map((p) => `<span class="muted">${esc(p.name)}: ${p.testUrl ? "preview configured, deployment/SHA/access/smoke not verified; no test invitation" : "test link not set"}</span>`).join(" · ");

const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>AppsWorld AI Org — Dashboard</title><style>
:root{color-scheme:light}body{font:15px/1.45 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;margin:0;background:#f6f7f9;color:#1b1f24}
header{background:#fff;border-bottom:1px solid #e3e6ea;padding:16px 20px}h1{font-size:20px;margin:0 0 6px}h2{font-size:16px;margin:22px 20px 8px}
.muted,small{color:#5b6570}.chip{display:inline-block;padding:3px 10px;border-radius:12px;font-size:13px;margin:4px 6px 0 0}.on{background:#dcf5e3}.off{background:#fde8e8}
.needs{margin:0 20px;display:grid;gap:8px}.board{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:12px;margin:0 20px}
.col{background:#fff;border:1px solid #e3e6ea;border-radius:10px;padding:10px}.col h3{font-size:14px;margin:0 0 8px}.col h3 span{font-weight:400;color:#5b6570}
.card{display:block;background:#f9fafb;border:1px solid #e3e6ea;border-radius:8px;padding:8px;margin-bottom:8px;color:inherit;text-decoration:none}.card small{display:block;margin-top:4px}
.needs .card{background:#fff8e6;border-color:#f3d48a}.empty{color:#9aa3ad;margin:0}table{border-collapse:collapse;margin:0 20px 10px;background:#fff;width:calc(100% - 40px)}
td{border-bottom:1px solid #eef0f2;padding:6px 8px;font-size:14px}.st.success{color:#137333}.st.failure{color:#b3261e}.st.running{color:#8a5a00}.err{color:#b3261e;margin:6px 20px}
footer{margin:24px 20px;color:#5b6570;font-size:13px}</style></head><body>
<header><h1>AppsWorld AI Organization</h1><div class="muted">Generated ${esc(new Date().toISOString().replace("T", " ").slice(0, 16))} UTC · static artifact; refresh does not fetch new GitHub evidence · ${testLinks}</div>${engineChips}</header>
<h2>Launch evidence</h2><div class="needs"><div class="card"><b>${esc(readiness)}</b><small>Checkout role qualification: ${esc(qualification)}. Standard worker remains held. This report does not authorize runtime activation or release.</small><small>Open-item inventory coverage: ${knownRepos}/${repos.length} configured repositories complete.</small></div></div>
<h2>Session continuity and integration evidence</h2><div class="needs"><div class="card"><b>${esc(programme.status)}</b>${continuity}<small>Context utilization, current live worker, and future scheduler execution: not independently verified by this artifact.</small></div></div>
<h2>Resource intelligence</h2><div class="needs"><div class="card"><b>Paid fallback: prohibited by policy · actual billing: unavailable</b><small>Client-reported input/output/cache tokens, provider-confirmed usage, quota, actual spend and latency are not present in this dashboard source. Inspect the relevant run's usage artifact and provider billing evidence; no zero-spend claim is made.</small></div></div>
${errors}
<h2>Reported founder attention labels (${esc(attentionCount)})</h2><div class="needs"><small>Label signals only, not validated decisions or deployment acceptance. Reconcile exact approval and readiness evidence before asking founders to act.</small>${needsYou.map(card).join("") || `<p class="empty">${esc(attentionEmpty)}</p>`}</div>
${conflicts.length ? `<h2>Stage conflicts to reconcile (${conflicts.length})</h2><div class="needs">${conflicts.map(card).join("")}</div>` : ""}
<h2>Open work by reported stage</h2><div class="board">${board}</div>
<h2>Recent automation run metadata (sample: latest 10 per repo, up to 15 displayed)</h2><table><tr><th>Status</th><th>Workflow</th><th>Repository</th><th>Branch · revision</th><th>Evidence</th><th>Updated</th></tr>${runRows || '<tr><td class="empty">No recent runs observed; see coverage above.</td></tr>'}</table>
<h2>Recent recorded agent events (local latest 15; not live activity)</h2><table>${evRows || '<tr><td class="empty">No recorded agent events.</td></tr>'}</table>
<footer>Read-only view generated by scripts/build-dashboard.mjs. Source of truth: GitHub issues, pull requests and workflow runs.</footer></body></html>`;

mkdirSync("site", { recursive: true });
writeFileSync("site/index.html", html);
console.log(`dashboard: ${all.length} reported stage cards, ${needsYou.length} reported founder labels, ${results.filter((r) => r.errors.length).length} repositories with incomplete evidence -> site/index.html`);

