// CTO Architecture, ADR & Contract Compliance Engine for Arjun (P0-E).

export const REQUIRED_ARCHITECTURE_SECTIONS = Object.freeze([
  "requirementsTraceability",
  "systemStyle",
  "frontendBackendBoundary",
  "apiContracts",
  "databaseDesign",
  "multiTenancy",
  "authAndSecurity",
  "privacyDesign",
  "cachingAndPerformance",
  "scalability",
  "infrastructureAndCost",
  "integrationArchitecture",
  "dataMigrationStrategy",
  "observability",
  "disasterRecovery",
  "technicalDebt",
  "adrs",
]);

const nonempty = (v) => typeof v === "string" && v.trim().length > 0;

export function validateAdr(adr = {}) {
  const issues = [];
  if (!nonempty(adr.id)) issues.push("adr.id required");
  if (!nonempty(adr.title)) issues.push("adr.title required");
  if (!nonempty(adr.context)) issues.push("adr.context required");
  if (!nonempty(adr.decision)) issues.push("adr.decision required");
  if (!Array.isArray(adr.alternatives) || adr.alternatives.length < 1) issues.push("adr.alternatives must evaluate >= 1 rejected alternative");
  if (!nonempty(adr.consequences)) issues.push("adr.consequences required");
  if (typeof adr.reversible !== "boolean") issues.push("adr.reversible boolean required");
  if (!["proposed", "accepted", "superseded"].includes(adr.status)) issues.push("adr.status invalid");
  return { ok: issues.length === 0, issues };
}

export function validateArchitectureDeliverable(arch = {}) {
  const missing = [];
  const issues = [];

  for (const field of REQUIRED_ARCHITECTURE_SECTIONS) {
    if (arch[field] === undefined || arch[field] === null) {
      missing.push(field);
    }
  }

  if (arch.systemStyle && !["monolith", "modular-monolith", "microservices"].includes(arch.systemStyle.choice)) {
    issues.push("systemStyle.choice must be monolith, modular-monolith, or microservices");
  }
  if (arch.systemStyle && !nonempty(arch.systemStyle.rationale)) {
    issues.push("systemStyle.rationale required");
  }
  if (arch.multiTenancy && !nonempty(arch.multiTenancy.isolationBoundary)) {
    issues.push("multiTenancy.isolationBoundary required");
  }
  if (arch.dataMigrationStrategy && typeof arch.dataMigrationStrategy.reversible !== "boolean") {
    issues.push("dataMigrationStrategy.reversible boolean required");
  }
  if (!Array.isArray(arch.adrs) || arch.adrs.length < 1) {
    issues.push("At least one Architecture Decision Record (ADR) is required");
  } else {
    for (const adr of arch.adrs) {
      const check = validateAdr(adr);
      if (!check.ok) issues.push(`ADR ${adr.id || "unnamed"}: ${check.issues.join(", ")}`);
    }
  }

  return {
    ok: missing.length === 0 && issues.length === 0,
    missing,
    issues,
  };
}

export function verifyContractCompliance({
  approvedApiPaths = [],
  approvedTables = [],
  ownershipByRole = {},
  changes = [],
} = {}) {
  const violations = [];
  for (const ch of changes) {
    const owner = ownershipByRole[ch.path];
    if (owner && ch.role && owner !== ch.role) {
      violations.push(`${ch.role} modified ${ch.path} owned exclusively by ${owner}`);
    }
    if (ch.kind === "api" && approvedApiPaths.length && !approvedApiPaths.includes(ch.endpoint)) {
      violations.push(`Unapproved API endpoint ${ch.endpoint} outside Arjun's contract`);
    }
    if (ch.kind === "migration" && ch.role !== "tara-database") {
      violations.push(`Only tara-database may author database migrations (${ch.role} attempted ${ch.path})`);
    }
    if (ch.kind === "table" && approvedTables.length && !approvedTables.includes(ch.table)) {
      violations.push(`Unapproved table ${ch.table} outside architecture contract`);
    }
  }
  return { ok: violations.length === 0, violations };
}
