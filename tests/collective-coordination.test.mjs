import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  verifyPredecessorAlignment,
  createOwnershipRegistry,
  scheduleReadyLanes,
  recordConstructiveChallenge,
  resolveTechnicalDisagreement,
  synchronizeFounderDecisions,
} from "../scripts/collective-coordination.mjs";

const sha = (x) => createHash("sha256").update(x).digest("hex");

test("collective-coordination: predecessor alignment, non-conflicting concurrent lanes, CPTO arbitration, and founder sync", () => {
  const prdHash = sha("PRD v1");
  assert.equal(verifyPredecessorAlignment({
    predecessorArtifacts: [{ id: "PRD", sha256: prdHash }],
    citedDigests: [prdHash],
    contradictions: [],
  }).ok, true);

  assert.equal(verifyPredecessorAlignment({
    predecessorArtifacts: [{ id: "PRD", sha256: prdHash }],
    citedDigests: [],
  }).ok, false);

  // Lane A and Lane B scheduling: blocked or conflicting work defers while independent lane continues
  const registry = createOwnershipRegistry();
  const schedule = scheduleReadyLanes({
    ownershipRegistry: registry,
    lanes: [
      { id: "task-a1", lane: "lane-a", role: "dev-coder", resources: ["src/ui/Home.tsx"], blocked: false },
      { id: "task-b1", lane: "lane-b", role: "tara-database", resources: ["src/ui/Home.tsx"], blocked: false }, // conflicts with task-a1
      { id: "task-b2", lane: "lane-b", role: "tara-database", resources: ["supabase/migrations/010.sql"], blocked: false }, // independent!
      { id: "task-a2", lane: "lane-a", role: "ravi-integration", resources: ["src/api/sync.ts"], blocked: true }, // blocked
    ],
  });
  assert.deepEqual(schedule.dispatched.map((x) => x.id), ["task-a1", "task-b2"]);
  assert.equal(schedule.deferred.length, 2);

  // Constructive challenge & CPTO arbitration
  const challenge = recordConstructiveChallenge({
    challengerRole: "rex-reviewer",
    targetRole: "dev-coder",
    targetArtifactHash: sha("patch"),
    claim: "Read-all endpoint creates race condition with unread badge",
    evidence: "src/ui/Home.tsx:42 triggers markRead on mount",
  });
  const resolution = resolveTechnicalDisagreement({
    cptoRole: "arjun-cpto",
    challenge,
    decision: "Remove mount-time markRead; require explicit open-thread POST",
    rationale: "Preserves unread invariant across devices",
    adrId: "ADR-001",
  });
  assert.equal(resolution.status, "resolved");

  // Both founders receive identical synchronized decision digests
  const synced = synchronizeFounderDecisions({
    founders: ["ankit", "cofounder"],
    decisions: [{ id: "DEC-1", title: "Launch unread inbox fix", status: "ready", recommended: "Approve" }],
  });
  assert.equal(synced.ankit.packetDigest, synced.cofounder.packetDigest);
  assert.equal(synced.ankit.synchronized, true);
});
