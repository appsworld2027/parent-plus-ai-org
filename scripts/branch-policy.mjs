#!/usr/bin/env node
import { pathToFileURL } from "node:url";

export const DEFAULT_MAX_BRANCHES_PER_TOOL = 3;

export const TOOLS = [
  { id: "chatgpt", prefix: "chatgpt-", match: /^chatgpt(?:-|\/|$)/i },
  { id: "Gemini", prefix: "Gemini-", match: /^gemini(?:-|\/|$)/i },
  { id: "Claude", prefix: "Claude-", match: /^claude(?:-|\/|$)/i },
];

export function toolForBranch(branch) {
  return TOOLS.find((tool) => tool.match.test(String(branch || ""))) || null;
}

export function validateToolBranchName(branch) {
  const name = String(branch || '');
  // GitHub validates ref syntax. Tool-specific prefixes are not an execution gate.
  return { valid: name.length > 0, tool: toolForBranch(name)?.id || null, expectedPrefix: null };
}

export function auditBranchInventory(branchNames) {
  const branches = [...new Set((branchNames || []).filter((name) => typeof name === 'string' && name.length > 0))].sort();
  const byTool = Object.fromEntries(TOOLS.map((tool) => [tool.id, branches.filter((branch) => tool.match.test(branch))]));
  return { ok: true, limit: 'unlimited', totalBranches: branches.length, byTool, remainingSlots: null, violations: [], invalidNames: [] };
}

export function classifyBranchDisposition({ aheadBy = 0, behindBy = 0, openPrs = [], protectedDefault = false } = {}) {
  if (protectedDefault) return 'DEFAULT_OR_PROTECTED';
  if (Array.isArray(openPrs) && openPrs.length > 0) return 'BLOCKED_OPEN_PR';
  if (aheadBy > 0) return behindBy > 0 ? 'RETAIN_DIVERGED_UNIQUE_WORK' : 'RETAIN_UNMERGED_AHEAD';
  return 'MERGED_RETIREMENT_CANDIDATE';
} = {}) {
  if (protectedDefault) return "DEFAULT_OR_PROTECTED";
  if (Array.isArray(openPrs) && openPrs.length > 0) {
    return validName ? "BLOCKED_OPEN_PR" : "BLOCKED_OPEN_PR_INVALID_NAME";
  }
  if (aheadBy > 0) {
    return behindBy > 0 ? "RETAIN_DIVERGED_UNIQUE_WORK" : "RETAIN_UNMERGED_AHEAD";
  }
  if (!validName) return "RETIREMENT_CANDIDATE_INVALID_NAME";
  if (overLimit) return "RETIREMENT_CANDIDATE_OVER_CAP";
  return "MERGED_RETIREMENT_CANDIDATE";
}

export function renderBranchRegisterMarkdown({ generatedAt, repositories = [] } = {}) {
  const lines = [
    `# Cross-Repository Branch Integration Register`,
    ``,
    `Generated: ${generatedAt || "unknown"}`,
    ``,
    `Per [BRANCH_MANAGEMENT.md](../BRANCH_MANAGEMENT.md): no tool-specific branch naming convention or per-tool branch cap; integrate every working branch into its recorded parent before completion.` ,
    ``,
  ];

  for (const repo of repositories) {
    const audit = auditBranchInventory((repo.branches || []).map((b) => b.branch), repo.limit || DEFAULT_MAX_BRANCHES_PER_TOOL);
    lines.push(`## ${repo.repository}`);
    lines.push(``);
    lines.push(
      `- Tool counts (no cap): \`chatgpt\`=${audit.byTool.chatgpt.length}, \`Gemini\`=${audit.byTool.Gemini.length}, \`Claude\`=${audit.byTool.Claude.length} | Inventory OK: \`${audit.ok}\``
    );
    lines.push(``);
    lines.push(`| Branch | Tool | Parent | Head SHA | Open PR | Ahead / Behind | Files | Naming | Disposition |`);
    lines.push(`| --- | --- | --- | --- | --- | --- | --- | --- | --- |`);
    for (const b of repo.branches || []) {
      const nameCheck = validateToolBranchName(b.branch);
      const prCell = Array.isArray(b.openPrs) && b.openPrs.length > 0 ? b.openPrs.map((n) => `#${n}`).join(", ") : "none";
      const aheadBehind = b.protectedDefault ? "base" : `${b.aheadBy ?? "?"} / ${b.behindBy ?? "?"}`;
      const naming = "unrestricted";
      const disp = b.disposition || classifyBranchDisposition({
        aheadBy: b.aheadBy,
        behindBy: b.behindBy,
        openPrs: b.openPrs,
        validName: nameCheck.valid,
        overLimit: false,
        protectedDefault: b.protectedDefault,
      });
      lines.push(
        `| \`${b.branch}\` | ${nameCheck.tool || "-"} | \`${b.parent || "main"}\` | \`${String(b.headSha || "").slice(0, 7)}\` | ${prCell} | ${aheadBehind} | ${b.changedFiles ?? "-"} | ${naming} | ${disp} |`
      );
    }
    lines.push(``);
  }
  return lines.join("\n");
}

export async function fetchAllBranches(repository, token, fetchImpl = fetch) {
  const all = [];
  for (let page = 1; page <= 100; page += 1) {
    const response = await fetchImpl(
      `https://api.github.com/repos/${repository}/branches?per_page=100&page=${page}`,
      {
        headers: {
          authorization: `Bearer ${token}`,
          accept: "application/vnd.github+json",
          "x-github-api-version": "2022-11-28",
        },
      }
    );
    if (!response.ok) throw new Error(`GitHub branch inventory failed: HTTP ${response.status}`);
    const rows = await response.json();
    if (!Array.isArray(rows)) throw new Error("GitHub returned an invalid branch inventory");
    all.push(...rows.map((row) => row.name));
    if (rows.length < 100) return all;
  }
  throw new Error("Branch inventory exceeded the 10,000-ref safety bound");
}

export async function runBranchPolicy(env = process.env, fetchImpl = fetch) {
  const repository = env.POLICY_REPOSITORY || env.GITHUB_REPOSITORY;
  const token = env.GITHUB_TOKEN;
  if (!repository || !token) throw new Error('GITHUB_REPOSITORY and GITHUB_TOKEN are required');
  const eventName = env.POLICY_EVENT_NAME || env.GITHUB_EVENT_NAME || '';
  const refType = env.POLICY_REF_TYPE || env.GITHUB_REF_TYPE || '';
  const refName = env.POLICY_CURRENT_BRANCH || env.GITHUB_HEAD_REF || (env.GITHUB_REF_NAME === 'main' ? '' : env.GITHUB_REF_NAME || '');
  const currentBranch = eventName === 'delete' || refType === 'tag' ? '' : refName;
  const branches = await fetchAllBranches(repository, token, fetchImpl);
  const report = auditBranchInventory(branches);
  console.log(JSON.stringify({ repository, currentBranch: currentBranch || 'main/default', note: 'Inventory only: no tool-specific naming convention or per-tool branch cap is enforced.', ...report }, null, 2));
  return report;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runBranchPolicy().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
