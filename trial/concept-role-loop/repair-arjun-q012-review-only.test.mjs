import test from 'node:test';
import assert from 'node:assert/strict';
import { validGraphRationale } from './repair-arjun-q012-review-only.mjs';

const valid = 'contract sets scope, architecture builds on it, locked-tests validates, test-challenge runs the challenge, test-signoff finalizes. After signoff, database, ui, integration run concurrently; api waits for database, QA waits for all four, then review and release.';

test('accepts the complete compiled graph and dependency order', () => {
  assert.equal(validGraphRationale(valid), true);
});

test('accepts typographic hyphens while preserving exact node identifiers', () => {
  assert.equal(validGraphRationale(valid.replace(/-/g, '‑')), true);
});

test('rejects omission of upstream contract, architecture or locked-tests nodes', () => {
  assert.equal(validGraphRationale(valid.replace(/contract sets scope, architecture builds on it, locked-tests validates, /i, '')), false);
});

test('rejects a missing distinct test-challenge stage', () => {
  assert.equal(validGraphRationale(valid.replace(/test-challenge runs the challenge, /i, '')), false);
});

test('rejects API and database being described as parallel', () => {
  const wrong = 'contract, architecture, locked-tests, test-challenge and test-signoff complete. After signoff database, api, ui and integration run concurrently; QA waits for all four, then review and release.';
  assert.equal(validGraphRationale(wrong), false);
});

test('rejects QA starting before all four delivery tasks are complete', () => {
  const wrong = 'contract, architecture, locked-tests, test-challenge and test-signoff complete. After signoff database, ui and integration run concurrently; api waits for database; QA starts before all four; then review and release.';
  assert.equal(validGraphRationale(wrong), false);
});

test('rejects release appearing before review', () => {
  const wrong = 'contract, architecture, locked-tests, test-challenge and test-signoff complete. After signoff database, ui and integration run concurrently; api waits for database; QA waits for all four; release then review.';
  assert.equal(validGraphRationale(wrong), false);
});
