import test from 'node:test';
import assert from 'node:assert/strict';
import { validRepairPatch } from './repair-arjun-adversarial-nvidia.mjs';

const valid = {
  decisionRationale: 'Tenant-scoped saves use tenant, id, title, expectedVersion and requestId; versioned atomic writes make identical replay safe and changed payloads conflict.',
  graphRationale: 'Contract, architecture, locked-tests, test-challenge and test-signoff run first. After signoff database, ui and integration may run in parallel; api waits until database completes. QA waits for all four, then review and release.',
  migrationRationale: 'Add a compatible field, backfill and validate before switching readers, and retain the old field. Rollback reverts readers while preserving writes; Tara owns schema and Dev owns API, with schema changes serialized before API rollout.',
  verification: 'Planned, not run: S4 create/update/replay/conflict and tenant isolation; S5 cached offline read-only/no offline write; stale draft/no false confirmation; 320px UI; timeout reconciliation; independent QA and CI/browser verification.',
  nextAction: 'Versioned handoff to Kiran and Leela as planning leads; coordinate Quinn QA challenge and keep Arjun signoff pending before implementation.',
};

test('accepts concise repair that follows the compiled dependency graph', () => {
  assert.equal(validRepairPatch(valid), true);
});

test('rejects oversized decision and migration rationales', () => {
  assert.equal(validRepairPatch({ ...valid, decisionRationale: 'x'.repeat(351) }), false);
  assert.equal(validRepairPatch({ ...valid, migrationRationale: 'x'.repeat(451) }), false);
});

test('rejects claiming API and database are parallel without API-after-database dependency', () => {
  const graphRationale = 'Contract, architecture, locked-tests, test-challenge and test-signoff run first. After signoff database, api, ui and integration all run in parallel. QA waits for all four, then review and release.';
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
