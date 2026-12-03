// Collective Multi-Agent Intelligence & Coordination Engine (P0-H).
import { createHash } from "node:crypto";

const sha256 = (x) => createHash("sha256").update(x).digest("hex");

export function verifyPredecessorAlignment({ predecessorArtifacts = [], citedDigests = [], contradictions = [] } = {}) {
  const missingCitations = [];
  for (const pred of predecessorArtifacts) {
    if (!pred?.id || !pred?.sha256) continue;
    if (!citedDigests.includes(pred.sha256)) {
      missingCitations.push(`${pred.id} (${pred.sha256.slice(0, 8)})`);
    }
  }
  const unresolvedContradictions = (contradictions || []).filter((c) => !c.resolved);
  return {
    ok: missingCitations.length === 0 && unresolvedContradictions.length === 0,
    missingCitations,
    unresolvedContradictions,
  };
}

export function createOwnershipRegistry(initial = {}) {
  const owners = new Map(Object.entries(initial)); // resourceKey -> { lane, role, taskId }

  return Object.freeze({
    claim({ lane, role, taskId, resources = [] }) {
      const conflicts = [];
      for (const res of resources) {
        const current = owners.get(res);
        if (current && current.lane !== lane) {
          conflicts.push({ resource: res, heldBy: current });
        }
      }
      if (conflicts.length) {
        return { ok: false, conflicts };
      }
      for (const res of resources) {
        owners.set(res, { lane, role, taskId });
      }
      return { ok: true, claimed: [...resources] };
    },
    release({ lane, taskId }) {
      for (const [res, info] of owners.entries()) {
        if (info.lane === lane && info.taskId === taskId) {
          owners.delete(res);
        }
      }
    },
    snapshot() {
      return Object.fromEntries(owners.entries());
    },
  });
}

export function scheduleReadyLanes({ lanes = [], ownershipRegistry } = {}) {
  const registry = ownershipRegistry || createOwnershipRegistry();
  const dispatched = [];
  const deferred = [];

  for (const laneTask of lanes) {
    if (laneTask.blocked === true || (laneTask.dependsOn || []).some((d) => !d.done)) {
      deferred.push({ id: laneTask.id, lane: laneTask.lane, reason: "blocked-or-waiting-dependency" });
      continue;
    }
    const claim = registry.claim({
      lane: laneTask.lane,
      role: laneTask.role,
      taskId: laneTask.id,
      resources: laneTask.resources || [],
    });
    if (!claim.ok) {
      deferred.push({ id: laneTask.id, lane: laneTask.lane, reason: "resource-ownership-conflict", conflicts: claim.conflicts });
      continue;
    }
    dispatched.push({ id: laneTask.id, lane: laneTask.lane, role: laneTask.role, resources: laneTask.resources || [] });
  }

  return { dispatched, deferred, ownershipSnapshot: registry.snapshot() };
}

export function recordConstructiveChallenge({ challengerRole, targetRole, targetArtifactHash, claim, evidence, severity = "must-fix" } = {}) {
  if (!challengerRole || !targetRole || challengerRole === targetRole) {
    throw new Error("Challenge requires distinct challengerRole and targetRole");
  }
  if (!claim || !evidence) throw new Error("Challenge requires concrete claim and evidence");
  return {
    id: `chg-${sha256(`${challengerRole}:${targetRole}:${claim}`).slice(0, 10)}`,
    challengerRole,
    targetRole,
    targetArtifactHash: targetArtifactHash || "",
    claim,
    evidence,
    severity,
    status: "open",
  };
}

export function resolveTechnicalDisagreement({ cptoRole = "arjun-cpto", challenge, decision, rationale, adrId } = {}) {
  if (cptoRole !== "arjun-cpto") throw new Error("Only CPTO (arjun-cpto) resolves technical disagreements");
  if (!challenge || !decision || !rationale || !adrId) {
    throw new Error("Technical resolution requires challenge, decision, rationale, and adrId");
  }
  return {
    challengeId: challenge.id,
    resolvedBy: cptoRole,
    decision,
    rationale,
    adrId,
    status: "resolved",
    resolvedAt: new Date().toISOString(),
  };
}

export function synchronizeFounderDecisions({ founders = ["founder-a", "founder-b"], decisions = [] } = {}) {
  const packet = decisions.map((d) => ({
    id: d.id,
    title: d.title,
    status: d.status,
    recommended: d.recommended,
    options: d.options || [],
  }));
  const packetDigest = sha256(JSON.stringify(packet));
  return Object.fromEntries(
    founders.map((f) => [f, { founderId: f, packetDigest, decisions: packet, synchronized: true }])
  );
}
