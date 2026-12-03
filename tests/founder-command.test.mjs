import { test } from 'node:test';
import assert from 'node:assert/strict';
import { founderCommand } from '../scripts/founder-command.mjs';

const url = 'https://github.com/appsworld2027/parent-plus-ai-org/actions/runs/42';
const receipt = { workflow_run_id: 42, html_url: url };
const intake = { name: 'intake', status: 'completed', conclusion: 'success' };
const run = { databaseId: 42, url, status: 'completed', conclusion: 'success', headSha: 'a'.repeat(40), jobs: [intake] };
function mock(...responses) {
  let clock = 0;
  const calls = [];
  return {
    calls, now: () => clock, sleep: async ms => { clock += ms; },
    cli(args, options) {
      calls.push([args, options]);
      const value = responses.shift();
      if (value instanceof Error) throw value;
      return JSON.stringify(value ?? null);
    },
  };
}
test('polls only the run returned by the dispatch, never the newest concurrent run', async () => {
  const harness = mock(receipt, { ...run, databaseId: 43, url: url.replace('42', '43') }, run);
  const result = await founderCommand('discover', { idea: 'Synthetic idea', session_id: 's', response_id: 'r' }, harness);
  assert.equal(result.status, 'completed');
  assert.equal(result.discovery, 'not started');
  assert.equal(result.runId, 42);
  assert.equal(result.sessionId, 's');
  assert.equal(result.responseId, 'r');
  const [dispatch, ...polls] = harness.calls;
  assert.deepEqual(JSON.parse(dispatch[1].input), { ref: 'main', return_run_details: true, inputs: { idea: 'Synthetic idea' } });
  assert.equal(polls.length, 2);
  assert.ok(polls.every(([a]) => a[0] === 'run' && a[1] === 'view' && a[2] === '42'));
  assert.equal(JSON.stringify(result).includes('Synthetic idea'), false);
});
test('does not retry or claim success after a missing, ambiguous, or invalid dispatch receipt', async () => {
  for (const response of [null, { ...receipt, html_url: url + '0' }, new Error('transport disconnected')]) {
    const harness = mock(response);
    const result = await founderCommand('discover', { idea: 'Synthetic idea' }, harness);
    assert.equal(result.status, 'unknown');
    assert.equal(harness.calls.length, 1);
  }
});
test('a green workflow with a skipped intake job is blocked, not completed', async () => {
  const h = mock(receipt, { ...run, jobs: [{ ...intake, conclusion: 'skipped' }] });
  assert.equal((await founderCommand('discover', { idea: 'Synthetic idea' }, h)).status, 'blocked');
});
test('retired actions make no workflow calls, and wait=false still returns an exact run', async () => {
  const h = mock(receipt);
  assert.equal((await founderCommand('approve', {}, h)).status, 'blocked');
  assert.equal(h.calls.length, 0);
  const result = await founderCommand('discover', { idea: 'Synthetic idea', wait: 'false' }, h);
  assert.equal(result.status, 'dispatched');
  assert.equal(result.url, url);
  assert.equal(h.calls.length, 1);
});
