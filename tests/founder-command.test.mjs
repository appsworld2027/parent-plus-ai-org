import { test } from 'node:test';
import assert from 'node:assert/strict';
import { founderCommand } from '../scripts/founder-command.mjs';

const requestId = 'FOUNDER-12345678';
const runName = `Founder idea intake ${requestId}`;
const url = 'https://github.com/appsworld2027/parent-plus-ai-org/actions/runs/42';
const intake = { name: 'intake', status: 'completed', conclusion: 'success' };
const run = { databaseId: 42, displayTitle: runName, url, status: 'completed', conclusion: 'success', headSha: 'a'.repeat(40), attempt: 1, jobs: [intake] };

function mock(...responses) {
  let clock = 0;
  const calls = [];
  return {
    calls,
    now: () => clock,
    sleep: async ms => { clock += ms; },
    cli(args, options) {
      calls.push([args, options]);
      const value = responses.shift();
      if (value instanceof Error) throw value;
      return typeof value === 'string' ? value : JSON.stringify(value ?? null);
    },
  };
}

test('correlates the exact unique run, not a newer concurrent founder intake', async () => {
  const newer = { ...run, databaseId: 43, url: url.replace('/42', '/43'), displayTitle: 'Founder idea intake FOUNDER-87654321' };
  const harness = mock('', [newer, run], { ...run, jobs: [intake] });
  const result = await founderCommand('discover', { idea: 'Synthetic idea', requestId, session_id: 's', response_id: 'r' }, harness);

  assert.equal(result.status, 'completed');
  assert.equal(result.discovery, 'not started');
  assert.equal(result.requestId, requestId);
  assert.equal(result.runId, 42);
  assert.equal(result.sessionId, 's');
  assert.equal(result.responseId, 'r');

  const [dispatch, list, view] = harness.calls;
  assert.equal(dispatch[0][0], 'workflow');
  assert.equal(dispatch[0][1], 'run');
  assert.ok(dispatch[0].includes('request_id=' + requestId));
  assert.equal(list[0][0], 'run');
  assert.equal(list[0][1], 'list');
  assert.ok(list[0].includes('--event'));
  assert.ok(list[0].includes('workflow_dispatch'));
  assert.ok(list[0].some(value => value.includes('displayTitle')));
  assert.equal(view[0][0], 'run');
  assert.equal(view[0][1], 'view');
  assert.equal(view[0][2], '42');
  assert.equal(JSON.stringify(result).includes('Synthetic idea'), false);
});

test('a missing matching run returns pending after one bounded lookup and never retries dispatch', async () => {
  const harness = mock('', [{ ...run, displayTitle: 'Founder idea intake FOUNDER-87654321' }]);
  const result = await founderCommand('discover', { idea: 'Synthetic idea', requestId, timeoutMs: 10000, intervalMs: 10000 }, harness);
  assert.equal(result.status, 'pending');
  assert.equal(harness.calls.length, 2);
  assert.equal(harness.calls[0][0][0], 'workflow');
  assert.equal(harness.calls[1][0][0], 'run');
  assert.equal(harness.calls[1][0][1], 'list');
});

test('ambiguous duplicate correlation IDs fail closed', async () => {
  const harness = mock('', [run, { ...run, databaseId: 43, url: url.replace('/42', '/43') }]);
  const result = await founderCommand('discover', { idea: 'Synthetic idea', requestId, timeoutMs: 10000 }, harness);
  assert.equal(result.status, 'unknown');
  assert.match(result.reason, /Multiple workflow runs/);
  assert.equal(harness.calls.length, 2);
});

test('a green workflow with a skipped intake job is blocked, not completed', async () => {
  const harness = mock('', [run], { ...run, jobs: [{ ...intake, conclusion: 'skipped' }] });
  const result = await founderCommand('discover', { idea: 'Synthetic idea', requestId }, harness);
  assert.equal(result.status, 'blocked');
});

test('retired actions make no workflow calls, and wait=false still returns an exact request ID', async () => {
  const harness = mock('');
  assert.equal((await founderCommand('approve', {}, harness)).status, 'blocked');
  assert.equal(harness.calls.length, 0);
  const result = await founderCommand('discover', { idea: 'Synthetic idea', requestId, wait: 'false' }, harness);
  assert.equal(result.status, 'dispatched');
  assert.equal(result.requestId, requestId);
  assert.equal(harness.calls.length, 1);
});

test('invalid correlation IDs and dispatch errors fail closed', async () => {
  const invalid = mock('');
  assert.equal((await founderCommand('discover', { idea: 'Synthetic idea', requestId: 'bad-id' }, invalid)).status, 'blocked');
  assert.equal(invalid.calls.length, 0);

  const failed = mock(new Error('permission denied'));
  assert.equal((await founderCommand('discover', { idea: 'Synthetic idea', requestId }, failed)).status, 'blocked');
  assert.equal(failed.calls.length, 1);
});
