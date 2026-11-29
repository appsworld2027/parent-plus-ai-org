import test from 'node:test';
import assert from 'node:assert/strict';
import { validGraphRationale } from './repair-arjun-q012-graph-review.mjs';

const valid = 'Contract -> architecture -> locked-tests -> test-challenge (QA challenge) -> test-signoff. After signoff database, UI and integration run in parallel; API waits until database completes; QA waits for all four; QA completes, then review; review completes, then release.';

test('accepts the complete compiled graph and dependency order', () => {
  assert.equal(validGraphRationale(valid), true);
});

test('accepts typographic hyphens while preserving the exact node IDs', () => {
  assert.equal(validGraphRationale(valid.replace(/-/g, '‑')), true);
});

test('rejects omission of the upstream contract, architecture or locked-tests nodes', () => {
  assert.equal(validGraphRationale(valid.replace(/contract -> architecture -> locked-tests -> /i, '')), false);
});

test('rejects a missing distinct test-challenge stage', () => {
  assert.equal(validGraphRationale(valid.replace('test-challenge (QA challenge) -> ', '')), false);
});

test('rejects API and database being described as parallel', () => {
  const wrong = 'Contract -> architecture -> locked-tests -> test-challenge -> test-signoff. After signoff database, API, UI and integration run in parallel; QA waits for all four; QA completes, then review; review completes, then release.';
  assert.equal(validGraphRationale(wrong), false);
});

test('rejects QA before all four delivery tasks or release before review', () => {
  const wrong = 'Contract -> architecture -> locked-tests -> test-challenge -> test-signoff. After signoff database, UI and integration run in parallel; API waits until database completes; QA starts before all four; review then release.';
  assert.equal(validGraphRationale(wrong), false);
});
