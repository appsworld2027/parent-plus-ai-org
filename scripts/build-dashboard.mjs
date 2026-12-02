#!/usr/bin/env node
// Builds the founder dashboard (site/index.html) from GitHub issues, PRs, workflow runs
// and orchestration/task-events.jsonl. Read-only: it never changes GitHub.
// Env: GH_TOKEN (optional for public repos), AI_ORG_REPO, ENGINE_FREE ("true"/"false").
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { currentAdmissionState } from "./recovery-validation.mjs";

const TOKEN = process.env.GH_TOKEN || process.env.GITHUB_TOKEN || "";
const ORG_REPO = process.env.AI_ORG_REPO || "appsworld2027/parent-plus-ai-org";
const engines = { "Qualified free model routing (via FCC, owner receipt)": process.env.ENGINE_FREE === "true" };
const projects = JSON.parse(readFileSync("org/projects.json", "utf8")).projects;

const STAGES = [
  ["ai:founder-decision", "Needs your decision", "You"],
  ["ai:founder-test", "Ready for you to test", "You"],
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
    try { return JSON.parse(l); } catch { return { message: l }; }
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
      if (!Number.isInteger(it.number) || seen.has(it.number)) return { items, complete: false, reason: "Open-item inventory changed during paging" };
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
  const runList = runs.status === "fulfilled" && Array.isArray(runs.value?.workflow_runs) ? runs.value.workflow_runs : [];
  const cards = [];
  for (const it of items) {
    const names = it.labels.map((l) => l.name);
    const stage = STAGES.find(([l]) => names.includes(l));
    if (!stage) continue;
    cards.push({
      repo, stage: stage[0], owner: stage[2], number: it.number, title: it.title, url: it.html_url,
      kind: it.pull_request ? "PR" : "Issue", updated: it.updated_at,
      lane: names.includes("lane:a") ? "Lane A · Kiran" : names.includes("lane:b") ? "Lane B · Leela" : "",
      engine: names.includes("engine:free") ? "Free route label (unverified)" : "",
    });
  }
  return { repo, cards, runs: runList, issueComplete, errors };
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

const all = results.flatMap((r) => r.cards);
const card = (c) => `<a class="card" href="${esc(c.url)}"><b>${c.kind} #${c.number}</b> ${esc(c.title)}
  <small>${esc(c.repo.split("/")[1])} · ${esc(c.owner)}${c.lane ? " · " + esc(c.lane) : ""}${c.engine ? " · " + c.engine : ""} · ${ago(c.updated)}</small></a>`;
const needsYou = all.filter((c) => c.stage === "ai:founder-decision" || c.stage === "ai:founder-test");
const board = STAGES.filter(([l]) => !l.startsWith("ai:founder")).map(([l, title, owner]) => {
  const cs = all.filter((c) => c.stage === l);
  return `<div class="col"><h3>${esc(title)} <span>${esc(owner)} · ${complete ? cs.length : cs.length + "+ observed"}</span></h3>${cs.map(card).join("") || `<p class="empty">${complete ? "—" : "No observed items; coverage incomplete"}</p>`}</div>`;
}).join("");
const runRows = results.flatMap((r) => r.runs.map((x) => ({ ...x, repo: r.repo })))
  .sort((a, b) => (Number.isFinite(Date.parse(b.updated_at)) ? Date.parse(b.updated_at) : 0) - (Number.isFinite(Date.parse(a.updated_at)) ? Date.parse(a.updated_at) : 0)).slice(0, 15)
  .map((x) => {
    const st = x.status === "completed" ? (x.conclusion || "unknown") : (x.status || "unknown");
    return `<tr><td class="st ${esc(st)}">${esc(st)}</td><td>${esc(x.name)}</td><td>${esc(x.repo.split("/")[1])}</td><td>${esc(x.head_branch || "unknown")} · ${esc((x.head_sha || "").slice(0, 12) || "unknown")}</td><td><a href="${esc(x.html_url)}">run</a></td><td>${ago(x.updated_at)}</td></tr>`;
  }).join("");
const evRows = events().map((e) => `<tr><td>${esc(e.timestamp || e.ts || e.time || e.createdAt || "")}</td><td>${esc(e.agent || e.role || "")}</td><td>${esc(e.event || e.type || e.status || "")}</td><td>${esc(e.summary || e.message || e.title || [e.ideaId || e.issue, e.state].filter(Boolean).join(" · ") || JSON.stringify(e).slice(0, 160))}</td></tr>`).join("");
const errors = results.flatMap(r => r.errors.map(error => `<p class="err">${esc(r.repo)}: ${esc(error)}</p>`)).join("");
const qualification = admission ? `${admission.passed}/${admission.total} admitted in validated register · next ${esc(admission.nextCase || "none")}` : "Unknown — admission register unavailable or invalid";
const readiness = admission && admission.passed < admission.total ? "NO-GO — trusted qualification incomplete" : "UNVERIFIED — launch requires independent integrated evidence";
const attentionCount = complete ? String(needsYou.length) : `${needsYou.length}+ observed (incomplete coverage)`;
const attentionEmpty = complete ? "Nothing needs you right now." : "No attention items observed; complete founder decision count is unknown.";
const engineChips = Object.entries(engines).map(([n, on]) => `<span class="chip ${on ? "on" : "off"}">${n} engine: ${on ? "owner receipt validated; standard worker held" : "not verified / paused"}</span>`).join(" ");
const testLinks = projects.map((p) => p.testUrl ? `<a href="${esc(p.testUrl)}">Test ${esc(p.name)}</a>` : `<span class="muted">${esc(p.name)}: test link not set yet</span>`).join(" · ");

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
<h2>Launch evidence</h2><div class="needs"><div class="card"><b>${esc(readiness)}</b><small>Trusted role qualification: ${esc(qualification)}. Standard worker remains held. This report does not authorize runtime activation or release.</small><small>Open-item inventory coverage: ${knownRepos}/${repos.length} configured repositories complete.</small></div></div>
${errors}
<h2>Needs you (${esc(attentionCount)})</h2><div class="needs">${needsYou.map(card).join("") || `<p class="empty">${esc(attentionEmpty)}</p>`}</div>
<h2>Open work by reported stage</h2><div class="board">${board}</div>
<h2>Recent automation runs</h2><table><tr><th>Status</th><th>Workflow</th><th>Repository</th><th>Branch · revision</th><th>Evidence</th><th>Updated</th></tr>${runRows || '<tr><td class="empty">No recent runs observed; see coverage above.</td></tr>'}</table>
<h2>Recent agent events</h2><table>${evRows || '<tr><td class="empty">No recorded agent events.</td></tr>'}</table>
<footer>Read-only view generated by scripts/build-dashboard.mjs. Source of truth: GitHub issues, pull requests and workflow runs.</footer></body></html>`;

mkdirSync("site", { recursive: true });
writeFileSync("site/index.html", html);
console.log(`dashboard: ${all.length} active cards, ${needsYou.length} need founder, ${results.filter((r) => r.errors.length).length} repositories with incomplete evidence -> site/index.html`);
