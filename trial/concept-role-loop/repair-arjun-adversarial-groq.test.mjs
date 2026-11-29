import test from 'node:test';
import assert from 'node:assert/strict';
import { validRepairPatch } from './repair-arjun-adversarial-groq.mjs';

const valid = {
  decisionRationale: 'Tenant, id, title, expectedVersion, requestId; create version 0; exact-version update; identical replay succeeds; changed payload conflicts; atomic monotonic write.',
  graphRationale: 'Exact IDs test-challenge and test-signoff; after signoff database, ui and integration can run in parallel; API starts only after database completes; QA waits for all four; then review and release.',
  migrationRationale: 'Compatible add, backfill and validate, switch readers after validation, retain old field, rollback reader while preserving writes, Tara schema owner, Dev API owner, schema serialized before API.',
  verification: 'Planned/not run; S4 create/update/replay/conflict and tenant isolation; S5 cached offline read-only/no offline write; stale draft/no false confirmation; 320px UI; timeout reconciliation; independent QA and CI/browser verification.',
  nextAction: 'Kiran and Leela planning leads, Quinn QA challenge, Arjun signoff pending before implementation.',
};

test('accepts concise repair that follows the compiled dependency graph', () => {
  assert.equal(validRepairPatch(valid), true);
});

test('normalizes non-breaking and typographic hyphens in exact graph identifiers', () => {
  const graphRationale = valid.graphRationale.replace(/-/g, '‑');
  assert.equal(validRepairPatch({ ...valid, graphRationale }), true);
});

test('rejects oversized decision and migration rationales', () => {
  assert.equal(validRepairPatch({ ...valid, decisionRationale: 'x'.repeat(351) }), false);
  assert.equal(validRepairPatch({ ...valid, migrationRationale: 'x'.repeat(451) }), false);
});

test('rejects claiming API and database are parallel without API-after-database dependency', () => {
  const graphRationale = 'Exact IDs test-challenge and test-signoff; after signoff database, api, ui and integration all run in parallel. QA waits for all four, then review and release.';
  assert.equal(validRepairPatch({ ...valid, graphRationale }), false);
});

test('rejects a migration explanation that omits rollback preservation or owners', () => {
  assert.equal(validRepairPatch({ ...valid, migrationRationale: 'Add a compatible field and backfill it. Validate and switch readers, then remove the old field.' }), false);
});

test('rejects verification that omits offline, timeout or narrow viewport cases', () => {
  assert.equal(validRepairPatch({ ...valid, verification: 'Planned, not run: S4 and S5 tests, stale handling, independent QA and CI verification.' }), false);
});

test('rejects handoff that omits QA ownership or pending CPTO signoff', () => {
  assert.equal(validRepairPatch({ ...valid, nextAction: 'Kiran and Leela will implement this before release.' }), false);
});
