import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { pathToFileURL } from 'node:url';

const repository = 'appsworld2027/parent-plus-ai-org';
const workflow = 'founder-intake.yml';
const retired = new Set(['decision', 'approve', 'plan', 'route', 'test', 'status']);
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const bounded = (value, fallback, min, max) => {
  const n = Number(value);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};
const gh = (args, options) => execFileSync('gh', args, { encoding: 'utf8', timeout: 15000, ...options });

export async function founderCommand(command, args = {}, { cli = gh, sleep = wait, now = Date.now } = {}) {
  const start = now();
  const trace = {
    command, conversationId: args.conversationId ?? randomUUID(),
    sessionId: args.sessionId ?? args.session_id ?? null,
    responseId: args.responseId ?? args.response_id ?? null,
    startedAt: new Date(start).toISOString(),
  };
  if (retired.has(command)) return { ...trace, status: 'blocked', reason: 'This legacy workflow was retired. Use the canonical AI Org issue and worker flow.' };
  if (command !== 'discover' || typeof args.idea !== 'string' || !args.idea.trim() || (args.repo && args.repo !== repository)) {
    return { ...trace, status: 'blocked', reason: 'Use discover with a public or synthetic idea in the canonical AI Org repository.' };
  }
  const inputs = { idea: args.idea.trim() };
  if (args.product_repo) inputs.product_repo = args.product_repo;
  const base = { ...trace, workflow };
  let receipt;
  try {
    receipt = JSON.parse(cli([
      'api', '--method', 'POST', '-H', 'X-GitHub-Api-Version: 2026-03-10',
      `repos/${repository}/actions/workflows/${workflow}/dispatches`, '--input', '-',
    ], { input: JSON.stringify({ ref: 'main', inputs, return_run_details: true }) }));
  } catch {
    return { ...base, status: 'unknown', reason: 'No exact dispatch receipt received. Verify before retrying; the request might already have been accepted.' };
  }
  const runId = receipt?.workflow_run_id;
  const url = `https://github.com/${repository}/actions/runs/${runId}`;
  if (!Number.isSafeInteger(runId) || runId <= 0 || receipt.html_url !== url) {
    return { ...base, status: 'unknown', reason: 'The dispatch receipt did not identify an exact run. Verify before retrying.' };
  }
  const dispatched = { ...base, runId, url, evidence: { workflowRun: url } };
  if (args.wait === 'false') return { ...dispatched, status: 'dispatched' };
  const timeoutMs = bounded(args.timeoutMs, 120000, 10000, 120000);
  const intervalMs = bounded(args.intervalMs, 3000, 1000, 10000);
  let details;
  const deadline = now() + timeoutMs;
  do {
    try {
      const candidate = JSON.parse(cli(['run', 'view', String(runId), '--repo', repository, '--json', 'databaseId,status,conclusion,url,headSha,attempt,jobs']));
      if (candidate?.databaseId === runId && candidate.url === url) details = candidate;
    } catch { /* exact run may not be visible yet */ }
    if (details?.status === 'completed' || now() >= deadline) break;
    await sleep(Math.min(intervalMs, deadline - now()));
  } while (now() < deadline);
  if (details?.status !== 'completed') return { ...dispatched, status: 'pending', reason: 'The exact run has not completed or its evidence is not visible yet.' };
  const jobs = (Array.isArray(details.jobs) ? details.jobs : []).map(({ name, status, conclusion }) => ({ name, status, conclusion }));
  const intake = jobs.find(job => job.name === 'intake');
  const status = details.conclusion !== 'success' ? 'failed' : intake?.status === 'completed' && intake.conclusion === 'success' ? 'completed' : 'blocked';
  return {
    ...dispatched, status, conclusion: details.conclusion ?? null,
    headSha: details.headSha ?? null, attempt: details.attempt ?? null, jobs,
    discovery: 'not started',
    ...(status === 'blocked' ? { reason: 'Workflow passed, but the intake job was skipped or has no successful execution receipt.' } : {}),
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = Object.fromEntries(process.argv.slice(3).map(value => {
    const index = value.indexOf('=');
    return [value.slice(2, index < 0 ? undefined : index), index < 0 ? '' : value.slice(index + 1)];
  }));
  const result = await founderCommand(process.argv[2], args);
  console.log(JSON.stringify(result));
  if (['failed', 'blocked', 'unknown'].includes(result.status)) process.exitCode = 1;
}
