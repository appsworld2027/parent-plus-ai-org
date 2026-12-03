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
    command,
    conversationId: args.conversationId ?? randomUUID(),
    sessionId: args.sessionId ?? args.session_id ?? null,
    responseId: args.responseId ?? args.response_id ?? null,
    startedAt: new Date(start).toISOString(),
  };

  if (retired.has(command)) {
    return { ...trace, status: 'blocked', reason: 'This legacy workflow was retired. Use the canonical AI Org issue and worker flow.' };
  }
  if (command !== 'discover' || typeof args.idea !== 'string' || !args.idea.trim() || (args.repo && args.repo !== repository)) {
    return { ...trace, status: 'blocked', reason: 'Use discover with a public or synthetic idea in the canonical AI Org repository.' };
  }

  const requestId = args.requestId ?? `FOUNDER-${randomUUID()}`;
  if (!/^FOUNDER-[a-zA-Z0-9-]{8,64}$/.test(requestId)) {
    return { ...trace, status: 'blocked', reason: 'requestId must be a unique FOUNDER-prefixed correlation ID.' };
  }

  const inputs = { idea: args.idea.trim() };
  if (args.product_repo) inputs.product_repo = args.product_repo;
  inputs.request_id = requestId;
  const runName = `Founder idea intake ${requestId}`;
  const base = { ...trace, workflow, requestId, discovery: 'not started' };

  const dispatchArgs = [
    'workflow', 'run', workflow, '--repo', repository, '--ref', 'main',
    ...Object.entries(inputs).flatMap(([key, value]) => ['-f', `${key}=${value}`]),
  ];
  try {
    // GitHub's workflow_dispatch API returns 204 No Content; the unique run-name
    // is the correlation receipt. Never parse an invented workflow_run_id response.
    cli(dispatchArgs, { stdio: 'ignore' });
  } catch {
    return { ...base, status: 'blocked', reason: 'GitHub CLI could not dispatch the founder intake workflow.' };
  }

  const dispatched = { ...base, status: 'dispatched' };
  if (args.wait === 'false') return dispatched;

  const timeoutMs = bounded(args.timeoutMs, 120000, 10000, 120000);
  const intervalMs = bounded(args.intervalMs, 3000, 1000, 10000);
  const deadline = now() + timeoutMs;
  let run;

  do {
    try {
      const runs = JSON.parse(cli([
        'run', 'list', '--repo', repository, '--workflow', workflow,
        '--event', 'workflow_dispatch', '--limit', '100',
        '--json', 'databaseId,createdAt,status,conclusion,url,headSha,attempt,displayTitle',
      ]));
      const matches = (Array.isArray(runs) ? runs : []).filter(candidate => candidate.displayTitle === runName);
      if (matches.length > 1) {
        return { ...dispatched, status: 'unknown', reason: 'Multiple workflow runs matched the unique request ID; refusing to select one.' };
      }
      if (matches.length === 1) {
        const candidate = matches[0];
        const expectedUrl = `https://github.com/${repository}/actions/runs/${candidate.databaseId}`;
        if (!Number.isSafeInteger(candidate.databaseId) || candidate.databaseId <= 0 || candidate.url !== expectedUrl) {
          return { ...dispatched, status: 'unknown', reason: 'The matching run did not provide a verifiable exact run URL.' };
        }
        run = candidate;
      }
    } catch {
      // Transient GitHub CLI/API failures are retried only within this bounded window.
    }
    if (run || now() >= deadline) break;
    await sleep(Math.min(intervalMs, deadline - now()));
  } while (now() < deadline);

  if (!run) {
    return { ...dispatched, status: 'pending', reason: 'Dispatch was accepted, but its unique run was not visible before the bounded timeout.' };
  }

  const url = run.url;
  const runId = run.databaseId;
  let details;
  while (now() <= deadline) {
    try {
      const candidate = JSON.parse(cli([
        'run', 'view', String(runId), '--repo', repository,
        '--json', 'databaseId,status,conclusion,url,headSha,attempt,jobs',
      ]));
      if (candidate?.databaseId === runId && candidate.url === url) details = candidate;
    } catch {
      // Keep the exact run ID; never switch to a newer run.
    }
    if (details?.status === 'completed' || now() >= deadline) break;
    await sleep(Math.min(intervalMs, Math.max(0, deadline - now())));
  }

  if (!details || details.status !== 'completed') {
    return { ...dispatched, status: 'pending', runId, url, evidence: { workflowRun: url }, reason: 'The exact intake run did not complete before the bounded timeout.' };
  }

  const jobs = (Array.isArray(details.jobs) ? details.jobs : []).map(({ name, status, conclusion }) => ({ name, status, conclusion }));
  const intake = jobs.find(job => job.name === 'intake');
  const status = details.conclusion !== 'success'
    ? 'failed'
    : intake?.status === 'completed' && intake.conclusion === 'success'
      ? 'completed'
      : 'blocked';

  return {
    ...dispatched,
    status,
    runId,
    url,
    conclusion: details.conclusion ?? null,
    headSha: details.headSha ?? null,
    attempt: details.attempt ?? null,
    jobs,
    evidence: { workflowRun: url },
    ...(status === 'blocked' ? { reason: 'The workflow completed, but the intake job was skipped or has no successful execution receipt.' } : {}),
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
