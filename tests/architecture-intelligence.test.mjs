import test from "node:test";
import assert from "node:assert/strict";
import { validateArchitectureDeliverable, verifyContractCompliance } from "../scripts/architecture-intelligence.mjs";

test("architecture-intelligence: validates complete CTO architecture + ADRs and enforces contract boundaries", () => {
  const shallow = validateArchitectureDeliverable({ systemStyle: { choice: "monolith" } });
  assert.equal(shallow.ok, false);
  assert.ok(shallow.missing.length >= 10);

  const valid = validateArchitectureDeliverable({
    requirementsTraceability: { "AC-1": "POST /api/threads/:id/read" },
    systemStyle: { choice: "modular-monolith", rationale: "Single deployable unit with strict domain modules avoids distributed overhead." },
    frontendBackendBoundary: { pattern: "REST JSON over HTTPS" },
    apiContracts: [{ method: "POST", path: "/api/threads/:id/read", idempotent: true }],
    databaseDesign: { tables: ["thread_reads"], indexes: ["(tenant_id, user_id, thread_id)"] },
    multiTenancy: { isolationBoundary: "tenant_id RLS predicate on every query" },
    authAndSecurity: { authn: "JWT session", authz: "Role + tenant membership check" },
    privacyDesign: { piiMinimized: true, encryptionInTransit: true },
    cachingAndPerformance: { cachePolicy: "Short TTL read-through per user", p95TargetMs: 150 },
    scalability: { horizontalStatelessApi: true },
    infrastructureAndCost: { hosting: "Single container + managed Postgres", monthlyBudgetNote: "Free/low tier compatible" },
    integrationArchitecture: { retries: "Exponential backoff with Retry-After", circuitBreaker: true },
    dataMigrationStrategy: { reversible: true, zeroDowntimeExpandContract: true },
    observability: { structuredLogs: true, healthEndpoint: "/health" },
    disasterRecovery: { rpoMinutes: 15, backupStrategy: "Daily snapshots + WAL" },
    technicalDebt: { deferredItems: ["Batch read-all endpoint deferred to Phase 2"] },
    adrs: [{
      id: "ADR-001",
      title: "Use explicit per-thread read receipts instead of mount-time marking",
      context: "Mounting Home previously marked all threads read.",
      decision: "Record read timestamp only when user opens a thread.",
      alternatives: ["Client-side only state (rejected: lost across devices)"],
      consequences: "Requires idempotent POST /api/threads/:id/read endpoint.",
      reversible: true,
      status: "accepted",
    }],
  });
  assert.equal(valid.ok, true);

  const okCompliance = verifyContractCompliance({
    approvedApiPaths: ["/api/threads/:id/read"],
    ownershipByRole: { "supabase/migrations/001.sql": "tara-database", "src/api/threads.ts": "ravi-integration" },
    changes: [
      { role: "tara-database", kind: "migration", path: "supabase/migrations/001.sql" },
      { role: "ravi-integration", kind: "api", path: "src/api/threads.ts", endpoint: "/api/threads/:id/read" },
    ],
  });
  assert.equal(okCompliance.ok, true);

  const badCompliance = verifyContractCompliance({
    approvedApiPaths: ["/api/threads/:id/read"],
    ownershipByRole: { "supabase/migrations/001.sql": "tara-database" },
    changes: [
      { role: "dev-coder", kind: "migration", path: "supabase/migrations/001.sql" },
      { role: "dev-coder", kind: "api", path: "src/api/secret.ts", endpoint: "/api/admin/bypass" },
    ],
  });
  assert.equal(badCompliance.ok, false);
  assert.equal(badCompliance.violations.length, 3);
  assert.ok(badCompliance.violations.some((v) => /Only tara-database/.test(v)));
  assert.ok(badCompliance.violations.some((v) => /Unapproved API endpoint/.test(v)));
});
